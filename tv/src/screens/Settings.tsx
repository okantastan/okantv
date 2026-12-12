import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Btn, Chip } from '../components/ui';
import { accountInfo, type AccountInfo } from '../shared';
import { C, PAD } from '../theme';

export default function Settings() {
  const { account, library, settings, updateSettings, logout, refresh, loading } = useApp();
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (account?.type === 'xtream') accountInfo(account).then(setInfo).catch(() => undefined);
  }, [account]);
  if (!account) return null;

  const rows: [string, string][] = [
    ['Hesap', account.type === 'xtream' ? `${account.username} @ ${account.server}` : 'M3U listesi'],
    ...(info ? ([
      ['Durum', info.status || '-'],
      ['Bitiş', info.expDate ? new Date(info.expDate).toLocaleDateString('tr-TR') : 'Süresiz'],
      ['Bağlantı', `${info.activeConnections || 0} / ${info.maxConnections || '?'}`],
    ] as [string, string][]) : []),
    ...(library ? ([
      ['İçerik', `${library.live.items.length} kanal · ${library.movie.items.length} film · ${library.series.items.length} dizi`],
      ['Son yenileme', new Date(library.loadedAt).toLocaleString('tr-TR')],
    ] as [string, string][]) : []),
  ];

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: PAD, paddingBottom: 40, gap: 18 }}>
      <Text style={st.h1}>Ayarlar</Text>
      <View style={st.panel}>
        {rows.map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', gap: 12 }}>
            <Text style={[st.muted, { width: 110 }]}>{k}</Text>
            <Text style={st.text}>{v}</Text>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <Btn label={loading ? 'Yenileniyor…' : 'Listeyi yenile'} primary preferred onPress={refresh} />
          {confirm ? <Btn label="Eminim, çıkış yap" onPress={logout} /> : <Btn label="Çıkış yap" onPress={() => setConfirm(true)} />}
        </View>
      </View>
      <View style={st.panel}>
        <Text style={st.label}>Tercih edilen ses dili</Text>
        <View style={{ flexDirection: 'row' }}>
          <Chip label="Türkçe" active={settings.audioLang === 'tur'} onPress={() => updateSettings({ audioLang: 'tur' })} />
          <Chip label="İngilizce" active={settings.audioLang === 'eng'} onPress={() => updateSettings({ audioLang: 'eng' })} />
          <Chip label="Orijinal" active={settings.audioLang === 'orig'} onPress={() => updateSettings({ audioLang: 'orig' })} />
        </View>
        <Text style={[st.label, { marginTop: 10 }]}>Canlı yayın formatı</Text>
        <View style={{ flexDirection: 'row' }}>
          <Chip label="HLS (m3u8)" active={settings.liveFormat === 'm3u8'} onPress={() => updateSettings({ liveFormat: 'm3u8' })} />
          <Chip label="MPEG-TS (ts)" active={settings.liveFormat === 'ts'} onPress={() => updateSettings({ liveFormat: 'ts' })} />
        </View>
        <Text style={st.muted}>Bir kanal açılmazsa diğer formatı dene.</Text>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  h1: { color: C.text, fontSize: 26, fontWeight: '800', marginTop: 10 },
  panel: { backgroundColor: C.surface, borderRadius: 16, padding: 18, gap: 8, maxWidth: 760 },
  muted: { color: C.muted, fontSize: 12 },
  text: { color: C.text, fontSize: 13, flex: 1 },
  label: { color: C.text2, fontSize: 13, fontWeight: '700' },
});
