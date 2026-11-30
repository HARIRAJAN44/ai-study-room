import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  Input,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { roomApi } from '../services/api';
import {
  getMobileHostStatus,
  startMobileHostServer,
  stopMobileHostServer,
} from '../services/mobileHost';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';
import type { AiEngineMode, ConnectionMode, ThemePreference } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export const SettingsScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const user = useAppStore((s) => s.user);
  const themePreference = useAppStore((s) => s.themePreference);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const connectionMode = useAppStore((s) => s.connectionMode);
  const setConnectionMode = useAppStore((s) => s.setConnectionMode);
  const aiEngineMode = useAppStore((s) => s.aiEngineMode);
  const setAiEngineMode = useAppStore((s) => s.setAiEngineMode);
  const backendUrl = useAppStore((s) => s.backendUrl);
  const setBackendUrl = useAppStore((s) => s.setBackendUrl);

  const [urlDraft, setUrlDraft] = useState(backendUrl);
  const [detectStatus, setDetectStatus] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [mobileHostRunning, setMobileHostRunning] = useState(false);

  const handleStartMobileHost = async () => {
    try {
      const info = await startMobileHostServer(8787);
      setMobileHostRunning(true);
      let activeUrl = info.tunnelUrl || info.localUrl;
      let gotTunnel = Boolean(info.tunnelUrl);
      if (info.hasBundledCloudflared && !info.tunnelUrl) {
        setDetectStatus('Starting mobile server & generating Cloudflare Quick Tunnel URL...');
        for (let attempt = 0; attempt < 10; attempt++) {
          await new Promise<void>((r) => setTimeout(r, 1000));
          const refreshed = await getMobileHostStatus();
          if (refreshed?.tunnelUrl) {
            activeUrl = refreshed.tunnelUrl;
            gotTunnel = true;
            break;
          }
        }
      }
      setConnectionMode('cloud');
      setUrlDraft(activeUrl);
      setBackendUrl(activeUrl);
      setDetectStatus(
        gotTunnel
          ? `Cloudflare Tunnel active: ${activeUrl}`
          : `Mobile Host active on Wi-Fi/Hotspot: ${activeUrl}`
      );
    } catch (err) {
      Alert.alert(
        'Mobile Host Error',
        err instanceof Error ? err.message : 'Unable to start mobile host server.'
      );
    }
  };

  const handleStopMobileHost = async () => {
    await stopMobileHostServer();
    setMobileHostRunning(false);
    setDetectStatus('Mobile host server stopped.');
  };

  const handleAutoDetect = async (customUrl?: string) => {
    setDetecting(true);
    setDetectStatus('Scanning for live Cloudflare backend...');
    const found = await roomApi.autoDetectLiveBackend(customUrl ?? urlDraft);
    setDetecting(false);
    if (found) {
      setUrlDraft(found);
      setBackendUrl(found);
      setDetectStatus(`Connected to ${found}`);
    } else {
      setDetectStatus(
        'No live backend reachable yet. Run cloudflare/scripts/start-tunnel.ps1 on your PC or enter your deployed Worker URL.'
      );
    }
  };

  const handleSaveUrl = () => {
    setBackendUrl(urlDraft);
    Alert.alert('Saved', 'Cloudflare Worker URL updated.');
  };

  return (
    <ScreenContainer>
      <SectionHeader title="Settings" subtitle="Profile, appearance, and backend connection." />

      <Card style={styles.card}>
        <View style={styles.profileRow}>
          <View>
            <Text style={[styles.title, { color: theme.colors.text }]}>
              {user?.avatar} {user?.displayName}
            </Text>
            <Text style={[styles.sub, { color: theme.colors.textMuted }]}>
              ID: {user?.participantId}
            </Text>
          </View>
          <Button
            title="Edit"
            variant="outline"
            onPress={() => navigation.navigate('ProfileSetup', { isEditing: true })}
          />
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Appearance</Text>
        <View style={styles.row}>
          {(['system', 'light', 'dark'] as ThemePreference[]).map((pref) => {
            const active = pref === themePreference;
            return (
              <Pressable
                key={pref}
                onPress={() => setThemePreference(pref)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {pref.charAt(0).toUpperCase() + pref.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={styles.card}>
        <View style={styles.modeHeader}>
          <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Backend Mode</Text>
          <StatusBadge
            label={connectionMode === 'cloud' ? 'CLOUDFLARE LIVE' : 'LOCAL DEV'}
            tone={connectionMode === 'cloud' ? 'success' : 'warning'}
          />
        </View>
        <Text style={[styles.sub, { color: theme.colors.textMuted }]}>
          Use Cloudflare Live for real multi-device rooms via Workers + Durable Objects, or Local Dev Mode for offline single-device testing.
        </Text>
        <View style={styles.row}>
          {(['local_dev', 'cloud'] as ConnectionMode[]).map((m) => {
            const active = m === connectionMode;
            return (
              <Pressable
                key={m}
                onPress={() => {
                setConnectionMode(m);
                if (m === 'cloud') {
                  handleAutoDetect();
                } else {
                  setDetectStatus(null);
                }
              }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {m === 'local_dev' ? 'Local Dev Mode' : 'Cloudflare Live'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Input
          label="Cloudflare Worker / Tunnel URL"
          placeholder="https://ai-study-room-backend.<subdomain>.workers.dev"
          value={urlDraft}
          onChangeText={setUrlDraft}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {detectStatus ? (
          <Text style={[styles.sub, { color: theme.colors.textSecondary }]}>{detectStatus}</Text>
        ) : null}
        <View style={styles.row}>
          <Button
            title="Auto-Detect Live"
            onPress={() => handleAutoDetect()}
            loading={detecting}
            style={styles.flexBtn}
          />
          <Button
            title="Save URL"
            variant="secondary"
            onPress={handleSaveUrl}
            style={styles.flexBtn}
          />
        </View>
        <Button
          title={mobileHostRunning ? 'Stop Mobile Host Server' : 'Host on This Phone (No PC)'}
          variant={mobileHostRunning ? 'danger' : 'outline'}
          onPress={mobileHostRunning ? handleStopMobileHost : handleStartMobileHost}
        />
      </Card>

      <Card style={styles.card}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          Hybrid AI Connection Engine
        </Text>
        <Text style={[styles.sub, { color: theme.colors.textMuted }]}>
          Mode 1 uses your installed ChatGPT/Gemini app via Android Share (no API keys). Mode 2 uses official OpenAI/Gemini APIs configured by the app owner on the Cloudflare backend.
        </Text>
        <View style={styles.row}>
          {(['share_app', 'official_api'] as AiEngineMode[]).map((mode) => {
            const active = mode === aiEngineMode;
            return (
              <Pressable
                key={mode}
                onPress={() => setAiEngineMode(mode)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {mode === 'share_app' ? 'Mode 1: Existing Apps' : 'Mode 2: Official API'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 12 },
  profileRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 12, lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '700' },
  modeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  flexBtn: { flex: 1 },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
});

