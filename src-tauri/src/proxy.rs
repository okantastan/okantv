//! Yerel stream proxy'si.
//!
//! Tarayıcı motoru (WebView2) hls.js / mpegts.js ile yayın çekerken CORS'a takılır.
//! Bu küçük sunucu 127.0.0.1 üzerinde çalışır, isteği IPTV sunucusuna iletir,
//! yanıta CORS başlıklarını ekler. HLS (.m3u8) listelerindeki linkleri de
//! kendi üzerinden geçecek şekilde yeniden yazar.

use std::io::Read;
use std::thread;
use std::time::Duration;

use tiny_http::{Header, Method, Request, Response, Server, StatusCode};

/// Birçok IPTV sunucusu tanımadığı istemcileri reddettiği için VLC gibi görünüyoruz.
pub const USER_AGENT: &str = "VLC/3.0.21 LibVLC/3.0.21";

/// API istekleri için (zaman aşımı var).
pub fn api_agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .user_agent(USER_AGENT)
        .timeout_connect(Duration::from_secs(15))
        .timeout_read(Duration::from_secs(120))
        .redirects(8)
        .build()
}

/// Stream istekleri için (canlı yayın bitmeyeceği için okuma zaman aşımı uzun).
fn stream_agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .user_agent(USER_AGENT)
        .timeout_connect(Duration::from_secs(15))
        .timeout_read(Duration::from_secs(60))
        .redirects(8)
        .build()
}

/// Proxy'yi rastgele boş bir portta başlatır ve portu döndürür.
pub fn start() -> Result<u16, String> {
    let server = Server::http("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = server
        .server_addr()
        .to_ip()
        .map(|a| a.port())
        .ok_or("port alınamadı")?;
    thread::spawn(move || {
        for req in server.incoming_requests() {
            thread::spawn(move || handle(req, port));
        }
    });
    Ok(port)
}

fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("geçersiz başlık")
}

fn cors_headers() -> Vec<Header> {
    vec![
        header("Access-Control-Allow-Origin", "*"),
        header("Access-Control-Allow-Headers", "*"),
        header("Access-Control-Expose-Headers", "*"),
    ]
}

fn respond_text(req: Request, code: u16, text: &str) {
    let mut resp = Response::from_string(text).with_status_code(StatusCode(code));
    for h in cors_headers() {
        resp.add_header(h);
    }
    let _ = req.respond(resp);
}

/// İstek adresinden `u` parametresini (asıl yayın linki) çıkarır.
fn target_url(path: &str) -> Option<String> {
    let query = path.split_once('?')?.1;
    url::form_urlencoded::parse(query.as_bytes())
        .find(|(k, _)| k == "u")
        .map(|(_, v)| v.into_owned())
}

pub fn proxied(port: u16, absolute: &str) -> String {
    let encoded: String = url::form_urlencoded::byte_serialize(absolute.as_bytes()).collect();
    format!("http://127.0.0.1:{}/p?u={}", port, encoded)
}

/// HLS listesindeki her linki mutlak hale getirip proxy üzerinden geçirir.
fn rewrite_playlist(body: &str, base: &str, port: u16) -> String {
    let base_url = url::Url::parse(base).ok();
    let resolve = |s: &str| -> String {
        match &base_url {
            Some(b) => b.join(s).map(|u| u.to_string()).unwrap_or_else(|_| s.to_string()),
            None => s.to_string(),
        }
    };
    let mut out = String::with_capacity(body.len() + 1024);
    for line in body.lines() {
        let t = line.trim();
        if t.is_empty() {
            out.push('\n');
            continue;
        }
        if t.starts_with('#') {
            // #EXT-X-KEY / #EXT-X-MAP / #EXT-X-MEDIA içindeki URI="..." değerleri
            if let Some(start) = t.find("URI=\"") {
                let rest = &t[start + 5..];
                if let Some(end) = rest.find('"') {
                    let uri = &rest[..end];
                    let new_uri = proxied(port, &resolve(uri));
                    out.push_str(&t[..start + 5]);
                    out.push_str(&new_uri);
                    out.push_str(&rest[end..]);
                    out.push('\n');
                    continue;
                }
            }
            out.push_str(t);
            out.push('\n');
        } else {
            out.push_str(&proxied(port, &resolve(t)));
            out.push('\n');
        }
    }
    out
}

fn handle(req: Request, port: u16) {
    if *req.method() == Method::Options {
        let mut resp = Response::empty(StatusCode(204));
        for h in cors_headers() {
            resp.add_header(h);
        }
        let _ = req.respond(resp);
        return;
    }

    let target = match target_url(req.url()) {
        Some(t) if t.starts_with("http://") || t.starts_with("https://") => t,
        _ => return respond_text(req, 400, "gecersiz istek"),
    };

    let mut upstream = stream_agent().get(&target);
    for h in req.headers() {
        if h.field.equiv("Range") {
            upstream = upstream.set("Range", h.value.as_str());
        }
    }

    let resp = match upstream.call() {
        Ok(r) => r,
        Err(ureq::Error::Status(_, r)) => r,
        Err(e) => return respond_text(req, 502, &format!("baglanti hatasi: {}", e)),
    };

    let status = resp.status();
    let final_url = resp.get_url().to_string();
    let content_type = resp.header("content-type").unwrap_or("").to_string();
    let lower_ct = content_type.to_ascii_lowercase();
    let path_of = |u: &str| u.split('?').next().unwrap_or("").to_ascii_lowercase();
    let is_playlist = lower_ct.contains("mpegurl")
        || path_of(&final_url).ends_with(".m3u8")
        || (path_of(&target).ends_with(".m3u8") && !lower_ct.contains("video"));

    if is_playlist && status < 400 {
        let mut body = String::new();
        if resp.into_reader().take(20 * 1024 * 1024).read_to_string(&mut body).is_err() {
            return respond_text(req, 502, "liste okunamadi");
        }
        // Bazı sunucular .m3u8 linkine doğrudan TS akışı döndürür; o zaman liste değildir.
        if !body.trim_start().starts_with("#EXTM3U") {
            return respond_text(req, 502, "beklenen HLS listesi gelmedi");
        }
        let rewritten = rewrite_playlist(&body, &final_url, port);
        let mut out = Response::from_string(rewritten).with_status_code(StatusCode(status));
        out.add_header(header("Content-Type", "application/vnd.apple.mpegurl"));
        out.add_header(header("Cache-Control", "no-cache"));
        for h in cors_headers() {
            out.add_header(h);
        }
        let _ = req.respond(out);
        return;
    }

    let mut headers = cors_headers();
    for name in ["Content-Type", "Content-Range", "Accept-Ranges", "Last-Modified"] {
        if let Some(v) = resp.header(name) {
            headers.push(header(name, v));
        }
    }
    let length = resp
        .header("Content-Length")
        .and_then(|v| v.parse::<usize>().ok());
    let reader = resp.into_reader();
    let out = Response::new(StatusCode(status), headers, reader, length, None);
    let _ = req.respond(out);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rewrites_relative_segments_and_keys() {
        let pl = "#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"key.bin\"\n#EXTINF:10,\nseg1.ts\nhttp://cdn.x/seg2.ts\n";
        let out = rewrite_playlist(pl, "http://host:8080/live/a/b/1.m3u8?token=1", 5000);
        assert!(out.contains(&proxied(5000, "http://host:8080/live/a/b/seg1.ts")));
        assert!(out.contains(&proxied(5000, "http://cdn.x/seg2.ts")));
        assert!(out.contains(&format!("URI=\"{}\"", proxied(5000, "http://host:8080/live/a/b/key.bin"))));
    }

    /// Uçtan uca: sahte bir IPTV sunucusu kurup HLS listesini ve segmenti proxy'den çeker.
    #[test]
    fn proxies_playlist_and_segment_end_to_end() {
        let upstream = Server::http("127.0.0.1:0").unwrap();
        let up_port = upstream.server_addr().to_ip().unwrap().port();
        thread::spawn(move || {
            for req in upstream.incoming_requests() {
                let resp = if req.url().ends_with(".m3u8") {
                    Response::from_string("#EXTM3U\n#EXTINF:4,\nseg0.ts\n")
                        .with_header(header("Content-Type", "application/vnd.apple.mpegurl"))
                } else {
                    Response::from_string("TSDATA").with_header(header("Content-Type", "video/mp2t"))
                };
                let _ = req.respond(resp);
            }
        });
        let port = start().unwrap();
        let list_url = proxied(port, &format!("http://127.0.0.1:{}/live/u/p/1.m3u8", up_port));
        let r = ureq::get(&list_url).call().unwrap();
        assert_eq!(r.header("Access-Control-Allow-Origin"), Some("*"));
        let body = r.into_string().unwrap();
        let seg_line = body.lines().find(|l| l.starts_with("http://127.0.0.1")).unwrap().to_string();
        assert!(seg_line.contains("seg0.ts"));
        let seg = ureq::get(&seg_line).call().unwrap().into_string().unwrap();
        assert_eq!(seg, "TSDATA");
    }

    #[test]
    fn parses_target() {
        let p = proxied(1, "http://a.b/c?d=1&e=2");
        let path = p.trim_start_matches("http://127.0.0.1:1");
        assert_eq!(target_url(path).unwrap(), "http://a.b/c?d=1&e=2");
    }
}
