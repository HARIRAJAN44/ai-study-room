import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  ErrorBanner,
  Input,
  ScreenContainer,
  StatusBadge,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'AnswerSubmission'>;

export const AnswerSubmissionScreen: React.FC<Props> = ({ navigation, route }) => {
  const theme = useTheme();
  const room = useAppStore((s) => s.activeRoom);
  const user = useAppStore((s) => s.user);
  const submitAnswer = useAppStore((s) => s.submitAnswer);
  const sendTypingStatus = useAppStore((s) => s.sendTypingStatus);
  const isLoading = useAppStore((s) => s.isLoading);
  const errorMessage = useAppStore((s) => s.errorMessage);
  const clearError = useAppStore((s) => s.clearError);

  const question = room?.questions.find((q) => q.questionId === route.params.questionId);
  const [answerText, setAnswerText] = useState('');
  const [localError, setLocalError] = useState('');
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!question) return;
    const update = () => {
      setRemainingSec(Math.max(0, Math.ceil((question.deadlineAt - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [question]);

  if (!room || !user || !question) {
    return (
      <ScreenContainer>
        <ErrorBanner message="Question not found." />
      </ScreenContainer>
    );
  }

  const alreadySubmitted = room.answers.some(
    (a) => a.questionId === question.questionId && a.participantId === user.participantId
  );

  const handleTextChange = (text: string) => {
    setAnswerText(text);
    setLocalError('');
    sendTypingStatus(text.trim().length > 0 ? 'typing' : 'not_started');
  };

  const handleSubmit = async () => {
    if (answerText.trim().length < 3) {
      setLocalError('Please write a meaningful answer before submitting.');
      return;
    }
    const ok = await submitAnswer(question.questionId, answerText.trim());
    if (ok) {
      navigation.goBack();
    }
  };

  const wordCount = answerText.trim() ? answerText.trim().split(/\s+/).length : 0;

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <StatusBadge label={`Question #${question.questionNumber}`} tone="primary" />
        <Text style={[styles.timer, { color: remainingSec <= 20 ? theme.colors.danger : theme.colors.primary }]}>
          {Math.floor(remainingSec / 60)}:{String(remainingSec % 60).padStart(2, '0')} left
        </Text>
      </View>

      <Card style={styles.card}>
        <Text style={[styles.qText, { color: theme.colors.text }]}>{question.questionText}</Text>
      </Card>

      {errorMessage ? <ErrorBanner message={errorMessage} onDismiss={clearError} /> : null}
      {localError ? <ErrorBanner message={localError} onDismiss={() => setLocalError('')} /> : null}

      <Card style={styles.card}>
        <Input
          label="Your Answer (Private until evaluation)"
          multiline
          numberOfLines={10}
          placeholder="Explain your reasoning clearly, include trade-offs and a practical example..."
          value={answerText}
          onChangeText={handleTextChange}
          editable={!alreadySubmitted}
          style={styles.editor}
        />
        <Text style={[styles.count, { color: theme.colors.textMuted }]}>
          {wordCount} words • {answerText.length} characters
        </Text>
      </Card>

      <Button
        title={alreadySubmitted ? 'Already Submitted' : 'Submit Answer'}
        onPress={handleSubmit}
        disabled={alreadySubmitted}
        loading={isLoading}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timer: { fontSize: 16, fontWeight: '800', fontFamily: 'monospace' },
  card: { gap: 10 },
  qText: { fontSize: 16, fontWeight: '700', lineHeight: 23 },
  editor: { minHeight: 200, textAlignVertical: 'top' },
  count: { fontSize: 12, textAlign: 'right' },
});

