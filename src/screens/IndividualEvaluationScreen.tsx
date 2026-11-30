import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import {
  AI_PROVIDER_LABELS,
  copyToClipboard,
  readFromClipboard,
  sendPromptToAiProvider,
} from '../services/aiBridge';
import { buildEvaluationPrompt, parseAiEvaluationJson } from '../services/aiPrompts';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';
import type { ParsedEvaluationPayload } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'IndividualEvaluation'>;

export const IndividualEvaluationScreen: React.FC<Props> = ({ navigation, route }) => {
  const theme = useTheme();
  const room = useAppStore((s) => s.activeRoom);
  const user = useAppStore((s) => s.user);
  const aiEngineMode = useAppStore((s) => s.aiEngineMode);
  const incomingSharedText = useAppStore((s) => s.incomingSharedText);
  const setIncomingSharedText = useAppStore((s) => s.setIncomingSharedText);
  const publishEvaluation = useAppStore((s) => s.publishEvaluation);
  const autoEvaluateAndPublish = useAppStore((s) => s.autoEvaluateAndPublish);
  const directApiKey = useAppStore((s) => s.directApiKey);
  const evaluateOfficial = useAppStore((s) => s.evaluateOfficial);
  const isLoading = useAppStore((s) => s.isLoading);
  const errorMessage = useAppStore((s) => s.errorMessage);
  const clearError = useAppStore((s) => s.clearError);

  const [rawEvalJson, setRawEvalJson] = useState('');
  const [parseError, setParseError] = useState<{ error: string; hint: string } | null>(null);
  const [previewEval, setPreviewEval] = useState<ParsedEvaluationPayload | null>(null);

  useEffect(() => {
    if (incomingSharedText && room) {
      setRawEvalJson(incomingSharedText);
      const qId =
        route.params?.questionId ??
        room.questions.find((q) => q.questionNumber === room.currentQuestionNumber)?.questionId;
      const q = room.questions.find((x) => x.questionId === qId);
      if (q) {
        const expectedIds = room.answers
          .filter((a) => a.questionId === q.questionId)
          .map((a) => a.participantId);
        const parsed = parseAiEvaluationJson(incomingSharedText, expectedIds, q.questionNumber);
        if (parsed.ok) {
          setParseError(null);
          setPreviewEval(parsed.data);
        } else {
          setParseError({ error: parsed.error, hint: parsed.hint });
          setPreviewEval(null);
        }
      }
      setIncomingSharedText(null);
    }
  }, [incomingSharedText, room, route.params?.questionId, setIncomingSharedText]);

  if (!room || !user) {
    return (
      <ScreenContainer>
        <ErrorBanner message="No active room." />
      </ScreenContainer>
    );
  }

  const questionId =
    route.params?.questionId ??
    room.questions.find((q) => q.questionNumber === room.currentQuestionNumber)?.questionId;
  const question = room.questions.find((q) => q.questionId === questionId);

  if (!question) {
    return (
      <ScreenContainer>
        <EmptyState title="No Question Selected" description="Wait for a question to be published." />
      </ScreenContainer>
    );
  }

  const isOperator = room.activeOperatorId === user.participantId;
  const answersForQ = room.answers.filter((a) => a.questionId === question.questionId);
  const publishedEval = room.evaluations.find((e) => e.questionId === question.questionId);
  const myResult = publishedEval?.results.find((r) => r.participantId === user.participantId);
  const provider = user.preferredAiProvider;

  const handleSendEvalPrompt = async () => {
    const prompt = buildEvaluationPrompt(room, question, answersForQ);
    const res = await sendPromptToAiProvider(provider, prompt);
    if (res.method === 'clipboard_only') {
      Alert.alert('Evaluation Prompt Copied', `Paste it into ${AI_PROVIDER_LABELS[provider]}.`);
    }
  };

  const handleValidateEval = () => {
    const expectedIds = answersForQ.map((a) => a.participantId);
    const parsed = parseAiEvaluationJson(rawEvalJson, expectedIds, question.questionNumber);
    if (!parsed.ok) {
      setParseError({ error: parsed.error, hint: parsed.hint });
      setPreviewEval(null);
      return;
    }
    setParseError(null);
    setPreviewEval(parsed.data);
  };

  const handlePublishEval = async () => {
    if (!previewEval) return;
    const ok = await publishEvaluation(question.questionId, previewEval);
    if (ok) {
      setPreviewEval(null);
      setRawEvalJson('');
    }
  };

  return (
    <ScreenContainer>
      <SectionHeader
        title={`Question #${question.questionNumber} Evaluation`}
        subtitle={question.topic}
      />

      {errorMessage ? <ErrorBanner message={errorMessage} onDismiss={clearError} /> : null}

      {publishedEval ? (
        <>
          {myResult ? (
            <Card elevated style={styles.card}>
              <View style={styles.scoreHeader}>
                <Text style={[styles.scoreTitle, { color: theme.colors.text }]}>Your Score</Text>
                <Text style={[styles.scoreNum, { color: theme.colors.primary }]}>
                  {myResult.score} / {myResult.maxScore}
                </Text>
              </View>
              <Text style={[styles.feedback, { color: theme.colors.textSecondary }]}>
                {myResult.feedback}
              </Text>

              {myResult.correctPoints.length > 0 ? (
                <View style={styles.listBlock}>
                  <Text style={[styles.listTitle, { color: theme.colors.success }]}>
                    Correct Points
                  </Text>
                  {myResult.correctPoints.map((pt, i) => (
                    <Text key={i} style={[styles.listItem, { color: theme.colors.textSecondary }]}>
                      • {pt}
                    </Text>
                  ))}
                </View>
              ) : null}

              {myResult.mistakes.length > 0 ? (
                <View style={styles.listBlock}>
                  <Text style={[styles.listTitle, { color: theme.colors.danger }]}>Mistakes</Text>
                  {myResult.mistakes.map((m, i) => (
                    <Text key={i} style={[styles.listItem, { color: theme.colors.textSecondary }]}>
                      • {m}
                    </Text>
                  ))}
                </View>
              ) : null}

              {myResult.improvements.length > 0 ? (
                <View style={styles.listBlock}>
                  <Text style={[styles.listTitle, { color: theme.colors.warning }]}>
                    Improvements
                  </Text>
                  {myResult.improvements.map((imp, i) => (
                    <Text key={i} style={[styles.listItem, { color: theme.colors.textSecondary }]}>
                      • {imp}
                    </Text>
                  ))}
                </View>
              ) : null}

              {myResult.modelAnswer ? (
                <View style={[styles.modelBox, { backgroundColor: theme.colors.surfaceElevated }]}>
                  <Text style={[styles.listTitle, { color: theme.colors.primary }]}>
                    Model Answer
                  </Text>
                  <Text style={[styles.listItem, { color: theme.colors.textSecondary }]}>
                    {myResult.modelAnswer}
                  </Text>
                </View>
              ) : null}
            </Card>
          ) : (
            <EmptyState
              title="No Submission Recorded"
              description="You did not submit an answer for this question."
            />
          )}

          {publishedEval.nextQuestionSuggestion ? (
            <Card style={styles.card}>
              <StatusBadge label="NEXT SUGGESTED TOPIC" tone="info" />
              <Text style={[styles.nextTopic, { color: theme.colors.text }]}>
                {publishedEval.nextQuestionSuggestion}
              </Text>
            </Card>
          ) : null}

          <View style={styles.rowBtns}>
            <Button
              title="Group Leaderboard"
              onPress={() => navigation.navigate('GroupLeaderboard')}
              style={styles.flexBtn}
            />
            {isOperator ? (
              <Button
                title="Next Question"
                variant="secondary"
                onPress={() => navigation.navigate('AiConfiguration')}
                style={styles.flexBtn}
              />
            ) : null}
          </View>
        </>
      ) : isOperator ? (
        <>
          {directApiKey ? (
            <Card elevated style={styles.card}>
              <StatusBadge label="AUTO AI EVALUATION" tone="success" />
              <Text style={[styles.listItem, { color: theme.colors.textSecondary }]}>
                Grade all {answersForQ.length} submitted answers automatically and publish scores to the leaderboard.
              </Text>
              <Button
                title="Auto-Evaluate & Publish Scores"
                onPress={() => autoEvaluateAndPublish(question.questionId)}
                disabled={answersForQ.length === 0}
                loading={isLoading}
              />
            </Card>
          ) : null}

          {aiEngineMode === 'official_api' ? (
            <Card elevated style={styles.card}>
              <StatusBadge label="MODE 2 • AUTOMATIC SCORING" tone="success" />
              <Text style={[styles.listItem, { color: theme.colors.textSecondary }]}>
                Automatically evaluate all {answersForQ.length} submitted answers and publish the leaderboard.
              </Text>
              <View style={styles.rowBtns}>
                <Button
                  title="Auto-Evaluate (OpenAI)"
                  onPress={() => evaluateOfficial('openai', question.questionId)}
                  disabled={answersForQ.length === 0}
                  loading={isLoading}
                  style={styles.flexBtn}
                />
                <Button
                  title="Auto-Evaluate (Gemini)"
                  variant="secondary"
                  onPress={() => evaluateOfficial('gemini', question.questionId)}
                  disabled={answersForQ.length === 0}
                  loading={isLoading}
                  style={styles.flexBtn}
                />
              </View>
            </Card>
          ) : null}

          <Card style={styles.card}>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
              Collected Answers: {answersForQ.length} / {room.participants.length}
            </Text>
            <View style={styles.rowBtns}>
              <Button
                title={`Evaluate in ${AI_PROVIDER_LABELS[provider]}`}
                onPress={handleSendEvalPrompt}
                disabled={answersForQ.length === 0}
                style={styles.flexBtn}
              />
              <Button
                title="Copy Prompt"
                variant="secondary"
                onPress={() => {
                  copyToClipboard(buildEvaluationPrompt(room, question, answersForQ));
                  Alert.alert('Copied', 'Centralized evaluation prompt copied.');
                }}
              />
            </View>
          </Card>

          <Card style={styles.card}>
            <View style={styles.pasteHeader}>
              <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
                Import Evaluation JSON
              </Text>
              <Pressable
                onPress={async () => {
                  const t = await readFromClipboard();
                  if (t) {
                    setRawEvalJson(t);
                    setParseError(null);
                  }
                }}
              >
                <Text style={[styles.link, { color: theme.colors.primary }]}>Paste Clipboard</Text>
              </Pressable>
            </View>
            <Input
              multiline
              numberOfLines={6}
              placeholder="Paste evaluation JSON returned by ChatGPT or Gemini..."
              value={rawEvalJson}
              onChangeText={(t) => {
                setRawEvalJson(t);
                setParseError(null);
              }}
              style={styles.jsonInput}
            />

            {parseError ? (
              <View style={[styles.correctionBox, { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger }]}>
                <Text style={[styles.listTitle, { color: theme.colors.danger }]}>
                  Evaluation JSON Error
                </Text>
                <Text style={[styles.listItem, { color: theme.colors.danger }]}>
                  {parseError.error}
                </Text>
                <Text style={[styles.listItem, { color: theme.colors.textSecondary }]}>
                  Fix: {parseError.hint}
                </Text>
              </View>
            ) : null}

            <Button title="Validate Evaluation JSON" variant="secondary" onPress={handleValidateEval} />
          </Card>

          {previewEval ? (
            <Card elevated style={styles.card}>
              <StatusBadge label="READY TO PUBLISH" tone="success" />
              {previewEval.results.map((r) => (
                <Text key={r.participant_id} style={[styles.previewRow, { color: theme.colors.text }]}>
                  • {r.participant_id}: {r.score}/{r.max_score}
                </Text>
              ))}
              <Button
                title="Approve & Publish Scores"
                onPress={handlePublishEval}
                loading={isLoading}
              />
            </Card>
          ) : null}
        </>
      ) : (
        <EmptyState
          title="Evaluation In Progress"
          description="The AI Operator is evaluating all submitted answers using the shared 10-mark rubric. Your score will appear here automatically."
        />
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 12 },
  scoreHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreTitle: { fontSize: 18, fontWeight: '700' },
  scoreNum: { fontSize: 28, fontWeight: '800' },
  feedback: { fontSize: 14, lineHeight: 20 },
  listBlock: { gap: 4 },
  listTitle: { fontSize: 13, fontWeight: '700' },
  listItem: { fontSize: 13, lineHeight: 19 },
  modelBox: { padding: 12, borderRadius: 10, gap: 4 },
  nextTopic: { fontSize: 15, fontWeight: '700' },
  rowBtns: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
  label: { fontSize: 13, fontWeight: '700' },
  pasteHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 13, fontWeight: '700' },
  jsonInput: { minHeight: 120, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 12 },
  correctionBox: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 4 },
  previewRow: { fontSize: 14, fontWeight: '600' },
});

