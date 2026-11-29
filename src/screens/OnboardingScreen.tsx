import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, ScreenContainer } from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

const SLIDES = [
  {
    badge: '01 • CENTRAL INTERVIEWER',
    title: 'One Shared AI Interviewer',
    body: 'Every participant in the room receives the exact same question at the exact same time. No mismatched prompts or solo drifts.',
  },
  {
    badge: '02 • SIMULTANEOUS ANSWERS',
    title: 'Answer Together, Zero Waiting',
    body: 'Everyone writes and submits answers concurrently on a synchronized countdown timer. Answers stay private until evaluation.',
  },
  {
    badge: '03 • SEAMLESS HANDOVER',
    title: 'Switch AI Operators Anytime',
    body: 'Use your ChatGPT or Gemini Android app via Sharesheet & Intents—no API keys required. Transfer AI control mid-session without losing context.',
  },
];

export const OnboardingScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const [step, setStep] = useState(0);
  const setOnboardingComplete = useAppStore((s) => s.setOnboardingComplete);
  const user = useAppStore((s) => s.user);

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const handleFinish = () => {
    setOnboardingComplete();
    navigation.replace(user ? 'HomeDashboard' : 'ProfileSetup');
  };

  return (
    <ScreenContainer scroll={false} style={styles.container}>
      <View style={styles.topRow}>
        <Text style={[styles.brand, { color: theme.colors.primary }]}>AI Study Room</Text>
        <Button title="Skip" variant="ghost" onPress={handleFinish} />
      </View>

      <View style={styles.center}>
        <Card style={styles.slideCard}>
          <Text style={[styles.badge, { color: theme.colors.primary }]}>{slide.badge}</Text>
          <Text style={[styles.title, { color: theme.colors.text }]}>{slide.title}</Text>
          <Text style={[styles.body, { color: theme.colors.textSecondary }]}>{slide.body}</Text>
        </Card>

        <View style={styles.dots}>
          {SLIDES.map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    idx === step ? theme.colors.primary : theme.colors.border,
                  width: idx === step ? 24 : 8,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        {step > 0 ? (
          <Button
            title="Back"
            variant="secondary"
            onPress={() => setStep((s) => s - 1)}
            style={styles.halfBtn}
          />
        ) : (
          <View style={styles.halfBtn} />
        )}
        <Button
          title={isLast ? 'Get Started' : 'Next'}
          onPress={() => (isLast ? handleFinish() : setStep((s) => s + 1))}
          style={styles.halfBtn}
        />
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  container: { justifyContent: 'space-between', paddingVertical: 24 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 16, fontWeight: '700' },
  center: { gap: 24 },
  slideCard: { padding: 24, gap: 12 },
  badge: { fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  title: { fontSize: 26, fontWeight: '800', lineHeight: 32 },
  body: { fontSize: 15, lineHeight: 23 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  footer: { flexDirection: 'row', gap: 12 },
  halfBtn: { flex: 1 },
});

