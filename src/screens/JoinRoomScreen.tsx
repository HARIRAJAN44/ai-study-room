import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  ErrorBanner,
  Input,
  ScreenContainer,
  SectionHeader,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { readFromClipboard } from '../services/aiBridge';
import { useAppStore } from '../store/useAppStore';

type Props = NativeStackScreenProps<RootStackParamList, 'JoinRoom'>;

export const JoinRoomScreen: React.FC<Props> = ({ navigation, route }) => {
  const joinRoom = useAppStore((s) => s.joinRoom);
  const connectionMode = useAppStore((s) => s.connectionMode);
  const backendUrl = useAppStore((s) => s.backendUrl);
  const setConnectionMode = useAppStore((s) => s.setConnectionMode);
  const setBackendUrl = useAppStore((s) => s.setBackendUrl);
  const isLoading = useAppStore((s) => s.isLoading);
  const errorMessage = useAppStore((s) => s.errorMessage);
  const clearError = useAppStore((s) => s.clearError);

  const [roomId, setRoomId] = useState(route.params?.initialRoomId ?? '');
  const [passkey, setPasskey] = useState(route.params?.initialPasskey ?? '');
  const [tunnelUrl, setTunnelUrl] = useState(connectionMode === 'cloud' ? backendUrl : '');
  const [formError, setFormError] = useState('');

  const handlePasteInvite = async () => {
    const raw = await readFromClipboard();
    if (!raw.trim()) {
      setFormError('Clipboard is empty. Copy the invite message from your friend first.');
      return;
    }
    setFormError('');
    const idMatch = raw.match(/Room\s*ID\s*:\s*([A-Z0-9_-]+)/i);
    const passMatch = raw.match(/Room\s*Password\s*:\s*([A-Z0-9_-]+)|Passkey\s*:\s*([A-Z0-9_-]+)/i);
    const urlMatch = raw.match(/(https?:\/\/[^\s]+)/i);

    if (idMatch?.[1]) setRoomId(idMatch[1].trim().toUpperCase());
    const foundPass = passMatch?.[1] || passMatch?.[2];
    if (foundPass) setPasskey(foundPass.trim().toUpperCase());
    if (urlMatch?.[1]) setTunnelUrl(urlMatch[1].trim());
  };

  const handleJoin = async () => {
    setFormError('');
    if (roomId.trim().length < 4) {
      setFormError('Enter a valid Room ID.');
      return;
    }
    if (passkey.trim().length < 4) {
      setFormError('Enter the room password / passkey.');
      return;
    }
    if (tunnelUrl.trim().startsWith('http')) {
      setBackendUrl(tunnelUrl.trim());
      setConnectionMode('cloud');
    }

    const ok = await joinRoom(roomId, passkey);
    if (ok) {
      const updatedRoom = useAppStore.getState().activeRoom;
      if (updatedRoom && updatedRoom.status !== 'lobby') {
        navigation.replace('LiveInterview');
      } else {
        navigation.replace('RoomLobby');
      }
    }
  };

  return (
    <ScreenContainer>
      <SectionHeader
        title="Join Study Room"
        subtitle="Paste your friend's invite or enter Room ID, Password, and Cloudflare Link."
      />

      {errorMessage ? <ErrorBanner message={errorMessage} onDismiss={clearError} /> : null}
      {formError ? <ErrorBanner message={formError} onDismiss={() => setFormError('')} /> : null}

      <View style={styles.pasteRow}>
        <Button title="Paste Full Invite from Clipboard" variant="secondary" onPress={handlePasteInvite} />
      </View>

      <Card style={styles.card}>
        <Input
          label="Room ID"
          placeholder="e.g. A7K9P2"
          value={roomId}
          onChangeText={setRoomId}
          autoCapitalize="characters"
          maxLength={16}
        />
        <Input
          label="Room Password (Passkey)"
          placeholder="Enter room password"
          value={passkey}
          onChangeText={setPasskey}
          autoCapitalize="characters"
          maxLength={24}
        />
        <Input
          label="Cloudflare Link (Required across different networks)"
          placeholder="https://xxxx.trycloudflare.com"
          value={tunnelUrl}
          onChangeText={setTunnelUrl}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </Card>

      <Button title="Join Room" onPress={handleJoin} loading={isLoading} />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  pasteRow: { marginBottom: 4 },
  card: { gap: 16 },
});
