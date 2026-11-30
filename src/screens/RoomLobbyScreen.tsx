import React from 'react';
import { Alert, Pressable, Share, StyleSheet, Switch, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  ErrorBanner,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { copyToClipboard } from '../services/aiBridge';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'RoomLobby'>;

export const RoomLobbyScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const user = useAppStore((s) => s.user);
  const room = useAppStore((s) => s.activeRoom);
  const passkey = useAppStore((s) => s.activePasskey);
  const connectionMode = useAppStore((s) => s.connectionMode);
  const backendUrl = useAppStore((s) => s.backendUrl);
  const wsConnected = useAppStore((s) => s.wsConnected);
  const isLoading = useAppStore((s) => s.isLoading);
  const errorMessage = useAppStore((s) => s.errorMessage);
  const clearError = useAppStore((s) => s.clearError);
  const toggleReady = useAppStore((s) => s.toggleReady);
  const startSession = useAppStore((s) => s.startSession);
  const updateRoomSettings = useAppStore((s) => s.updateRoomSettings);
  const addLocalTestPeer = useAppStore((s) => s.addLocalTestPeer);
  const leaveRoom = useAppStore((s) => s.leaveRoom);

  if (!room || !user) {
    return (
      <ScreenContainer>
        <ErrorBanner message="No active room found." />
        <Button title="Back to Home" onPress={() => navigation.replace('HomeDashboard')} />
      </ScreenContainer>
    );
  }

  const isOwner = room.ownerId === user.participantId;
  const isOperator = room.activeOperatorId === user.participantId;
  const me = room.participants.find((p) => p.participantId === user.participantId);

  const handleShareInvite = async () => {
    const deepLink =
      connectionMode === 'cloud'
        ? `\nInvite Link: aistudyroom://join?roomId=${encodeURIComponent(room.roomId)}&passkey=${encodeURIComponent(passkey ?? '')}&url=${encodeURIComponent(backendUrl)}`
        : '';
    const msg = `Join my AI Study Room!\nRoom: ${room.name} (${room.topic})\nRoom ID: ${room.roomId}\nPasskey: ${passkey ?? '(ask host)'}${deepLink}`;
    await Share.share({ message: msg, title: 'AI Study Room Invite' });
  };

  const handleCopyDetails = () => {
    copyToClipboard(`Room ID: ${room.roomId}\nPasskey: ${passkey ?? ''}`);
    Alert.alert('Copied', 'Room ID and passkey copied to clipboard.');
  };

  const handleStart = async () => {
    const ok = await startSession();
    if (ok) {
      navigation.replace('LiveInterview');
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topBar}>
        <StatusBadge
          label={connectionMode === 'cloud' ? (wsConnected ? 'LIVE SYNC' : 'RECONNECTING') : 'LOCAL DEV MODE'}
          tone={wsConnected ? 'success' : 'warning'}
        />
        <StatusBadge label={`${room.participants.length}/${room.maxParticipants} JOINED`} tone="info" />
      </View>

      {errorMessage ? <ErrorBanner message={errorMessage} onDismiss={clearError} /> : null}

      <Card style={styles.card}>
        <Text style={[styles.roomTitle, { color: theme.colors.text }]}>{room.name}</Text>
        <Text style={[styles.roomSub, { color: theme.colors.textSecondary }]}>
          {room.topic} • {room.difficulty} • {room.questionTimerSeconds}s timer
        </Text>

        <View style={[styles.inviteBox, { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border }]}>
          <View>
            <Text style={[styles.codeLabel, { color: theme.colors.textMuted }]}>ROOM ID</Text>
            <Text style={[styles.codeValue, { color: theme.colors.text }]}>{room.roomId}</Text>
          </View>
          <View>
            <Text style={[styles.codeLabel, { color: theme.colors.textMuted }]}>PASSKEY</Text>
            <Text style={[styles.codeValue, { color: theme.colors.primary }]}>
              {passkey ?? '••••••'}
            </Text>
          </View>
        </View>

        <View style={styles.rowBtns}>
          <Button title="Share Invite" onPress={handleShareInvite} style={styles.flexBtn} />
          <Button title="Copy Code" variant="secondary" onPress={handleCopyDetails} style={styles.flexBtn} />
        </View>
      </Card>

      <SectionHeader
        title="Participants"
        subtitle="Minimum 2 participants required to begin"
        right={
          connectionMode === 'local_dev' ? (
            <Pressable onPress={() => addLocalTestPeer()}>
              <Text style={[styles.link, { color: theme.colors.primary }]}>+ Add Test Peer</Text>
            </Pressable>
          ) : null
        }
      />

      <Card style={styles.card}>
        {room.participants.map((p) => (
          <View key={p.participantId} style={[styles.participantRow, { borderBottomColor: theme.colors.border }]}>
            <View style={styles.pLeft}>
              <Text style={styles.avatar}>{p.avatar}</Text>
              <View>
                <Text style={[styles.pName, { color: theme.colors.text }]}>
                  {p.displayName} {p.participantId === user.participantId ? '(You)' : ''}
                </Text>
                <View style={styles.badgesRow}>
                  {p.role === 'owner' ? <StatusBadge label="Host" tone="primary" /> : null}
                  {p.isOperator ? <StatusBadge label="AI Operator" tone="info" /> : null}
                  <StatusBadge
                    label={p.isReady ? 'Ready' : 'Waiting'}
                    tone={p.isReady ? 'success' : 'neutral'}
                  />
                </View>
              </View>
            </View>
            {isOwner && p.participantId !== user.participantId ? (
              <Pressable
                onPress={() => updateRoomSettings({ removeParticipantId: p.participantId })}
              >
                <Text style={[styles.removeText, { color: theme.colors.danger }]}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </Card>

      {isOwner ? (
        <Card style={styles.card}>
          <Text style={[styles.hostTitle, { color: theme.colors.text }]}>Host Controls</Text>
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: theme.colors.textSecondary }]}>
              Lock Room (prevent new joins)
            </Text>
            <Switch
              value={room.isLocked}
              onValueChange={(v) => updateRoomSettings({ isLocked: v })}
            />
          </View>
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: theme.colors.textSecondary }]}>
              Accept Late Submissions
            </Text>
            <Switch
              value={room.allowLateSubmissions}
              onValueChange={(v) => updateRoomSettings({ allowLateSubmissions: v })}
            />
          </View>
        </Card>
      ) : null}

      <View style={styles.footerBtns}>
        <Button
          title={me?.isReady ? 'Mark Not Ready' : 'Mark Ready'}
          variant="secondary"
          onPress={() => toggleReady(!me?.isReady)}
        />
        {isOwner ? (
          <Button
            title="Start Interview Session"
            onPress={handleStart}
            loading={isLoading}
          />
        ) : room.status !== 'lobby' ? (
          <Button
            title="Enter Live Interview"
            onPress={() => navigation.replace('LiveInterview')}
          />
        ) : null}
        {isOperator ? (
          <Button
            title="Configure AI Operator"
            variant="outline"
            onPress={() => navigation.navigate('AiConfiguration')}
          />
        ) : null}
        <Button
          title="Leave Room"
          variant="ghost"
          onPress={() => {
            leaveRoom();
            navigation.replace('HomeDashboard');
          }}
        />
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  card: { gap: 12 },
  roomTitle: { fontSize: 20, fontWeight: '800' },
  roomSub: { fontSize: 13 },
  inviteBox: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  codeLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  codeValue: { fontSize: 20, fontWeight: '800', fontFamily: 'monospace', marginTop: 2 },
  rowBtns: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
  link: { fontSize: 13, fontWeight: '700' },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar: { fontSize: 24 },
  pName: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  badgesRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  removeText: { fontSize: 13, fontWeight: '600' },
  hostTitle: { fontSize: 15, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontSize: 14, flex: 1 },
  footerBtns: { gap: 10 },
});

