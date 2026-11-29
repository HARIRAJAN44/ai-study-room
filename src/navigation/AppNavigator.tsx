import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from './types';
import { useTheme } from '../theme/theme';
import { SplashScreen } from '../screens/SplashScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { ProfileSetupScreen } from '../screens/ProfileSetupScreen';
import { HomeDashboardScreen } from '../screens/HomeDashboardScreen';
import { CreateRoomScreen } from '../screens/CreateRoomScreen';
import { JoinRoomScreen } from '../screens/JoinRoomScreen';
import { RoomLobbyScreen } from '../screens/RoomLobbyScreen';
import { AiConfigurationScreen } from '../screens/AiConfigurationScreen';
import { LiveInterviewScreen } from '../screens/LiveInterviewScreen';
import { AnswerSubmissionScreen } from '../screens/AnswerSubmissionScreen';
import { IndividualEvaluationScreen } from '../screens/IndividualEvaluationScreen';
import { GroupLeaderboardScreen } from '../screens/GroupLeaderboardScreen';
import { PersonalPerformanceScreen } from '../screens/PersonalPerformanceScreen';
import { InterviewHistoryScreen } from '../screens/InterviewHistoryScreen';
import { SessionReportScreen } from '../screens/SessionReportScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const AppNavigator: React.FC = () => {
  const theme = useTheme();

  return (
    <Stack.Navigator
      initialRouteName="Splash"
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.surface },
        headerTintColor: theme.colors.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="Splash" component={SplashScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="ProfileSetup"
        component={ProfileSetupScreen}
        options={{ title: 'Study Profile' }}
      />
      <Stack.Screen
        name="HomeDashboard"
        component={HomeDashboardScreen}
        options={{ title: 'AI Study Room' }}
      />
      <Stack.Screen name="CreateRoom" component={CreateRoomScreen} options={{ title: 'Create Room' }} />
      <Stack.Screen name="JoinRoom" component={JoinRoomScreen} options={{ title: 'Join Room' }} />
      <Stack.Screen name="RoomLobby" component={RoomLobbyScreen} options={{ title: 'Room Lobby' }} />
      <Stack.Screen
        name="AiConfiguration"
        component={AiConfigurationScreen}
        options={{ title: 'AI Operator' }}
      />
      <Stack.Screen
        name="LiveInterview"
        component={LiveInterviewScreen}
        options={{ title: 'Live Interview' }}
      />
      <Stack.Screen
        name="AnswerSubmission"
        component={AnswerSubmissionScreen}
        options={{ title: 'Submit Answer' }}
      />
      <Stack.Screen
        name="IndividualEvaluation"
        component={IndividualEvaluationScreen}
        options={{ title: 'Evaluation' }}
      />
      <Stack.Screen
        name="GroupLeaderboard"
        component={GroupLeaderboardScreen}
        options={{ title: 'Leaderboard' }}
      />
      <Stack.Screen
        name="PersonalPerformance"
        component={PersonalPerformanceScreen}
        options={{ title: 'Performance' }}
      />
      <Stack.Screen
        name="InterviewHistory"
        component={InterviewHistoryScreen}
        options={{ title: 'Interview History' }}
      />
      <Stack.Screen
        name="SessionReport"
        component={SessionReportScreen}
        options={{ title: 'Session Report' }}
      />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
    </Stack.Navigator>
  );
};

