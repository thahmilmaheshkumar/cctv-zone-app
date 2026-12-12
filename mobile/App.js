import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import CameraFeed from './src/components/CameraFeed';
import ZoneEditor from './src/components/ZoneEditor';
import { getSettings, loadSettings, saveSettings, theme } from './src/config';
import { saveZone, sendTestNotification } from './src/api';
import { useAlerts, useCameras } from './src/hooks';

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [version, setVersion] = useState(0); // bump to re-run polling/push setup after settings change
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadSettings().then((hadSaved) => {
      setReady(true);
      if (!hadSaved) setShowSettings(true); // first launch: ask for the server address
    });
  }, []);

  const { cameras, error, patchCamera } = useCameras(ready, version);
  const alerts = useAlerts(ready, version);

  const selected = cameras.find((c) => c.id === selectedId) || null;
  const anyAlarm = cameras.some((c) => c.person_in_zone);

  const closeCamera = () => {
    setSelectedId(null);
    setEditing(false);
  };

  const onSaveZone = useCallback(
    async (points) => {
      if (!selected) return;
      setSaving(true);
      try {
        const res = await saveZone(selected.id, points);
        patchCamera(selected.id, { zone: res.points });
        setEditing(false);
      } catch (e) {
        Alert.alert('Could not save zone', e.message);
      } finally {
        setSaving(false);
      }
    },
    [selected, patchCamera]
  );

  const onTest = async () => {
    try {
      const r = await sendTestNotification();
      Alert.alert(
        'Test sent',
        r.phones > 0
          ? 'You should get a notification in a few seconds.'
          : 'No phone is registered for push yet (see the banner on the home screen).'
      );
    } catch (e) {
      Alert.alert('Test failed', e.message);
    }
  };

  const gap = 8;
  const tileW = (width - 16 * 2 - gap) / 2;

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />

      <View style={styles.header}>
        {selected ? (
          <TouchableOpacity onPress={closeCamera} hitSlop={10}>
            <Text style={styles.link}>‹ All cameras</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.title}>Zone Guard</Text>
        )}
        <TouchableOpacity onPress={() => setShowSettings(true)} hitSlop={10}>
          <Text style={styles.link}>Settings</Text>
        </TouchableOpacity>
      </View>

      {!selected && (
        <ScrollView contentContainerStyle={styles.scroll}>
          {error && (
            <Text style={styles.error}>
              Cannot reach the server at {getSettings().baseUrl}. Open Settings and enter your PC's IP address (phone
              and PC on the same Wi-Fi, backend running). {'\n'}({error})
            </Text>
          )}
          {alerts.mode !== 'push' && alerts.mode !== 'starting' && <Text style={styles.warn}>{alerts.message}</Text>}
          {anyAlarm && <Text style={styles.alarm}>Person detected inside a zone</Text>}

          <View style={[styles.grid, { gap }]}>
            {cameras.map((cam) => (
              <TouchableOpacity
                key={cam.id}
                activeOpacity={0.85}
                onPress={() => setSelectedId(cam.id)}
                style={[styles.tile, { width: tileW }, cam.person_in_zone && styles.tileAlarm]}
              >
                <CameraFeed camera={cam} width={tileW - 2} frameWidth={360} fps={12} />
                <View style={styles.tileFooter}>
                  <View style={[styles.dot, { backgroundColor: cam.online ? theme.ok : theme.danger }]} />
                  <Text style={styles.tileName} numberOfLines={1}>
                    {cam.name}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
          {cameras.length === 0 && !error && <Text style={styles.muted}>Loading cameras…</Text>}
        </ScrollView>
      )}

      {selected && (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.maxHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{selected.name}</Text>
              <Text style={styles.muted}>
                {!selected.online
                  ? 'Offline'
                  : selected.person_in_zone
                  ? 'Person inside the zone'
                  : `Zone clear · ${selected.people_count} ${selected.people_count === 1 ? 'person' : 'people'} in view`}
              </Text>
            </View>
            {!editing && (
              <TouchableOpacity
                style={[styles.editBtn, !selected.online && styles.disabled]}
                onPress={() => setEditing(true)}
                disabled={!selected.online}
              >
                <Text style={styles.editText}>Edit zone</Text>
              </TouchableOpacity>
            )}
          </View>

          {editing ? (
            <ZoneEditor
              key={selected.id}
              camera={selected}
              width={width - 32}
              saving={saving}
              onSave={onSaveZone}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <CameraFeed camera={selected} width={width - 32} frameWidth={960} fps={20} />
          )}
        </ScrollView>
      )}

      <SettingsModal
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        onSaved={() => {
          setShowSettings(false);
          setVersion((v) => v + 1);
        }}
        onTest={onTest}
        pushMessage={alerts.message}
      />
    </SafeAreaView>
  );
}

function SettingsModal({ visible, onClose, onSaved, onTest, pushMessage }) {
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');

  useEffect(() => {
    if (visible) {
      const s = getSettings();
      setBaseUrl(s.baseUrl);
      setApiKey(s.apiKey);
    }
  }, [visible]);

  const save = async () => {
    let url = baseUrl.trim();
    if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
    await saveSettings({ baseUrl: url, apiKey: apiKey.trim() });
    onSaved();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBack}>
        <View style={styles.modal}>
          <Text style={styles.title}>Server settings</Text>

          <Text style={styles.label}>Backend address</Text>
          <TextInput
            style={styles.input}
            value={baseUrl}
            onChangeText={setBaseUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://192.168.1.10:8000"
            placeholderTextColor={theme.muted}
          />

          <Text style={styles.label}>API key (optional)</Text>
          <TextInput
            style={styles.input}
            value={apiKey}
            onChangeText={setApiKey}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            placeholder="same as API_KEY on the server"
            placeholderTextColor={theme.muted}
          />

          <Text style={[styles.muted, { marginTop: 10 }]}>{pushMessage}</Text>

          <View style={styles.modalRow}>
            <TouchableOpacity style={[styles.mBtn, styles.mGhost]} onPress={onTest}>
              <Text style={styles.mText}>Test alert</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.mBtn, styles.mGhost]} onPress={onClose}>
              <Text style={styles.mText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.mBtn, styles.mPrimary]} onPress={save}>
              <Text style={styles.mText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: { color: theme.text, fontSize: 20, fontWeight: '700' },
  link: { color: theme.accent, fontSize: 15 },
  scroll: { paddingHorizontal: 16, paddingBottom: 40 },
  muted: { color: theme.muted, fontSize: 13, marginTop: 2 },
  error: { color: theme.danger, marginBottom: 10 },
  warn: { color: '#facc15', marginBottom: 10, fontSize: 12 },
  alarm: {
    color: '#fff',
    backgroundColor: theme.danger,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { backgroundColor: theme.card, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: theme.border },
  tileAlarm: { borderColor: theme.danger, borderWidth: 2 },
  tileFooter: { flexDirection: 'row', alignItems: 'center', padding: 8, gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tileName: { color: theme.text, fontSize: 13, flex: 1 },
  maxHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  editBtn: { backgroundColor: theme.accent, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  editText: { color: '#fff', fontWeight: '600' },
  disabled: { opacity: 0.4 },
  modalBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modal: { backgroundColor: theme.card, padding: 20, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  label: { color: theme.muted, marginTop: 14, marginBottom: 6, fontSize: 12 },
  input: {
    backgroundColor: theme.bg,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 8,
    color: theme.text,
    padding: 12,
  },
  modalRow: { flexDirection: 'row', gap: 8, marginTop: 20, marginBottom: 10 },
  mBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  mGhost: { borderWidth: 1, borderColor: theme.border },
  mPrimary: { backgroundColor: theme.accent },
  mText: { color: theme.text, fontWeight: '600' },
});
