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

type Props = NativeStackScreenProps<RootStackParamList, 'PersonalPerformance'>;

export const PersonalPerformanceScreen: React.FC<Props> = () => {
  const theme = useTheme();
  const history = useAppStore((s) => s.interviewHistory);
  const user = useAppStore((s) => s.user);

  if (history.length === 0) {
    return (
      <ScreenContainer>
        <SectionHeader title="Personal Performance" />
        <EmptyState
          title="No Completed Sessions Yet"
          description="Complete a study room session and open its Session Report to track your longitudinal progress and weak topics."
        />
      </ScreenContainer>
    );
  }

  const totalMarks = history.reduce((a, h) => a + h.myTotalScore, 0);
  const totalMax = history.reduce((a, h) => a + h.myMaxScore, 0);
  const totalQuestions = history.reduce((a, h) => a + h.questionsCount, 0);
  const bestPct = Math.max(
    ...history.map((h) => (h.myMaxScore > 0 ? Math.round((h.myTotalScore / h.myMaxScore) * 100) : 0))
  );
  const avgPct = totalMax > 0 ? Math.round((totalMarks / totalMax) * 100) : 0;

  const firstPct =
    history.length >= 2 && history[history.length - 1].myMaxScore > 0
      ? (history[history.length - 1].myTotalScore / history[history.length - 1].myMaxScore) * 100
      : avgPct;
  const latestPct =
    history[0].myMaxScore > 0 ? (history[0].myTotalScore / history[0].myMaxScore) * 100 : avgPct;
  const improvement = Math.round(latestPct - firstPct);

  const weakCounts = new Map<string, number>();
  for (const h of history) {
    for (const t of h.weakTopics) {
      weakCounts.set(t, (weakCounts.get(t) ?? 0) + 1);
    }
  }
  const weakTopics = Array.from(weakCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => t);

  return (
    <ScreenContainer>
      <SectionHeader
        title="Personal Performance"
        subtitle={`${user?.displayName ?? 'Learner'} • ${history.length} sessions`}
      />

      <Card style={styles.card}>
        <View style={styles.grid}>
          <View style={styles.cell}>
            <Text style={[styles.val, { color: theme.colors.primary }]}>{avgPct}%</Text>
            <Text style={[styles.lbl, { color: theme.colors.textMuted }]}>Average Score</Text>
          </View>
          <View style={styles.cell}>
            <Text style={[styles.val, { color: theme.colors.text }]}>{bestPct}%</Text>
            <Text style={[styles.lbl, { color: theme.colors.textMuted }]}>Best Session</Text>
          </View>
          <View style={styles.cell}>
            <Text style={[styles.val, { color: theme.colors.text }]}>{totalQuestions}</Text>
            <Text style={[styles.lbl, { color: theme.colors.textMuted }]}>Questions</Text>
          </View>
          <View style={styles.cell}>
            <Text
              style={[
                styles.val,
                { color: improvement >= 0 ? theme.colors.success : theme.colors.danger },
              ]}
            >
              {improvement >= 0 ? `+${improvement}%` : `${improvement}%`}
            </Text>
            <Text style={[styles.lbl, { color: theme.colors.textMuted }]}>Improvement</Text>
          </View>
        </View>
      </Card>

      {weakTopics.length > 0 ? (
        <Card style={styles.card}>
          <Text style={[styles.subTitle, { color: theme.colors.text }]}>Topics to Strengthen</Text>
          <View style={styles.tags}>
            {weakTopics.map((t) => (
              <StatusBadge key={t} label={t} tone="warning" />
            ))}
          </View>
        </Card>
      ) : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '47%', alignItems: 'center', paddingVertical: 10, gap: 4 },
  val: { fontSize: 24, fontWeight: '800' },
  lbl: { fontSize: 12 },
  subTitle: { fontSize: 15, fontWeight: '700' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

