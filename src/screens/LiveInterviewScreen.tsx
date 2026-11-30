import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'LiveInterview'>;

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const LiveInterviewScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const user = useAppStore((s) => s.user);
  const room = useAppStore((s) => s.activeRoom);
  const wsConnected = useAppStore((s) => s.wsConnected);
  const connectionMode = useAppStore((s) => s.connectionMode);
  const directApiKey = useAppStore((s) => s.directApiKey);
  const autoEvaluateOnSubmit = useAppStore((s) => s.autoEvaluateOnSubmit);
  const autoEvaluateAndPublish = useAppStore((s) => s.autoEvaluateAndPublish);
  const isLoading = useAppStore((s) => s.isLoading);
  const respondOperatorTransfer = useAppStore((s) => s.respondOperatorTransfer);
  const archiveCurrentSession = useAppStore((s) => s.archiveCurrentSession);

  const currentQuestion = room?.questions.find(
    (q) => q.questionNumber === room.currentQuestionNumber
  );

  const [remainingSec, setRemainingSec] = useState(0);
  const autoEvalTriggeredRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentQuestion) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      setRemainingSec(Math.max(0, Math.ceil((currentQuestion.deadlineAt - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [currentQuestion]);

  useEffect(() => {
    if (
      !room ||
      !user ||
      !currentQuestion ||
      room.status !== 'evaluating' ||
      room.activeOperatorId !== user.participantId ||
      !directApiKey ||
      !autoEvaluateOnSubmit
    ) {
      return;
    }
    const alreadyEvaluated = room.evaluations.some(
      (e) => e.questionId === currentQuestion.questionId
    );
    if (alreadyEvaluated || autoEvalTriggeredRef.current.has(currentQuestion.questionId)) {
      return;
    }
    autoEvalTriggeredRef.current.add(currentQuestion.questionId);
    autoEvaluateAndPublish(currentQuestion.questionId);
  }, [
    autoEvaluateAndPublish,
    autoEvaluateOnSubmit,
    currentQuestion,
    directApiKey,
    room,
    user,
  ]);

  if (!room || !user) {
    return (
      <ScreenContainer>
        <ErrorBanner message="No active interview session." />
        <Button title="Return Home" onPress={() => navigation.replace('HomeDashboard')} />
      </ScreenContainer>
    );
  }

  const isOperator = room.activeOperatorId === user.participantId;
  const myAnswer = currentQuestion
    ? room.answers.find(
        (a) => a.questionId === currentQuestion.questionId && a.participantId === user.participantId
      )
    : undefined;
  const currentEvaluation = currentQuestion
    ? room.evaluations.find((e) => e.questionId === currentQuestion.questionId)
    : undefined;

  const pendingTransferForMe =
    room.pendingOperatorTransfer?.status === 'pending' &&
    room.pendingOperatorTransfer.toParticipantId === user.participantId;

  const answerStatusTone = (status: string) => {
    if (status === 'submitted') return 'success';
    if (status === 'typing') return 'info';
    return 'neutral';
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <StatusBadge
          label={connectionMode === 'cloud' ? (wsConnected ? 'LIVE SYNC' : 'RECONNECTING') : 'LOCAL DEV'}
          tone={wsConnected ? 'success' : 'warning'}
        />
        <StatusBadge
          label={`Question ${room.currentQuestionNumber || 0}`}
          tone="primary"
        />
      </View>

      {pendingTransferForMe ? (
        <Card elevated style={styles.transferBanner}>
          <Text style={[styles.transferTitle, { color: theme.colors.text }]}>
            AI Operator Transfer Request
          </Text>
          <Text style={[styles.transferBody, { color: theme.colors.textSecondary }]}>
            The current AI operator wants to hand over central AI control to you. All previous questions, answers, and scores will be preserved.
          </Text>
          <View style={styles.rowBtns}>
            <Button
              title="Accept Control"
              onPress={async () => {
                await respondOperatorTransfer(true);
                navigation.navigate('AiConfiguration', { mode: 'handover' });
              }}
              style={styles.flexBtn}
            />
            <Button
              title="Decline"
              variant="secondary"
              onPress={() => respondOperatorTransfer(false)}
              style={styles.flexBtn}
            />
          </View>
        </Card>
      ) : null}

      {room.status === 'evaluating' && isOperator && directApiKey && isLoading ? (
        <Card elevated style={styles.transferBanner}>
          <StatusBadge label="AI AUTO-EVALUATING" tone="info" />
          <Text style={[styles.transferBody, { color: theme.colors.textSecondary }]}>
            All answers received. Automatically grading everyone and publishing scores...
          </Text>
        </Card>
      ) : null}

      {!currentQuestion ? (
        <EmptyState
          title="Waiting for Central Question"
          description={
            isOperator
              ? 'You are the active AI Operator. Generate Question #1 using ChatGPT or Gemini and broadcast it to everyone.'
              : 'The active AI Operator is preparing the next central question for the room.'
          }
          actionTitle={isOperator ? 'Generate & Broadcast Question' : undefined}
          onAction={isOperator ? () => navigation.navigate('AiConfiguration') : undefined}
        />
      ) : (
        <Card elevated style={styles.questionCard}>
          <View style={styles.qHeader}>
            <StatusBadge label={currentQuestion.topic} tone="info" />
            <Text
              style={[
                styles.timer,
                {
                  color:
                    remainingSec <= 20 && room.status === 'collecting_answers'
                      ? theme.colors.danger
                      : theme.colors.primary,
                },
              ]}
            >
              {formatSeconds(remainingSec)}
            </Text>
          </View>
          <Text style={[styles.questionText, { color: theme.colors.text }]}>
            {currentQuestion.questionText}
          </Text>
          <Text style={[styles.questionMeta, { color: theme.colors.textMuted }]}>
            Difficulty: {currentQuestion.difficulty} • Max Marks: {currentQuestion.maxMarks}
          </Text>

          {!myAnswer ? (
            <Button
              title="Write & Submit Answer"
              onPress={() =>
                navigation.navigate('AnswerSubmission', {
                  questionId: currentQuestion.questionId,
                })
              }
            />
          ) : (
            <StatusBadge label="Your answer is submitted" tone="success" />
          )}
        </Card>
      )}

      <SectionHeader
        title="Participant Status"
        subtitle="Simultaneous submission progress"
      />
      <Card style={styles.card}>
        {room.participants.map((p) => (
          <View key={p.participantId} style={[styles.pRow, { borderBottomColor: theme.colors.border }]}>
            <Text style={[styles.pName, { color: theme.colors.text }]}>
              {p.avatar} {p.displayName} {p.isOperator ? '• AI Operator' : ''}
            </Text>
            <StatusBadge
              label={
                p.answerStatus === 'submitted'
                  ? 'Submitted'
                  : p.answerStatus === 'typing'
                    ? 'Typing'
                    : 'Not started'
              }
              tone={answerStatusTone(p.answerStatus)}
            />
          </View>
        ))}
      </Card>

      <View style={styles.actions}>
        {currentQuestion && (isOperator || currentEvaluation) ? (
          <Button
            title={
              currentEvaluation
                ? 'View Evaluation & Feedback'
                : 'Evaluate All Submitted Answers'
            }
            onPress={() =>
              navigation.navigate('IndividualEvaluation', {
                questionId: currentQuestion.questionId,
              })
            }
          />
        ) : null}

        {isOperator ? (
          <Button
            title="AI Operator Console (Next / Handover)"
            variant="secondary"
            onPress={() => navigation.navigate('AiConfiguration')}
          />
        ) : null}

        <View style={styles.rowBtns}>
          <Button
            title="Leaderboard"
            variant="outline"
            onPress={() => navigation.navigate('GroupLeaderboard')}
            style={styles.flexBtn}
          />
          <Button
            title="Session Report"
            variant="secondary"
            onPress={() => {
              archiveCurrentSession();
              navigation.navigate('SessionReport');
            }}
            style={styles.flexBtn}
          />
        </View>
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  transferBanner: { gap: 10 },
  transferTitle: { fontSize: 16, fontWeight: '700' },
  transferBody: { fontSize: 13, lineHeight: 19 },
  questionCard: { gap: 12 },
  qHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timer: { fontSize: 22, fontWeight: '800', fontFamily: 'monospace' },
  questionText: { fontSize: 18, fontWeight: '700', lineHeight: 26 },
  questionMeta: { fontSize: 12 },
  card: { gap: 8 },
  pRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pName: { fontSize: 14, fontWeight: '600' },
  actions: { gap: 10 },
  rowBtns: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
});

