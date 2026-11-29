import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import type { RootStackParamList } from './src/navigation/types';
import { getInitialSharedText, subscribeToSharedText } from './src/services/aiBridge';
import { extractJsonString } from './src/services/aiPrompts';
import { useAppStore } from './src/store/useAppStore';
import { useTheme } from './src/theme/theme';

const navigationRef = createNavigationContainerRef<RootStackParamList>();

function routeSharedResponse(text: string) {
  const { activeRoom, setIncomingSharedText } = useAppStore.getState();
  setIncomingSharedText(text);
  if (!activeRoom || !navigationRef.isReady()) {
    return;
  }
  try {
    const parsed = JSON.parse(extractJsonString(text)) as { type?: string };
    if (parsed.type === 'evaluation') {
      navigationRef.navigate('IndividualEvaluation');
      return;
    }
    if (parsed.type === 'question') {
      navigationRef.navigate('AiConfiguration');
    }
  } catch {
    // Let the active screen display the correction helper
  }
}

const AppRoot: React.FC = () => {
  const theme = useTheme();

  useEffect(() => {
    getInitialSharedText().then((text) => {
      if (text) {
        routeSharedResponse(text);
      }
    });
    return subscribeToSharedText((text) => {
      routeSharedResponse(text);
    });
  }, []);

  return (
    <>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
      <NavigationContainer ref={navigationRef}>
        <AppNavigator />
      </NavigationContainer>
    </>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppRoot />
    </SafeAreaProvider>
  );
}
