import type { CompletedSessionRecord } from '../types';

export type RootStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  ProfileSetup: { isEditing?: boolean } | undefined;
  HomeDashboard: undefined;
  CreateRoom: undefined;
  JoinRoom: { initialRoomId?: string; initialPasskey?: string } | undefined;
  RoomLobby: undefined;
  AiConfiguration: { mode?: 'question' | 'handover' } | undefined;
  LiveInterview: undefined;
  AnswerSubmission: { questionId: string };
  IndividualEvaluation: { questionId?: string } | undefined;
  GroupLeaderboard: undefined;
  PersonalPerformance: undefined;
  InterviewHistory: undefined;
  SessionReport: { record?: CompletedSessionRecord } | undefined;
  Settings: undefined;
};

