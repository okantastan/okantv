#!/bin/bash
# OkanTV için minimal FFmpeg: sadece giriş okuma, ses çevirme (AAC) ve MPEG-TS çıkışı.
# Kullanım: build.sh win   -> Windows ffmpeg.exe (mingw)
#           build.sh linux -> aynı ayarlarla Linux test sürümü
set -e
TARGET=$1
SRC=/home/claude/ffbuild/src
OUT=/home/claude/ffbuild/out-$TARGET
rm -rf "$OUT" && mkdir -p "$OUT" && cd "$OUT"

COMMON="--disable-everything --disable-doc --disable-debug --disable-autodetect --disable-ffplay --disable-ffprobe
 --enable-ffmpeg --enable-static --disable-shared --enable-small --enable-network
 --enable-protocol=http,https,tcp,tls,file,pipe,hls,crypto,httpproxy
 --enable-demuxer=hls,mpegts,mov,matroska,flv,aac,ac3,eac3,mp3,avi,mpegps,wav,dts,truehd,webm_dash_manifest
 --enable-muxer=mpegts,mp4,adts,null,matroska
 --enable-decoder=aac,aac_latm,ac3,ac3_fixed,eac3,mp1,mp2,mp3,mp3float,mp2float,dca,truehd,mlp,opus,vorbis,flac,pcm_s16le,pcm_s16be,pcm_s24le,pcm_bluray,pcm_dvd
 --enable-encoder=aac
 --enable-parser=h264,hevc,aac,aac_latm,ac3,mpegaudio,dca,mpeg4video,mpegvideo,av1,vp9,opus,mlp,flac
 --enable-bsf=h264_mp4toannexb,hevc_mp4toannexb,aac_adtstoasc,extract_extradata,vp9_superframe,dts2pts
 --enable-filter=aresample,aformat,anull,null,volume,pan,atrim,trim,format,crop,hflip,vflip,transpose
 --enable-swresample"

if [ "$TARGET" = "win" ]; then
  $SRC/configure $COMMON --target-os=mingw32 --arch=x86_64 --cross-prefix=x86_64-w64-mingw32- \
    --enable-schannel --extra-ldflags="-static" --pkg-config-flags=--static
else
  $SRC/configure $COMMON --enable-openssl 2>/dev/null || $SRC/configure $COMMON --enable-gnutls
fi
make -j2 > make.log 2>&1
if [ "$TARGET" = "win" ]; then x86_64-w64-mingw32-strip ffmpeg.exe; ls -la ffmpeg.exe; else strip ffmpeg; ls -la ffmpeg; fi
