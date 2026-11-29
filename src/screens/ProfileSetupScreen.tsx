import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, Input, ScreenContainer, SectionHeader } from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';
import type { AiProvider } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProfileSetup'>;

const AVATARS = ['🧑‍💻', '👩‍💻', '🎓', '🧠', '⚡', '🚀', '🦉', '🔬'];

export const ProfileSetupScreen: React.FC<Props> = ({ navigation, route }) => {
  const theme = useTheme();
  const isEditing = route.params?.isEditing ?? false;
  const user = useAppStore((s) => s.user);
  const setUserProfile = useAppStore((s) => s.setUserProfile);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? AVATARS[0]);
  const [provider, setProvider] = useState<AiProvider>(user?.preferredAiProvider ?? 'chatgpt');
  const [error, setError] = useState('');

  const handleSave = () => {
    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    setUserProfile(displayName, avatar, provider);
    if (isEditing) {
      navigation.goBack();
    } else {
      navigation.replace('HomeDashboard');
    }
  };

  return (
    <ScreenContainer>
      <SectionHeader
        title={isEditing ? 'Edit Profile' : 'Create Your Study Profile'}
        subtitle="Lightweight local identity—no account password required."
      />

      <Card style={styles.card}>
        <Input
          label="Display Name"
          placeholder="e.g. Hari, Alice, Dev"
          value={displayName}
          onChangeText={(t) => {
            setDisplayName(t);
            setError('');
          }}
          error={error}
          maxLength={32}
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Choose Avatar</Text>
        <View style={styles.avatarGrid}>
          {AVATARS.map((item) => {
            const selected = item === avatar;
            return (
              <Pressable
                key={item}
                onPress={() => setAvatar(item)}
                style={[
                  styles.avatarItem,
                  {
                    backgroundColor: selected
                      ? theme.colors.primarySoft
                      : theme.colors.surfaceElevated,
                    borderColor: selected ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={styles.avatarEmoji}>{item}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          Preferred AI App (when acting as AI Operator)
        </Text>
        <View style={styles.providerRow}>
          {(['chatgpt', 'gemini', 'other'] as AiProvider[]).map((p) => {
            const selected = p === provider;
            const label = p === 'chatgpt' ? 'ChatGPT' : p === 'gemini' ? 'Gemini' : 'Other';
            return (
              <Pressable
                key={p}
                onPress={() => setProvider(p)}
                style={[
                  styles.providerChip,
                  {
                    backgroundColor: selected
                      ? theme.colors.primary
                      : theme.colors.surfaceElevated,
                    borderColor: selected ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.providerText,
                    { color: selected ? '#FFFFFF' : theme.colors.text },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {user?.participantId ? (
          <Text style={[styles.pid, { color: theme.colors.textMuted }]}>
            Participant ID: {user.participantId}
          </Text>
        ) : null}
      </Card>

      <Button title={isEditing ? 'Save Changes' : 'Continue to Study Room'} onPress={handleSave} />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: { gap: 16 },
  label: { fontSize: 13, fontWeight: '600' },
  avatarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  avatarItem: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 24 },
  providerRow: { flexDirection: 'row', gap: 10 },
  providerChip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  providerText: { fontSize: 14, fontWeight: '600' },
  pid: { fontSize: 12, fontFamily: 'monospace' },
});

