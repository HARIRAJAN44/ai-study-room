export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';
export type InterviewMode = 'technical' | 'system_design' | 'behavioral' | 'rapid_fire';
export type RoomStatus = 'lobby' | 'in_progress' | 'collecting_answers' | 'evaluating' | 'completed';
export type AnswerStatus = 'not_started' | 'typing' | 'submitted';
export type AiProvider = 'chatgpt' | 'gemini' | 'other';

export interface Env {
  ROOM_DO: DurableObjectNamespace;
  DB: D1Database;
  ENVIRONMENT?: string;
  TOKEN_SECRET?: string;
  OPENAI_API_KEY?: string;
  GEMINI_API_KEY?: string;
}

export interface Participant {
  participantId: string;
  displayName: string;
  avatar: string;
  role: 'owner' | 'member';
  isOperator: boolean;
  aiProvider: AiProvider;
  isReady: boolean;
  isConnected: boolean;
  answerStatus: AnswerStatus;
  joinedAt: number;
}

export interface Question {
  questionId: string;
  sessionId: string;
  roomId: string;
  questionNumber: number;
  topic: string;
  difficulty: DifficultyLevel;
  questionText: string;
  expectedConcepts: string[];
  maxMarks: number;
  timeLimitSeconds: number;
  publishedBy: string;
  publishedAt: number;
  deadlineAt: number;
}

export interface AnswerSubmission {
  answerId: string;
  roomId: string;
  questionId: string;
  participantId: string;
  answerText: string;
  submittedAt: number;
  isLate: boolean;
}

export interface ParticipantEvaluation {
  participantId: string;
  score: number;
  maxScore: number;
  correctPoints: string[];
  mistakes: string[];
  improvements: string[];
  modelAnswer: string;
  feedback: string;
}

export interface QuestionEvaluation {
  evaluationId: string;
  roomId: string;
  questionId: string;
  questionNumber: number;
  results: ParticipantEvaluation[];
  nextQuestionSuggestion?: string;
  approvedBy: string;
  publishedAt: number;
}

export interface LeaderboardEntry {
  participantId: string;
  displayName: string;
  avatar: string;
  totalMarks: number;
  maxPossibleMarks: number;
  averageScore: number;
  questionsAttempted: number;
  correctAnswers: number;
  incorrectAnswers: number;
  bestScore: number;
  weakTopics: string[];
  rank: number;
}

export interface OperatorTransferRequest {
  requestId: string;
  fromParticipantId: string;
  toParticipantId: string;
  requestedAt: number;
  status: 'pending' | 'accepted' | 'declined';
}

export interface RoomState {
  roomId: string;
  sessionId: string;
  name: string;
  topic: string;
  difficulty: DifficultyLevel;
  maxParticipants: number;
  questionTimerSeconds: number;
  interviewMode: InterviewMode;
  allowLateSubmissions: boolean;
  revealAnswersEarly: boolean;
  isLocked: boolean;
  ownerId: string;
  activeOperatorId: string;
  status: RoomStatus;
  currentQuestionNumber: number;
  participants: Participant[];
  questions: Question[];
  answers: AnswerSubmission[];
  evaluations: QuestionEvaluation[];
  leaderboard: LeaderboardEntry[];
  weakTopics: string[];
  pendingOperatorTransfer: OperatorTransferRequest | null;
  createdAt: number;
  updatedAt: number;
}

export type RoomEventType =
  | 'ROOM_CREATED'
  | 'PARTICIPANT_JOINED'
  | 'PARTICIPANT_LEFT'
  | 'PARTICIPANT_READY'
  | 'TYPING_STATUS'
  | 'QUESTION_PUBLISHED'
  | 'ANSWER_SUBMITTED'
  | 'ALL_ANSWERS_RECEIVED'
  | 'EVALUATION_PUBLISHED'
  | 'OPERATOR_TRANSFER_REQUESTED'
  | 'OPERATOR_CHANGED'
  | 'SESSION_RESUMED'
  | 'ROOM_UPDATED'
  | 'PARTICIPANT_REMOVED'
  | 'ERROR';

export interface WsEvent<T = unknown> {
  type: RoomEventType;
  roomId: string;
  timestamp: number;
  payload: T;
}

export interface TokenClaims {
  participantId: string;
  roomId: string;
  iat: number;
  exp: number;
}

