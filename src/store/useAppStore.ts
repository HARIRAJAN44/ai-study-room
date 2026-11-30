import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  AiEngineMode,
  AiProvider,
  CompletedSessionRecord,
  ConnectionMode,
  DifficultyLevel,
  DirectAiProvider,
  InterviewMode,
  Participant,
  ParsedEvaluationPayload,
  ParsedQuestionPayload,
  RecentRoomSummary,
  RoomState,
  ThemePreference,
  UserProfile,
  WsEvent,
} from '../types';
import { roomApi } from '../services/api';
import {
  evaluateAnswersDirect,
  generateQuestionDirect,
} from '../services/directAiClient';
import { localDevEngine } from '../services/localDevEngine';
import { RoomWebSocketClient } from '../services/wsClient';

function generateParticipantId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `USR_${rand}`;
}

interface AppStoreState {
  hasCompletedOnboarding: boolean;
  user: UserProfile | null;
  themePreference: ThemePreference;
  connectionMode: ConnectionMode;
  aiEngineMode: AiEngineMode;
  directApiProvider: DirectAiProvider;
  directApiKey: string;
  autoEvaluateOnSubmit: boolean;
  backendUrl: string;

  activeRoom: RoomState | null;
  activePasskey: string | null;
  authToken: string | null;
  wsConnected: boolean;
  incomingSharedText: string | null;
  errorMessage: string | null;
  isLoading: boolean;

  recentRooms: RecentRoomSummary[];
  interviewHistory: CompletedSessionRecord[];

  setOnboardingComplete: () => void;
  setUserProfile: (displayName: string, avatar: string, preferredAiProvider: AiProvider) => void;
  setThemePreference: (pref: ThemePreference) => void;
  setConnectionMode: (mode: ConnectionMode) => void;
  setAiEngineMode: (mode: AiEngineMode) => void;
  setDirectApiProvider: (provider: DirectAiProvider) => void;
  setDirectApiKey: (key: string) => void;
  setAutoEvaluateOnSubmit: (enabled: boolean) => void;
  setBackendUrl: (url: string) => void;
  setIncomingSharedText: (text: string | null) => void;
  clearError: () => void;

  createRoom: (input: {
    name: string;
    topic: string;
    difficulty: DifficultyLevel;
    maxParticipants: number;
    questionTimerSeconds: number;
    interviewMode: InterviewMode;
    passkey?: string;
  }) => Promise<boolean>;

  joinRoom: (roomId: string, passkey: string) => Promise<boolean>;
  reconnectActiveRoom: () => Promise<void>;
  leaveRoom: () => void;

  addLocalTestPeer: (name?: string) => void;
  toggleReady: (isReady: boolean) => void;
  sendTypingStatus: (status: 'not_started' | 'typing') => void;
  startSession: () => Promise<boolean>;
  publishQuestion: (payload: ParsedQuestionPayload) => Promise<boolean>;
  submitAnswer: (questionId: string, answerText: string) => Promise<boolean>;
  publishEvaluation: (questionId: string, payload: ParsedEvaluationPayload) => Promise<boolean>;
  generateQuestionOfficial: (provider: 'openai' | 'gemini', kind: 'initial' | 'next' | 'followup') => Promise<boolean>;
  evaluateOfficial: (provider: 'openai' | 'gemini', questionId: string) => Promise<boolean>;
  autoGenerateAndPublishQuestion: (kind?: 'initial' | 'next' | 'followup', focusTopic?: string) => Promise<boolean>;
  autoEvaluateAndPublish: (questionId: string) => Promise<boolean>;
  transferOperator: (toParticipantId: string) => Promise<boolean>;
  respondOperatorTransfer: (accept: boolean) => Promise<boolean>;
  updateRoomSettings: (settings: {
    isLocked?: boolean;
    allowLateSubmissions?: boolean;
    revealAnswersEarly?: boolean;
    removeParticipantId?: string;
  }) => Promise<void>;
  archiveCurrentSession: () => void;
  handleWsEvent: (event: WsEvent) => void;
}

let wsClient: RoomWebSocketClient | null = null;

function ensureWsClient(
  onEvent: (event: WsEvent) => void,
  onStatus: (connected: boolean) => void
): RoomWebSocketClient {
  if (!wsClient) {
    wsClient = new RoomWebSocketClient(onEvent, onStatus);
  }
  return wsClient;
}

export const useAppStore = create<AppStoreState>()(
  persist(
    (set, get) => ({
      hasCompletedOnboarding: false,
      user: null,
      themePreference: 'system',
      connectionMode: 'local_dev',
      aiEngineMode: 'direct_api',
      directApiProvider: 'gemini',
      directApiKey: '',
      autoEvaluateOnSubmit: true,
      backendUrl: 'http://10.0.2.2:8787',

      activeRoom: null,
      activePasskey: null,
      authToken: null,
      wsConnected: false,
      incomingSharedText: null,
      errorMessage: null,
      isLoading: false,

      recentRooms: [],
      interviewHistory: [],

      setOnboardingComplete: () => set({ hasCompletedOnboarding: true }),

      setUserProfile: (displayName, avatar, preferredAiProvider) => {
        const existing = get().user;
        set({
          user: {
            participantId: existing?.participantId || generateParticipantId(),
            displayName: displayName.trim(),
            avatar,
            preferredAiProvider,
          },
        });
      },

      setThemePreference: (themePreference) => set({ themePreference }),
      setConnectionMode: (connectionMode) => set({ connectionMode }),
      setAiEngineMode: (aiEngineMode) => set({ aiEngineMode }),
      setDirectApiProvider: (directApiProvider) => set({ directApiProvider }),
      setDirectApiKey: (directApiKey) => set({ directApiKey: directApiKey.trim() }),
      setAutoEvaluateOnSubmit: (autoEvaluateOnSubmit) => set({ autoEvaluateOnSubmit }),
      setBackendUrl: (backendUrl) => set({ backendUrl: backendUrl.trim() }),
      setIncomingSharedText: (incomingSharedText) => set({ incomingSharedText }),
      clearError: () => set({ errorMessage: null }),

      createRoom: async (input) => {
        const { user, connectionMode, backendUrl } = get();
        if (!user) {
          set({ errorMessage: 'Please create your profile first.' });
          return false;
        }
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.createRoom(connectionMode, backendUrl, {
            ...input,
            owner: {
              participantId: user.participantId,
              displayName: user.displayName,
              avatar: user.avatar,
              aiProvider: user.preferredAiProvider,
            },
          });

          const summary: RecentRoomSummary = {
            roomId: res.roomId,
            name: res.state.name,
            topic: res.state.topic,
            difficulty: res.state.difficulty,
            passkey: res.passkey,
            lastVisitedAt: Date.now(),
            connectionMode,
          };

          set((s) => ({
            activeRoom: res.state,
            activePasskey: res.passkey,
            authToken: res.token,
            isLoading: false,
            recentRooms: [
              summary,
              ...s.recentRooms.filter((r) => r.roomId !== res.roomId),
            ].slice(0, 10),
          }));

          if (connectionMode === 'cloud') {
            ensureWsClient(get().handleWsEvent, (connected) =>
              set({ wsConnected: connected })
            ).connect(backendUrl, res.roomId, res.token);
          } else {
            set({ wsConnected: true });
          }
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Failed to create room.',
          });
          return false;
        }
      },

      joinRoom: async (roomId, passkey) => {
        const { user, connectionMode, backendUrl } = get();
        if (!user) {
          set({ errorMessage: 'Please create your profile first.' });
          return false;
        }
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.joinRoom(connectionMode, backendUrl, {
            roomId: roomId.trim().toUpperCase(),
            passkey: passkey.trim().toUpperCase(),
            participant: {
              participantId: user.participantId,
              displayName: user.displayName,
              avatar: user.avatar,
              aiProvider: user.preferredAiProvider,
            },
          });

          const summary: RecentRoomSummary = {
            roomId: res.roomId,
            name: res.state.name,
            topic: res.state.topic,
            difficulty: res.state.difficulty,
            passkey: passkey.trim().toUpperCase(),
            lastVisitedAt: Date.now(),
            connectionMode,
          };

          set((s) => ({
            activeRoom: res.state,
            activePasskey: passkey.trim().toUpperCase(),
            authToken: res.token,
            isLoading: false,
            recentRooms: [
              summary,
              ...s.recentRooms.filter((r) => r.roomId !== res.roomId),
            ].slice(0, 10),
          }));

          if (connectionMode === 'cloud') {
            ensureWsClient(get().handleWsEvent, (connected) =>
              set({ wsConnected: connected })
            ).connect(backendUrl, res.roomId, res.token);
          } else {
            set({ wsConnected: true });
          }
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Failed to join room.',
          });
          return false;
        }
      },

      reconnectActiveRoom: async () => {
        const { activeRoom, authToken, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken) return;
        if (connectionMode === 'local_dev') {
          set({ wsConnected: true });
          return;
        }
        try {
          const { state } = await roomApi.getRoom(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken
          );
          set({ activeRoom: state });
          ensureWsClient(get().handleWsEvent, (connected) =>
            set({ wsConnected: connected })
          ).connect(backendUrl, activeRoom.roomId, authToken);
        } catch {
          // Will retry via WS
        }
      },

      leaveRoom: () => {
        wsClient?.disconnect();
        set({
          activeRoom: null,
          activePasskey: null,
          authToken: null,
          wsConnected: false,
        });
      },

      addLocalTestPeer: (name) => {
        const { activeRoom, connectionMode } = get();
        if (!activeRoom || connectionMode !== 'local_dev') return;
        const updated = localDevEngine.addLocalTestPeer(activeRoom.roomId, name);
        set({ activeRoom: updated });
      },

      toggleReady: (isReady) => {
        const { connectionMode, activeRoom, user } = get();
        if (!activeRoom || !user) return;
        if (connectionMode === 'cloud') {
          wsClient?.send('READY_TOGGLE', { isReady });
        } else {
          set({
            activeRoom: {
              ...activeRoom,
              participants: activeRoom.participants.map((p) =>
                p.participantId === user.participantId ? { ...p, isReady } : p
              ),
            },
          });
        }
      },

      sendTypingStatus: (answerStatus) => {
        const { connectionMode } = get();
        if (connectionMode === 'cloud') {
          wsClient?.send('TYPING_STATUS', { answerStatus });
        }
      },

      startSession: async () => {
        const { activeRoom, authToken, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.startSession(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken
          );
          set({ activeRoom: res.state, isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Unable to start session.',
          });
          return false;
        }
      },

      publishQuestion: async (payload) => {
        const { activeRoom, authToken, user, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken || !user) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.publishQuestion(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            user.participantId,
            payload
          );
          if (res.state) {
            set({ activeRoom: res.state });
          }
          set({ isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Failed to publish question.',
          });
          return false;
        }
      },

      submitAnswer: async (questionId, answerText) => {
        const { activeRoom, authToken, user, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken || !user) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.submitAnswer(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            user.participantId,
            questionId,
            answerText
          );
          if (res.state) {
            set({ activeRoom: res.state });
          }
          set({ isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Failed to submit answer.',
          });
          return false;
        }
      },

      publishEvaluation: async (questionId, payload) => {
        const { activeRoom, authToken, user, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken || !user) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.publishEvaluation(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            user.participantId,
            questionId,
            payload
          );
          if (res.state) {
            set({ activeRoom: res.state });
          }
          set({ isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Failed to publish evaluation.',
          });
          return false;
        }
      },

      generateQuestionOfficial: async (provider, kind) => {
        const { activeRoom, authToken, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          await roomApi.generateQuestionOfficial(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            provider,
            kind
          );
          const refreshed = await roomApi.getRoom(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken
          );
          set({ activeRoom: refreshed.state, isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage:
              err instanceof Error ? err.message : 'Official AI question generation failed.',
          });
          return false;
        }
      },

      evaluateOfficial: async (provider, questionId) => {
        const { activeRoom, authToken, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          await roomApi.evaluateOfficial(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            provider,
            questionId
          );
          const refreshed = await roomApi.getRoom(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken
          );
          set({ activeRoom: refreshed.state, isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage:
              err instanceof Error ? err.message : 'Official AI evaluation failed.',
          });
          return false;
        }
      },

      autoGenerateAndPublishQuestion: async (kind, focusTopic) => {
        const { activeRoom, directApiProvider, directApiKey, publishQuestion } = get();
        if (!activeRoom) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const resolvedKind =
            kind ?? (activeRoom.questions.length === 0 ? 'initial' : 'next');
          const payload = await generateQuestionDirect(
            directApiProvider,
            directApiKey,
            activeRoom,
            resolvedKind,
            focusTopic
          );
          return await publishQuestion(payload);
        } catch (err) {
          set({
            isLoading: false,
            errorMessage:
              err instanceof Error ? err.message : 'Automatic AI question generation failed.',
          });
          return false;
        }
      },

      autoEvaluateAndPublish: async (questionId) => {
        const { activeRoom, directApiProvider, directApiKey, publishEvaluation } = get();
        if (!activeRoom) return false;
        const question = activeRoom.questions.find((q) => q.questionId === questionId);
        if (!question) return false;
        const answers = activeRoom.answers.filter((a) => a.questionId === questionId);
        if (answers.length === 0) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const payload = await evaluateAnswersDirect(
            directApiProvider,
            directApiKey,
            activeRoom,
            question,
            answers
          );
          return await publishEvaluation(questionId, payload);
        } catch (err) {
          set({
            isLoading: false,
            errorMessage:
              err instanceof Error ? err.message : 'Automatic AI evaluation failed.',
          });
          return false;
        }
      },

      transferOperator: async (toParticipantId) => {
        const { activeRoom, authToken, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.transferOperator(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            toParticipantId
          );
          if (res.state) {
            set({ activeRoom: res.state });
          }
          set({ isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Failed to transfer operator.',
          });
          return false;
        }
      },

      respondOperatorTransfer: async (accept) => {
        const { activeRoom, authToken, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken) return false;
        set({ isLoading: true, errorMessage: null });
        try {
          const res = await roomApi.respondOperatorTransfer(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            accept
          );
          if (res.state) {
            set({ activeRoom: res.state });
          }
          set({ isLoading: false });
          return true;
        } catch (err) {
          set({
            isLoading: false,
            errorMessage: err instanceof Error ? err.message : 'Failed to respond to transfer.',
          });
          return false;
        }
      },

      updateRoomSettings: async (settings) => {
        const { activeRoom, authToken, connectionMode, backendUrl } = get();
        if (!activeRoom || !authToken) return;
        try {
          const res = await roomApi.updateRoomSettings(
            connectionMode,
            backendUrl,
            activeRoom.roomId,
            authToken,
            settings
          );
          set({ activeRoom: res.state });
        } catch (err) {
          set({
            errorMessage: err instanceof Error ? err.message : 'Failed to update settings.',
          });
        }
      },

      archiveCurrentSession: () => {
        const { activeRoom, user } = get();
        if (!activeRoom || !user) return;
        const myEntry = activeRoom.leaderboard.find(
          (l) => l.participantId === user.participantId
        );
        const record: CompletedSessionRecord = {
          roomId: activeRoom.roomId,
          sessionId: activeRoom.sessionId,
          roomName: activeRoom.name,
          topic: activeRoom.topic,
          difficulty: activeRoom.difficulty,
          completedAt: Date.now(),
          questionsCount: activeRoom.questions.length,
          myTotalScore: myEntry?.totalMarks ?? 0,
          myMaxScore: myEntry?.maxPossibleMarks ?? 0,
          myRank: myEntry?.rank ?? 1,
          totalParticipants: activeRoom.participants.length,
          weakTopics: activeRoom.weakTopics,
          snapshot: activeRoom,
        };
        set((s) => ({
          interviewHistory: [
            record,
            ...s.interviewHistory.filter((h) => h.sessionId !== record.sessionId),
          ].slice(0, 30),
        }));
      },

      handleWsEvent: (event) => {
        const current = get().activeRoom;
        if (!current) return;
        const payload = event.payload as Record<string, unknown> | undefined;

        switch (event.type) {
          case 'SESSION_RESUMED':
          case 'ROOM_UPDATED':
          case 'OPERATOR_CHANGED': {
            if (payload?.state) {
              set({ activeRoom: payload.state as RoomState });
            }
            break;
          }
          case 'PARTICIPANT_JOINED':
          case 'PARTICIPANT_LEFT':
          case 'PARTICIPANT_READY':
          case 'TYPING_STATUS': {
            if (Array.isArray(payload?.participants)) {
              set({
                activeRoom: {
                  ...current,
                  participants: payload.participants as Participant[],
                },
              });
            }
            break;
          }
          case 'QUESTION_PUBLISHED': {
            if (payload?.question) {
              const q = payload.question as RoomState['questions'][number];
              const exists = current.questions.some((x) => x.questionId === q.questionId);
              set({
                activeRoom: {
                  ...current,
                  status: 'collecting_answers',
                  currentQuestionNumber: q.questionNumber,
                  questions: exists ? current.questions : [...current.questions, q],
                  participants: Array.isArray(payload.participants)
                    ? (payload.participants as Participant[])
                    : current.participants,
                },
              });
            }
            break;
          }
          case 'ANSWER_SUBMITTED': {
            if (Array.isArray(payload?.participants)) {
              set({
                activeRoom: {
                  ...current,
                  participants: payload.participants as Participant[],
                },
              });
            }
            break;
          }
          case 'ALL_ANSWERS_RECEIVED': {
            set({
              activeRoom: {
                ...current,
                status: 'evaluating',
              },
            });
            break;
          }
          case 'EVALUATION_PUBLISHED': {
            if (payload?.evaluation) {
              const ev = payload.evaluation as RoomState['evaluations'][number];
              const answers = Array.isArray(payload.answers)
                ? (payload.answers as RoomState['answers'])
                : current.answers;
              const mergedAnswers = [
                ...current.answers.filter((a) => a.questionId !== ev.questionId),
                ...answers,
              ];
              set({
                activeRoom: {
                  ...current,
                  status: 'in_progress',
                  evaluations: [
                    ...current.evaluations.filter((e) => e.questionId !== ev.questionId),
                    ev,
                  ],
                  leaderboard: Array.isArray(payload.leaderboard)
                    ? (payload.leaderboard as RoomState['leaderboard'])
                    : current.leaderboard,
                  weakTopics: Array.isArray(payload.weakTopics)
                    ? (payload.weakTopics as string[])
                    : current.weakTopics,
                  answers: mergedAnswers,
                },
              });
            }
            break;
          }
          case 'OPERATOR_TRANSFER_REQUESTED': {
            if (payload?.transfer) {
              set({
                activeRoom: {
                  ...current,
                  pendingOperatorTransfer: payload.transfer as RoomState['pendingOperatorTransfer'],
                },
              });
            }
            break;
          }
          case 'PARTICIPANT_REMOVED': {
            const removedId = payload?.participantId as string | undefined;
            if (removedId && removedId === get().user?.participantId) {
              get().leaveRoom();
              set({ errorMessage: 'You were removed from the room by the host.' });
            } else if (removedId) {
              set({
                activeRoom: {
                  ...current,
                  participants: current.participants.filter(
                    (p) => p.participantId !== removedId
                  ),
                },
              });
            }
            break;
          }
          default:
            break;
        }
      },
    }),
    {
      name: 'ai-study-room-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        user: state.user,
        themePreference: state.themePreference,
        connectionMode: state.connectionMode,
        aiEngineMode: state.aiEngineMode,
        directApiProvider: state.directApiProvider,
        directApiKey: state.directApiKey,
        autoEvaluateOnSubmit: state.autoEvaluateOnSubmit,
        backendUrl: state.backendUrl,
        activeRoom: state.activeRoom,
        activePasskey: state.activePasskey,
        authToken: state.authToken,
        recentRooms: state.recentRooms,
        interviewHistory: state.interviewHistory,
      }),
    }
  )
);

