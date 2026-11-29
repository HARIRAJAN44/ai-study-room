import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  ErrorBanner,
  Input,
  ScreenContainer,
  SectionHeader,
} from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';
import type { DifficultyLevel, InterviewMode } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateRoom'>;

const DIFFICULTIES: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced'];
const MODES: { value: InterviewMode; label: string }[] = [
  { value: 'technical', label: 'Technical' },
  { value: 'system_design', label: 'System Design' },
  { value: 'behavioral', label: 'Behavioral' },
  { value: 'rapid_fire', label: 'Rapid Fire' },
];
const TIMERS = [90, 180, 300, 420];

export const CreateRoomScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const createRoom = useAppStore((s) => s.createRoom);
  const isLoading = useAppStore((s) => s.isLoading);
  const errorMessage = useAppStore((s) => s.errorMessage);
  const clearError = useAppStore((s) => s.clearError);

  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');
  const [interviewMode, setInterviewMode] = useState<InterviewMode>('technical');
  const [maxParticipants, setMaxParticipants] = useState('6');
  const [timerSeconds, setTimerSeconds] = useState(180);
  const [customPasskey, setCustomPasskey] = useState('');
  const [formError, setFormError] = useState('');

  const handleCreate = async () => {
    setFormError('');
    if (name.trim().length < 2) {
      setFormError('Room name must be at least 2 characters.');
      return;
    }
    if (topic.trim().length < 2) {
      setFormError('Learning subject / topic is required.');
      return;
    }
    const maxP = parseInt(maxParticipants, 10);
    if (isNaN(maxP) || maxP < 2 || maxP > 20) {
      setFormError('Participant limit must be between 2 and 20.');
      return;
    }
    if (customPasskey.trim().length > 0 && customPasskey.trim().length < 4) {
      setFormError('Custom passkey must be at least 4 characters (or leave blank to auto-generate).');
      return;
    }

    const ok = await createRoom({
      name: name.trim(),
      topic: topic.trim(),
      difficulty,
      maxParticipants: maxP,
      questionTimerSeconds: timerSeconds,
      interviewMode,
      passkey: customPasskey.trim() || undefined,
    });
    if (ok) {
      navigation.replace('RoomLobby');
    }
  };

  return (
    <ScreenContainer>
      <SectionHeader
        title="Create Study Room"
        subtitle="Configure the shared topic, timer, and participant limit."
      />

      {errorMessage ? <ErrorBanner message={errorMessage} onDismiss={clearError} /> : null}
      {formError ? <ErrorBanner message={formError} onDismiss={() => setFormError('')} /> : null}

      <Card style={styles.card}>
        <Input
          label="Room Name"
          placeholder="e.g. Backend Prep Squad"
          value={name}
          onChangeText={setName}
          maxLength={60}
        />
        <Input
          label="Learning Subject / Topic"
          placeholder="e.g. Django Backend Development"
          value={topic}
          onChangeText={setTopic}
          maxLength={80}
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Difficulty</Text>
        <View style={styles.row}>
          {DIFFICULTIES.map((d) => {
            const active = d === difficulty;
            return (
              <Pressable
                key={d}
                onPress={() => setDifficulty(d)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {d.charAt(0).toUpperCase() + d.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Interview Mode</Text>
        <View style={styles.wrapRow}>
          {MODES.map((m) => {
            const active = m.value === interviewMode;
            return (
              <Pressable
                key={m.value}
                onPress={() => setInterviewMode(m.value)}
                style={[
                  styles.wrapChip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Question Timer</Text>
        <View style={styles.row}>
          {TIMERS.map((sec) => {
            const active = sec === timerSeconds;
            return (
              <Pressable
                key={sec}
                onPress={() => setTimerSeconds(sec)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceElevated,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.colors.text }]}>
                  {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Input
          label="Maximum Participants (2–20)"
          keyboardType="number-pad"
          value={maxParticipants}
          onChangeText={setMaxParticipants}
          maxLength={2}
        />

        <Input
          label="Passkey (Optional — auto-generated if empty)"
          placeholder="Leave blank for secure random passkey"
          value={customPasskey}
          onChangeText={setCustomPasskey}
          autoCapitalize="characters"
          maxLength={24}
        />
      </Card>

      <Button title="Create Room" onPress={handleCreate} loading={isLoading} />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 14 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  row: { flexDirection: 'row', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  wrapChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
});

