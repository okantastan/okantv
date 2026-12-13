import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../AppContext';
import { Btn, Chip } from '../components/ui';
import { login as xtreamLogin, normalizeServer, xtreamFromM3uLink, type Account } from '../shared';
import { C } from '../theme';

export default function Login() {
  const { login, loading, error } = useApp();
  const [type, setType] = useState<'xtream' | 'm3u'>('xtream');
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async () => {
    setMsg(null);
    setBusy(true);
    try {
      let acc: Account;
      if (type === 'm3u') {
        const asXtream = xtreamFromM3uLink(m3uUrl);
        acc = asXtream
          ? { type: 'xtream', name: 'IPTV', ...asXtream, m3uUrl: '' }
          : { type: 'm3u', name: 'IPTV', server: '', username: '', password: '', m3uUrl: m3uUrl.trim() };
      } else {
        acc = { type: 'xtream', name: 'IPTV', server: normalizeServer(server), username: username.trim(), password, m3uUrl: '' };
      }
      if (acc.type === 'xtream') await xtreamLogin(acc);
      await login(acc);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={st.wrap}>
      <View style={st.card}>
        <Text style={st.logo}>
          okan<Text style={{ color: C.accent }}>tv</Text>
        </Text>
        <Text style={st.muted}>IPTV hesabını ekle. Bilgilerin sadece bu cihazda saklanır.</Text>
        <View style={{ flexDirection: 'row', marginTop: 4 }}>
          <Chip label="Kullanıcı adı / şifre" active={type === 'xtream'} onPress={() => setType('xtream')} preferred />
          <Chip label="M3U linki" active={type === 'm3u'} onPress={() => setType('m3u')} />
        </View>
        {type === 'xtream' ? (
          <>
            <Field label="Sunucu adresi" value={server} onChange={setServer} placeholder="http://sunucu.com:8080" />
            <Field label="Kullanıcı adı" value={username} onChange={setUsername} />
            <Field label="Şifre" value={password} onChange={setPassword} secure />
          </>
        ) : (
          <Field label="M3U liste linki" value={m3uUrl} onChange={setM3uUrl} placeholder="http://sunucu.com/get.php?username=...&password=..." />
        )}
        {msg || error ? <Text style={st.error}>{msg || error}</Text> : null}
        <View style={{ marginTop: 6 }}>
          <Btn label={busy || loading ? loading || 'Bağlanılıyor…' : 'Bağlan'} primary onPress={submit} />
        </View>
      </View>
    </View>
  );
}

function Field({ label, value, onChange, placeholder, secure }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; secure?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={C.muted}
        secureTextEntry={secure}
        autoCapitalize="none"
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[st.input, focused && { borderColor: C.accent }]}
      />
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  card: { width: 440, backgroundColor: C.surface, borderRadius: 18, padding: 24, gap: 10, borderWidth: 1, borderColor: C.line },
  logo: { color: C.text, fontSize: 34, fontWeight: '800' },
  muted: { color: C.muted, fontSize: 13 },
  label: { color: C.text2, fontSize: 12, fontWeight: '600' },
  input: { height: 40, borderRadius: 10, borderWidth: 2, borderColor: C.line, backgroundColor: '#121318', color: C.text, paddingHorizontal: 12, fontSize: 14 },
  error: { color: '#ffc9c4', fontSize: 13 },
});
