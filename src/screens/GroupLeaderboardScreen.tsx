import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Card,
  EmptyState,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'GroupLeaderboard'>;

export const GroupLeaderboardScreen: React.FC<Props> = () => {
  const theme = useTheme();
  const room = useAppStore((s) => s.activeRoom);
  const user = useAppStore((s) => s.user);

  if (!room || room.leaderboard.length === 0) {
    return (
      <ScreenContainer>
        <SectionHeader title="Group Leaderboard" />
        <EmptyState
          title="No Scores Published Yet"
          description="Scores appear here after the AI Operator evaluates answers and approves the results."
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <SectionHeader
        title="Group Leaderboard"
        subtitle={`${room.name} • ${room.evaluations.length} questions evaluated`}
      />

      {room.leaderboard.map((entry) => {
        const isMe = entry.participantId === user?.participantId;
        const pct =
          entry.maxPossibleMarks > 0
            ? Math.round((entry.totalMarks / entry.maxPossibleMarks) * 100)
            : 0;

        return (
          <Card
            key={entry.participantId}
            elevated={isMe}
            style={isMe ? { ...styles.card, borderColor: theme.colors.primary } : styles.card}
          >
            <View style={styles.topRow}>
              <View style={styles.left}>
                <Text style={[styles.rank, { color: theme.colors.primary }]}>#{entry.rank}</Text>
                <Text style={styles.avatar}>{entry.avatar}</Text>
                <View>
                  <Text style={[styles.name, { color: theme.colors.text }]}>
                    {entry.displayName} {isMe ? '(You)' : ''}
                  </Text>
                  <Text style={[styles.meta, { color: theme.colors.textMuted }]}>
                    Avg {entry.averageScore} • {entry.correctAnswers}/{entry.questionsAttempted} strong
                  </Text>
                </View>
              </View>
              <Text style={[styles.score, { color: theme.colors.text }]}>
                {entry.totalMarks}/{entry.maxPossibleMarks}
              </Text>
            </View>

            <View style={[styles.barBg, { backgroundColor: theme.colors.surfaceElevated }]}>
              <View
                style={[
                  styles.barFill,
                  { backgroundColor: theme.colors.primary, width: `${pct}%` },
                ]}
              />
            </View>
          </Card>
        );
      })}

      {room.weakTopics.length > 0 ? (
        <Card style={styles.card}>
          <Text style={[styles.weakTitle, { color: theme.colors.text }]}>Group Focus Areas</Text>
          <View style={styles.weakRow}>
            {room.weakTopics.map((t) => (
              <StatusBadge key={t} label={t} tone="warning" />
            ))}
          </View>
        </Card>
      ) : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  left: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  rank: { fontSize: 18, fontWeight: '800', width: 32 },
  avatar: { fontSize: 22 },
  name: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 12 },
  score: { fontSize: 16, fontWeight: '800' },
  barBg: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  weakTitle: { fontSize: 14, fontWeight: '700' },
  weakRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

