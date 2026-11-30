import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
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
import {
  buildOperatorHandoverPrompt,
  buildQuestionPrompt,
  parseAiQuestionJson,
} from '../services/aiPrompts';
import { DIRECT_AI_PROVIDER_INFO } from '../services/directAiClient';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';
import type { AiProvider, ParsedQuestionPayload } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AiConfiguration'>;

export const AiConfigurationScreen: React.FC<Props> = ({ navigation, route }) => {
  const theme = useTheme();
  const user = useAppStore((s) => s.user);
  const room = useAppStore((s) => s.activeRoom);
  const aiEngineMode = useAppStore((s) => s.aiEngineMode);
  const setAiEngineMode = useAppStore((s) => s.setAiEngineMode);
  const directApiProvider = useAppStore((s) => s.directApiProvider);
  const directApiKey = useAppStore((s) => s.directApiKey);
  const incomingSharedText = useAppStore((s) => s.incomingSharedText);
  const setIncomingSharedText = useAppStore((s) => s.setIncomingSharedText);
  const publishQuestion = useAppStore((s) => s.publishQuestion);
  const autoGenerateAndPublishQuestion = useAppStore((s) => s.autoGenerateAndPublishQuestion);
  const generateQuestionOfficial = useAppStore((s) => s.generateQuestionOfficial);
  const transferOperator = useAppStore((s) => s.transferOperator);
  const isLoading = useAppStore((s) => s.isLoading);
  const errorMessage = useAppStore((s) => s.errorMessage);
  const clearError = useAppStore((s) => s.clearError);

  const [provider, setProvider] = useState<AiProvider>(user?.preferredAiProvider ?? 'chatgpt');
  const [promptKind, setPromptKind] = useState<'initial' | 'next' | 'followup'>(
    room && room.questions.length > 0 ? 'next' : 'initial'
  );
  const [rawJson, setRawJson] = useState('');
  const [parseError, setParseError] = useState<{ error: string; hint: string } | null>(null);
  const [previewQuestion, setPreviewQuestion] = useState<ParsedQuestionPayload | null>(null);

  useEffect(() => {
    if (incomingSharedText && room) {
      setRawJson(incomingSharedText);
      const parsed = parseAiQuestionJson(incomingSharedText, room);
      if (parsed.ok) {
        setParseError(null);
        setPreviewQuestion(parsed.data);
      } else {
        setParseError({ error: parsed.error, hint: parsed.hint });
        setPreviewQuestion(null);
      }
      setIncomingSharedText(null);
    }
  }, [incomingSharedText, room, setIncomingSharedText]);

  if (!room || !user) {
    return (
      <ScreenContainer>
        <ErrorBanner message="No active room found." />
      </ScreenContainer>
    );
  }

  const isOperator = room.activeOperatorId === user.participantId;
  const generatedPrompt =
    route.params?.mode === 'handover'
      ? buildOperatorHandoverPrompt(room)
      : buildQuestionPrompt(room, promptKind);

  const handleSendToAi = async () => {
    const res = await sendPromptToAiProvider(provider, generatedPrompt);
    if (res.method === 'clipboard_only') {
      Alert.alert(
        'Prompt Copied',
        `Paste the prompt into ${AI_PROVIDER_LABELS[provider]}, then copy or share the JSON response back here.`
      );
    }
  };

  const handlePasteClipboard = async () => {
    const text = await readFromClipboard();
    if (text) {
      setRawJson(text);
      setParseError(null);
    }
  };

  const handleValidate = () => {
    const parsed = parseAiQuestionJson(rawJson, room);
    if (!parsed.ok) {
      setParseError({ error: parsed.error, hint: parsed.hint });
      setPreviewQuestion(null);
      return;
    }
    setParseError(null);
    setPreviewQuestion(parsed.data);
  };

  const handleBroadcast = async () => {
    if (!previewQuestion) return;
    const ok = await publishQuestion(previewQuestion);
    if (ok) {
      navigation.replace('LiveInterview');
    }
  };

  const otherParticipants = room.participants.filter(
    (p) => p.participantId !== user.participantId
  );

  return (
    <ScreenContainer>
      <SectionHeader
        title="Central AI Operator Console"
        subtitle={`Active Operator: ${room.participants.find((p) => p.participantId === room.activeOperatorId)?.displayName ?? room.activeOperatorId}`}
      />

      {errorMessage ? <ErrorBanner message={errorMessage} onDismiss={clearError} /> : null}

      {!isOperator ? (
        <ErrorBanner message="Only the active AI operator can generate and broadcast questions. Ask the host or operator to transfer AI control to you." />
      ) : null}

      <Card style={styles.card}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          AI Connection Engine
        </Text>
        <View style={styles.row}>
          <Pressable
            onPress={() => setAiEngineMode('direct_api')}
            style={[
              styles.chip,
              {
                backgroundColor:
                  aiEngineMode === 'direct_api'
                    ? theme.colors.primary
                    : theme.colors.surfaceElevated,
                borderColor:
                  aiEngineMode === 'direct_api' ? theme.colors.primary : theme.colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: aiEngineMode === 'direct_api' ? '#FFF' : theme.colors.text },
              ]}
            >
              Auto AI API
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setAiEngineMode('share_app')}
            style={[
              styles.chip,
              {
                backgroundColor:
                  aiEngineMode === 'share_app'
                    ? theme.colors.primary
                    : theme.colors.surfaceElevated,
                borderColor:
                  aiEngineMode === 'share_app' ? theme.colors.primary : theme.colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: aiEngineMode === 'share_app' ? '#FFF' : theme.colors.text },
              ]}
            >
              Share App
            </Text>
          </Pressable>
        </View>
      </Card>

      {aiEngineMode === 'direct_api' ? (
        <Card elevated style={styles.card}>
          <StatusBadge
            label={`AUTO AI • ${DIRECT_AI_PROVIDER_INFO[directApiProvider].label.toUpperCase()}`}
            tone="success"
          />
          {directApiKey ? (
            <>
              <Text style={[styles.previewMeta, { color: theme.colors.textSecondary }]}>
                One tap generates Question #{room.currentQuestionNumber + 1} and broadcasts it to everyone—no copy-paste needed.
              </Text>
              <Button
                title="Auto-Generate & Broadcast Question"
                onPress={async () => {
                  const ok = await autoGenerateAndPublishQuestion(promptKind);
                  if (ok) navigation.replace('LiveInterview');
                }}
                loading={isLoading}
                disabled={!isOperator}
              />
            </>
          ) : (
            <>
              <Text style={[styles.previewMeta, { color: theme.colors.textSecondary }]}>
                No API key configured yet. Add a free Gemini, Groq, or OpenRouter API key in Settings to automate everything.
              </Text>
              <Button
                title="Configure Free AI API Key in Settings"
                variant="outline"
                onPress={() => navigation.navigate('Settings')}
              />
            </>
          )}
        </Card>
      ) : null}

      {aiEngineMode === 'official_api' ? (
        <Card elevated style={styles.card}>
          <StatusBadge label="MODE 2 • FULLY AUTOMATIC" tone="success" />
          <Text style={[styles.previewMeta, { color: theme.colors.textSecondary }]}>
            Uses OpenAI Responses API or Gemini Developer API configured on the Cloudflare backend. No participant API keys required.
          </Text>
          <View style={styles.rowBtns}>
            <Button
              title="Auto-Generate (OpenAI)"
              onPress={async () => {
                const ok = await generateQuestionOfficial('openai', promptKind);
                if (ok) navigation.replace('LiveInterview');
              }}
              loading={isLoading}
              disabled={!isOperator}
              style={styles.flexBtn}
            />
            <Button
              title="Auto-Generate (Gemini)"
              variant="secondary"
              onPress={async () => {
                const ok = await generateQuestionOfficial('gemini', promptKind);
                if (ok) navigation.replace('LiveInterview');
              }}
              loading={isLoading}
              disabled={!isOperator}
              style={styles.flexBtn}
            />
          </View>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          1. Select Your AI App
        </Text>
        <View style={styles.row}>
          {(['chatgpt', 'gemini', 'other'] as AiProvider[]).map((p) => {
            const active = p === provider;
            return (
              <Pressable
                key={p}
                onPress={() => setProvider(p)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {AI_PROVIDER_LABELS[p]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>2. Prompt Type</Text>
        <View style={styles.row}>
          {(['initial', 'next', 'followup'] as const).map((k) => {
            const active = k === promptKind;
            return (
              <Pressable
                key={k}
                onPress={() => setPromptKind(k)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {k === 'initial' ? 'Initial' : k === 'next' ? 'Next' : 'Follow-up'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.rowBtns}>
          <Button
            title={`Open ${AI_PROVIDER_LABELS[provider]} & Send Prompt`}
            onPress={handleSendToAi}
            style={styles.flexBtn}
          />
          <Button
            title="Copy Prompt"
            variant="secondary"
            onPress={() => {
              copyToClipboard(generatedPrompt);
              Alert.alert('Copied', 'Central question prompt copied to clipboard.');
            }}
          />
        </View>
      </Card>

      <Card style={styles.card}>
        <View style={styles.pasteHeader}>
          <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
            3. Import AI Question JSON
          </Text>
          <Pressable onPress={handlePasteClipboard}>
            <Text style={[styles.link, { color: theme.colors.primary }]}>Paste Clipboard</Text>
          </Pressable>
        </View>

        <Input
          multiline
          numberOfLines={6}
          placeholder='Paste JSON from ChatGPT or Gemini here...'
          value={rawJson}
          onChangeText={(t) => {
            setRawJson(t);
            setParseError(null);
          }}
          style={styles.jsonInput}
        />

        {parseError ? (
          <View style={[styles.correctionBox, { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger }]}>
            <Text style={[styles.correctionTitle, { color: theme.colors.danger }]}>
              JSON Validation Issue
            </Text>
            <Text style={[styles.correctionBody, { color: theme.colors.danger }]}>
              {parseError.error}
            </Text>
            <Text style={[styles.correctionHint, { color: theme.colors.textSecondary }]}>
              Fix: {parseError.hint}
            </Text>
          </View>
        ) : null}

        <Button title="Validate JSON Response" variant="secondary" onPress={handleValidate} />
      </Card>

      {previewQuestion ? (
        <Card elevated style={styles.card}>
          <StatusBadge label={`VALIDATED QUESTION #${previewQuestion.question_number}`} tone="success" />
          <Text style={[styles.previewQ, { color: theme.colors.text }]}>
            {previewQuestion.question}
          </Text>
          <Text style={[styles.previewMeta, { color: theme.colors.textMuted }]}>
            Topic: {previewQuestion.topic} • {previewQuestion.difficulty} • {previewQuestion.max_marks} marks • {previewQuestion.time_limit_seconds}s
          </Text>
          <Button
            title="Broadcast Question to All Participants"
            onPress={handleBroadcast}
            loading={isLoading}
            disabled={!isOperator}
          />
        </Card>
      ) : null}

      {otherParticipants.length > 0 ? (
        <Card style={styles.card}>
          <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
            Transfer AI Operator Control (Preserves Full Session Context)
          </Text>
          {otherParticipants.map((p) => (
            <View key={p.participantId} style={styles.transferRow}>
              <Text style={[styles.transferName, { color: theme.colors.text }]}>
                {p.avatar} {p.displayName}
              </Text>
              <Button
                title="Transfer"
                variant="outline"
                onPress={async () => {
                  const ok = await transferOperator(p.participantId);
                  if (ok) {
                    Alert.alert(
                      'Transfer Requested',
                      `Operator transfer initiated for ${p.displayName}.`
                    );
                  }
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 12 },
  label: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  rowBtns: { flexDirection: 'row', gap: 8 },
  flexBtn: { flex: 1 },
  pasteHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 13, fontWeight: '700' },
  jsonInput: { minHeight: 120, textAlignVertical: 'top', fontFamily: 'monospace', fontSize: 12 },
  correctionBox: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 4 },
  correctionTitle: { fontSize: 13, fontWeight: '700' },
  correctionBody: { fontSize: 13 },
  correctionHint: { fontSize: 12 },
  previewQ: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  previewMeta: { fontSize: 12 },
  transferRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  transferName: { fontSize: 15, fontWeight: '600' },
});

