import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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

type Props = NativeStackScreenProps<RootStackParamList, 'InterviewHistory'>;

export const InterviewHistoryScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const history = useAppStore((s) => s.interviewHistory);

  return (
    <ScreenContainer>
      <SectionHeader
        title="Interview History"
        subtitle="Tap any session to view its full report and exports."
      />

      {history.length === 0 ? (
        <EmptyState
          title="No Archived Sessions"
          description="Your completed study room sessions will appear here."
        />
      ) : (
        history.map((item) => (
          <Pressable
            key={item.sessionId}
            onPress={() => navigation.navigate('SessionReport', { record: item })}
          >
            <Card style={styles.card}>
              <View style={styles.topRow}>
                <Text style={[styles.title, { color: theme.colors.text }]}>{item.roomName}</Text>
                <StatusBadge label={`Rank #${item.myRank}`} tone="primary" />
              </View>
              <Text style={[styles.meta, { color: theme.colors.textSecondary }]}>
                {item.topic} • {item.difficulty} • {item.questionsCount} questions
              </Text>
              <Text style={[styles.score, { color: theme.colors.textMuted }]}>
                Score: {item.myTotalScore}/{item.myMaxScore} •{' '}
                {new Date(item.completedAt).toLocaleDateString()}
              </Text>
            </Card>
          </Pressable>
        ))
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 6 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700', flex: 1 },
  meta: { fontSize: 13 },
  score: { fontSize: 12 },
});

