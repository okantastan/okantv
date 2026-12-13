import { useState, type FormEvent } from 'react';
import { useApp } from '../app/AppContext';
import type { Account } from '../lib/types';
import { login as xtreamLogin, normalizeServer, xtreamFromM3uLink } from '../lib/xtream';

export default function Login() {
  const { login, loading, error } = useApp();
  const [type, setType] = useState<'xtream' | 'm3u'>('xtream');
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      let acc: Account;
      if (type === 'm3u') {
        const asXtream = xtreamFromM3uLink(m3uUrl);
        // get.php linki yapıştırıldıysa Xtream olarak bağlan: afiş, özet, yayın akışı da gelir
        acc = asXtream
          ? { type: 'xtream', name: 'IPTV', ...asXtream, m3uUrl: '' }
          : { type: 'm3u', name: 'IPTV', server: '', username: '', password: '', m3uUrl: m3uUrl.trim() };
      } else {
        acc = { type: 'xtream', name: 'IPTV', server: normalizeServer(server), username: username.trim(), password, m3uUrl: '' };
      }
      if (acc.type === 'xtream') await xtreamLogin(acc);
      await login(acc);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const disabled = busy || !!loading || (type === 'xtream' ? !server || !username || !password : !m3uUrl);

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <div className="logo big">
          okan<span>tv</span>
        </div>
        <p className="muted">IPTV hesabını ekle. Bilgilerin sadece bu bilgisayarda saklanır.</p>

        <div className="segmented full" role="group">
          <button type="button" className={type === 'xtream' ? 'active' : ''} onClick={() => setType('xtream')}>
            Kullanıcı adı / şifre
          </button>
          <button type="button" className={type === 'm3u' ? 'active' : ''} onClick={() => setType('m3u')}>
            M3U linki
          </button>
        </div>

        {type === 'xtream' ? (
          <>
            <label className="field">
              <span className="field-label">Sunucu adresi</span>
              <input className="input" placeholder="http://sunucu.com:8080" value={server} onChange={(e) => setServer(e.target.value)} autoFocus />
            </label>
            <label className="field">
              <span className="field-label">Kullanıcı adı</span>
              <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
            </label>
            <label className="field">
              <span className="field-label">Şifre</span>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
          </>
        ) : (
          <label className="field">
            <span className="field-label">M3U liste linki</span>
            <input className="input" placeholder="http://sunucu.com/get.php?username=...&password=...&type=m3u_plus" value={m3uUrl} onChange={(e) => setM3uUrl(e.target.value)} autoFocus />
            <span className="muted small">get.php linki yapıştırırsan otomatik olarak kullanıcı adı/şifre girişine çevrilir.</span>
          </label>
        )}

        {(msg || error) && <div className="inline-error">{msg || error}</div>}

        <button className="btn btn-primary btn-lg full" type="submit" disabled={disabled}>
          {busy || loading ? loading || 'Bağlanılıyor…' : 'Bağlan'}
        </button>
      </form>
    </div>
  );
}
