import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  EmptyState,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'HomeDashboard'>;

export const HomeDashboardScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const user = useAppStore((s) => s.user);
  const connectionMode = useAppStore((s) => s.connectionMode);
  const activeRoom = useAppStore((s) => s.activeRoom);
  const recentRooms = useAppStore((s) => s.recentRooms);
  const interviewHistory = useAppStore((s) => s.interviewHistory);

  const totalSessions = interviewHistory.length;
  const totalQuestions = interviewHistory.reduce((acc, s) => acc + s.questionsCount, 0);
  const avgPercent =
    totalSessions > 0
      ? Math.round(
          (interviewHistory.reduce(
            (acc, s) => acc + (s.myMaxScore > 0 ? s.myTotalScore / s.myMaxScore : 0),
            0
          ) /
            totalSessions) *
            100
        )
      : 0;

  const handleResumeActive = () => {
    if (!activeRoom) return;
    if (activeRoom.status === 'lobby') {
      navigation.navigate('RoomLobby');
    } else {
      navigation.navigate('LiveInterview');
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={[styles.greeting, { color: theme.colors.textMuted }]}>Welcome back,</Text>
          <Text style={[styles.name, { color: theme.colors.text }]}>
            {user?.avatar} {user?.displayName ?? 'Learner'}
          </Text>
        </View>
        <StatusBadge
          label={connectionMode === 'cloud' ? 'LIVE CLOUD' : 'LOCAL DEV'}
          tone={connectionMode === 'cloud' ? 'success' : 'warning'}
        />
      </View>

      {activeRoom ? (
        <Card elevated style={styles.activeCard}>
          <View style={styles.activeTop}>
            <StatusBadge label="ACTIVE SESSION" tone="primary" />
            <Text style={[styles.roomCode, { color: theme.colors.textMuted }]}>
              #{activeRoom.roomId}
            </Text>
          </View>
          <Text style={[styles.activeTitle, { color: theme.colors.text }]}>{activeRoom.name}</Text>
          <Text style={[styles.activeMeta, { color: theme.colors.textSecondary }]}>
            {activeRoom.topic} • Q{activeRoom.currentQuestionNumber} •{' '}
            {activeRoom.participants.length} participants
          </Text>
          <Button title="Resume Active Session" onPress={handleResumeActive} />
        </Card>
      ) : null}

      <View style={styles.primaryActions}>
        <Button
          title="Create Room"
          onPress={() => navigation.navigate('CreateRoom')}
          style={styles.actionBtn}
        />
        <Button
          title="Join Room"
          variant="secondary"
          onPress={() => navigation.navigate('JoinRoom')}
          style={styles.actionBtn}
        />
      </View>

      <Card style={styles.statsCard}>
        <SectionHeader
          title="Personal Performance"
          right={
            <Pressable onPress={() => navigation.navigate('PersonalPerformance')}>
              <Text style={[styles.linkText, { color: theme.colors.primary }]}>Details</Text>
            </Pressable>
          }
        />
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: theme.colors.text }]}>{totalSessions}</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>Sessions</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: theme.colors.text }]}>{totalQuestions}</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>Questions</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: theme.colors.primary }]}>{avgPercent}%</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>Avg Score</Text>
          </View>
        </View>
      </Card>

      <SectionHeader
        title="Recent Rooms"
        right={
          <Pressable onPress={() => navigation.navigate('InterviewHistory')}>
            <Text style={[styles.linkText, { color: theme.colors.primary }]}>History</Text>
          </Pressable>
        }
      />

      {recentRooms.length === 0 ? (
        <EmptyState
          title="No recent rooms yet"
          description="Create a study room and share the Room ID & passkey with friends to start a synchronized AI interview."
          actionTitle="Create Your First Room"
          onAction={() => navigation.navigate('CreateRoom')}
        />
      ) : (
        recentRooms.slice(0, 4).map((r) => (
          <Pressable
            key={r.roomId}
            onPress={() =>
              navigation.navigate('JoinRoom', {
                initialRoomId: r.roomId,
                initialPasskey: r.passkey,
              })
            }
          >
            <Card style={styles.recentCard}>
              <View style={styles.recentTop}>
                <Text style={[styles.recentName, { color: theme.colors.text }]}>{r.name}</Text>
                <StatusBadge label={r.difficulty.toUpperCase()} tone="info" />
              </View>
              <Text style={[styles.recentMeta, { color: theme.colors.textMuted }]}>
                {r.topic} • Room {r.roomId}
              </Text>
            </Card>
          </Pressable>
        ))
      )}

      <View style={styles.quickNav}>
        <Button
          title="Interview History"
          variant="outline"
          onPress={() => navigation.navigate('InterviewHistory')}
          style={styles.actionBtn}
        />
        <Button
          title="Settings"
          variant="secondary"
          onPress={() => navigation.navigate('Settings')}
          style={styles.actionBtn}
        />
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: { flex: 1 },
  greeting: { fontSize: 13, fontWeight: '500' },
  name: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  activeCard: { gap: 10 },
  activeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roomCode: { fontSize: 13, fontWeight: '700', fontFamily: 'monospace' },
  activeTitle: { fontSize: 18, fontWeight: '700' },
  activeMeta: { fontSize: 13 },
  primaryActions: { flexDirection: 'row', gap: 12 },
  actionBtn: { flex: 1 },
  statsCard: { gap: 14 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statBox: { flex: 1, alignItems: 'center', gap: 4 },
  statVal: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 12 },
  linkText: { fontSize: 14, fontWeight: '600' },
  recentCard: { gap: 6 },
  recentTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recentName: { fontSize: 16, fontWeight: '700' },
  recentMeta: { fontSize: 13 },
  quickNav: { flexDirection: 'row', gap: 12, marginTop: 4 },
});

