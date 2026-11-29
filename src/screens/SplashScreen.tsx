import React, { useEffect } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export const SplashScreen: React.FC<Props> = ({ navigation }) => {
  const theme = useTheme();
  const hasCompletedOnboarding = useAppStore((s) => s.hasCompletedOnboarding);
  const user = useAppStore((s) => s.user);
  const activeRoom = useAppStore((s) => s.activeRoom);
  const reconnectActiveRoom = useAppStore((s) => s.reconnectActiveRoom);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!hasCompletedOnboarding) {
        navigation.replace('Onboarding');
        return;
      }
      if (!user) {
        navigation.replace('ProfileSetup');
        return;
      }
      if (activeRoom) {
        await reconnectActiveRoom();
      }
      navigation.replace('HomeDashboard');
    }, 900);
    return () => clearTimeout(timer);
  }, [activeRoom, hasCompletedOnboarding, navigation, reconnectActiveRoom, user]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Image
        source={require('../assets/app_logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <Text style={[styles.title, { color: theme.colors.text }]}>AI Study Room</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
        Multiplayer Technical Interviews & Collaborative Learning
      </Text>
      <ActivityIndicator
        size="small"
        color={theme.colors.primary}
        style={styles.spinner}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  logo: {
    width: 112,
    height: 112,
    borderRadius: 24,
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  spinner: {
    marginTop: 28,
  },
});

