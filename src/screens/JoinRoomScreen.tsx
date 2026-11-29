import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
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
import { useAppStore } from '../store/useAppStore';

type Props = NativeStackScreenProps<RootStackParamList, 'JoinRoom'>;

export const JoinRoomScreen: React.FC<Props> = ({ navigation, route }) => {
  const joinRoom = useAppStore((s) => s.joinRoom);
  const isLoading = useAppStore((s) => s.isLoading);
  const errorMessage = useAppStore((s) => s.errorMessage);
  const clearError = useAppStore((s) => s.clearError);

  const [roomId, setRoomId] = useState(route.params?.initialRoomId ?? '');
  const [passkey, setPasskey] = useState(route.params?.initialPasskey ?? '');
  const [formError, setFormError] = useState('');

  const handleJoin = async () => {
    setFormError('');
    if (roomId.trim().length < 4) {
      setFormError('Enter a valid Room ID.');
      return;
    }
    if (passkey.trim().length < 4) {
      setFormError('Enter the room passkey.');
      return;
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
        subtitle="Enter the Room ID and passkey shared by the room host."
      />

      {errorMessage ? <ErrorBanner message={errorMessage} onDismiss={clearError} /> : null}
      {formError ? <ErrorBanner message={formError} onDismiss={() => setFormError('')} /> : null}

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
          label="Room Passkey"
          placeholder="Enter passkey"
          value={passkey}
          onChangeText={setPasskey}
          autoCapitalize="characters"
          maxLength={24}
        />
      </Card>

      <Button title="Join Room" onPress={handleJoin} loading={isLoading} />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 16 },
});

