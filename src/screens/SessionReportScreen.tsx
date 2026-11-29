import React from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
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
import { copyToClipboard } from '../services/aiBridge';
import { exportSessionAsJson, exportSessionAsText } from '../services/aiPrompts';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'SessionReport'>;

export const SessionReportScreen: React.FC<Props> = ({ route }) => {
  const theme = useTheme();
  const activeRoom = useAppStore((s) => s.activeRoom);
  const snapshot = route.params?.record?.snapshot ?? activeRoom;

  if (!snapshot) {
    return (
      <ScreenContainer>
        <EmptyState title="No Session Report" description="Join or complete a room first." />
      </ScreenContainer>
    );
  }

  const handleExportTxt = async () => {
    const txt = exportSessionAsText(snapshot);
    await Share.share({ message: txt, title: `${snapshot.name} Report` });
  };

  const handleExportJson = () => {
    const json = exportSessionAsJson(snapshot);
    copyToClipboard(json);
    Alert.alert('Copied JSON', 'Full structured session state copied to clipboard.');
  };

  return (
    <ScreenContainer>
      <SectionHeader
        title="Session Report"
        subtitle={`${snapshot.name} • ${snapshot.topic}`}
      />

      <Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Final Standings</Text>
        {snapshot.leaderboard.length === 0 ? (
          <Text style={[styles.muted, { color: theme.colors.textMuted }]}>
            No evaluated questions yet.
          </Text>
        ) : (
          snapshot.leaderboard.map((l) => (
            <View key={l.participantId} style={styles.row}>
              <Text style={[styles.rowText, { color: theme.colors.text }]}>
                #{l.rank} {l.avatar} {l.displayName}
              </Text>
              <Text style={[styles.rowScore, { color: theme.colors.primary }]}>
                {l.totalMarks}/{l.maxPossibleMarks}
              </Text>
            </View>
          ))
        )}
      </Card>

      {snapshot.questions.map((q) => {
        const ev = snapshot.evaluations.find((e) => e.questionId === q.questionId);
        return (
          <Card key={q.questionId} style={styles.card}>
            <StatusBadge label={`Q${q.questionNumber} • ${q.topic}`} tone="info" />
            <Text style={[styles.qText, { color: theme.colors.text }]}>{q.questionText}</Text>
            {ev ? (
              ev.results.map((r) => (
                <Text key={r.participantId} style={[styles.muted, { color: theme.colors.textSecondary }]}>
                  {r.participantId}: {r.score}/{r.maxScore} — {r.feedback}
                </Text>
              ))
            ) : (
              <Text style={[styles.muted, { color: theme.colors.textMuted }]}>Pending evaluation</Text>
            )}
          </Card>
        );
      })}

      <View style={styles.exportBtns}>
        <Button title="Share Report (TXT)" onPress={handleExportTxt} style={styles.flexBtn} />
        <Button
          title="Copy JSON"
          variant="secondary"
          onPress={handleExportJson}
          style={styles.flexBtn}
        />
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowText: { fontSize: 15, fontWeight: '600' },
  rowScore: { fontSize: 15, fontWeight: '800' },
  qText: { fontSize: 15, fontWeight: '700' },
  muted: { fontSize: 13, lineHeight: 19 },
  exportBtns: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
});

