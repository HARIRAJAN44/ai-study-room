import type { AiProvider, DifficultyLevel, InterviewMode } from '../types';

export interface ValidationResult<T> {
  ok: true;
  data: T;
}

export interface ValidationError {
  ok: false;
  error: string;
}

const DIFFICULTIES: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced'];
const MODES: InterviewMode[] = ['technical', 'system_design', 'behavioral', 'rapid_fire'];
const PROVIDERS: AiProvider[] = ['chatgpt', 'gemini', 'other'];

export function validateCreateRoomInput(body: unknown): ValidationResult<{
  name: string;
  topic: string;
  difficulty: DifficultyLevel;
  maxParticipants: number;
  questionTimerSeconds: number;
  interviewMode: InterviewMode;
  passkey?: string;
  owner: {
    participantId: string;
    displayName: string;
    avatar: string;
    aiProvider: AiProvider;
  };
}> | ValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const topic = typeof b.topic === 'string' ? b.topic.trim() : '';
  const difficulty = b.difficulty as DifficultyLevel;
  const interviewMode = (b.interviewMode as InterviewMode) || 'technical';
  const maxParticipants = Number(b.maxParticipants ?? 6);
  const questionTimerSeconds = Number(b.questionTimerSeconds ?? 180);
  const passkey = typeof b.passkey === 'string' ? b.passkey.trim() : undefined;

  if (name.length < 2 || name.length > 60) {
    return { ok: false, error: 'Room name must be between 2 and 60 characters.' };
  }
  if (topic.length < 2 || topic.length > 80) {
    return { ok: false, error: 'Topic must be between 2 and 80 characters.' };
  }
  if (!DIFFICULTIES.includes(difficulty)) {
    return { ok: false, error: 'Difficulty must be beginner, intermediate, or advanced.' };
  }
  if (!MODES.includes(interviewMode)) {
    return { ok: false, error: 'Invalid interview mode.' };
  }
  if (!Number.isInteger(maxParticipants) || maxParticipants < 2 || maxParticipants > 20) {
    return { ok: false, error: 'Max participants must be an integer between 2 and 20.' };
  }
  if (!Number.isInteger(questionTimerSeconds) || questionTimerSeconds < 30 || questionTimerSeconds > 1800) {
    return { ok: false, error: 'Question timer must be between 30 and 1800 seconds.' };
  }
  if (passkey !== undefined && (passkey.length < 4 || passkey.length > 24)) {
    return { ok: false, error: 'Passkey must be between 4 and 24 characters.' };
  }

  const owner = b.owner as Record<string, unknown> | undefined;
  if (!owner || typeof owner !== 'object') {
    return { ok: false, error: 'Owner profile is required.' };
  }
  const participantId = typeof owner.participantId === 'string' ? owner.participantId.trim() : '';
  const displayName = typeof owner.displayName === 'string' ? owner.displayName.trim() : '';
  const avatar = typeof owner.avatar === 'string' ? owner.avatar.trim() : '🧑‍💻';
  const aiProvider = PROVIDERS.includes(owner.aiProvider as AiProvider)
    ? (owner.aiProvider as AiProvider)
    : 'chatgpt';

  if (participantId.length < 3 || participantId.length > 64) {
    return { ok: false, error: 'Invalid owner participantId.' };
  }
  if (displayName.length < 2 || displayName.length > 32) {
    return { ok: false, error: 'Display name must be between 2 and 32 characters.' };
  }

  return {
    ok: true,
    data: {
      name,
      topic,
      difficulty,
      maxParticipants,
      questionTimerSeconds,
      interviewMode,
      passkey,
      owner: { participantId, displayName, avatar, aiProvider },
    },
  };
}

export function validateJoinRoomInput(body: unknown): ValidationResult<{
  roomId: string;
  passkey: string;
  participant: {
    participantId: string;
    displayName: string;
    avatar: string;
    aiProvider: AiProvider;
  };
}> | ValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  const roomId = typeof b.roomId === 'string' ? b.roomId.trim().toUpperCase() : '';
  const passkey = typeof b.passkey === 'string' ? b.passkey.trim().toUpperCase() : '';
  const participant = b.participant as Record<string, unknown> | undefined;

  if (!roomId || roomId.length < 4 || roomId.length > 16) {
    return { ok: false, error: 'Valid roomId is required.' };
  }
  if (!passkey || passkey.length < 4) {
    return { ok: false, error: 'Valid passkey is required.' };
  }
  if (!participant || typeof participant !== 'object') {
    return { ok: false, error: 'Participant profile is required.' };
  }
  const participantId = typeof participant.participantId === 'string' ? participant.participantId.trim() : '';
  const displayName = typeof participant.displayName === 'string' ? participant.displayName.trim() : '';
  const avatar = typeof participant.avatar === 'string' ? participant.avatar.trim() : '🎓';
  const aiProvider = PROVIDERS.includes(participant.aiProvider as AiProvider)
    ? (participant.aiProvider as AiProvider)
    : 'chatgpt';

  if (participantId.length < 3 || participantId.length > 64) {
    return { ok: false, error: 'Invalid participantId.' };
  }
  if (displayName.length < 2 || displayName.length > 32) {
    return { ok: false, error: 'Display name must be between 2 and 32 characters.' };
  }

  return {
    ok: true,
    data: {
      roomId,
      passkey,
      participant: { participantId, displayName, avatar, aiProvider },
    },
  };
}

export function validatePublishQuestionInput(body: unknown): ValidationResult<{
  questionNumber: number;
  topic: string;
  difficulty: DifficultyLevel;
  questionText: string;
  expectedConcepts: string[];
  maxMarks: number;
  timeLimitSeconds: number;
}> | ValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Question payload must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  const questionNumber = Number(b.question_number ?? b.questionNumber);
  const topic = typeof b.topic === 'string' ? b.topic.trim() : '';
  const difficulty = (b.difficulty as DifficultyLevel) || 'intermediate';
  const questionText = typeof (b.question ?? b.questionText) === 'string'
    ? String(b.question ?? b.questionText).trim()
    : '';
  const maxMarks = Number(b.max_marks ?? b.maxMarks ?? 10);
  const timeLimitSeconds = Number(b.time_limit_seconds ?? b.timeLimitSeconds ?? 180);
  const rawConcepts = b.expected_concepts ?? b.expectedConcepts ?? [];
  const expectedConcepts = Array.isArray(rawConcepts)
    ? rawConcepts.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).map((c) => c.trim())
    : [];

  if (!Number.isInteger(questionNumber) || questionNumber < 1) {
    return { ok: false, error: 'question_number must be a positive integer.' };
  }
  if (topic.length < 2) {
    return { ok: false, error: 'topic is required.' };
  }
  if (!DIFFICULTIES.includes(difficulty)) {
    return { ok: false, error: 'difficulty must be beginner, intermediate, or advanced.' };
  }
  if (questionText.length < 5) {
    return { ok: false, error: 'question text is too short.' };
  }
  if (!Number.isFinite(maxMarks) || maxMarks < 1 || maxMarks > 100) {
    return { ok: false, error: 'max_marks must be between 1 and 100.' };
  }
  if (!Number.isInteger(timeLimitSeconds) || timeLimitSeconds < 30 || timeLimitSeconds > 1800) {
    return { ok: false, error: 'time_limit_seconds must be between 30 and 1800.' };
  }

  return {
    ok: true,
    data: {
      questionNumber,
      topic,
      difficulty,
      questionText,
      expectedConcepts,
      maxMarks,
      timeLimitSeconds,
    },
  };
}

export function validateEvaluationInput(body: unknown): ValidationResult<{
  questionId: string;
  questionNumber: number;
  results: Array<{
    participantId: string;
    score: number;
    maxScore: number;
    correctPoints: string[];
    mistakes: string[];
    improvements: string[];
    modelAnswer: string;
    feedback: string;
  }>;
  nextQuestionSuggestion?: string;
}> | ValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Evaluation payload must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  const questionId = typeof b.questionId === 'string' ? b.questionId.trim() : '';
  const questionNumber = Number(b.question_number ?? b.questionNumber);
  const rawResults = b.results;
  const nextQuestionSuggestion =
    typeof (b.next_question_suggestion ?? b.nextQuestionSuggestion) === 'string'
      ? String(b.next_question_suggestion ?? b.nextQuestionSuggestion).trim()
      : undefined;

  if (!questionId) {
    return { ok: false, error: 'questionId is required.' };
  }
  if (!Number.isInteger(questionNumber) || questionNumber < 1) {
    return { ok: false, error: 'question_number must be a positive integer.' };
  }
  if (!Array.isArray(rawResults) || rawResults.length === 0) {
    return { ok: false, error: 'results must be a non-empty array.' };
  }

  const results = [];
  for (const item of rawResults) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Each evaluation result must be an object.' };
    }
    const r = item as Record<string, unknown>;
    const participantId = typeof (r.participant_id ?? r.participantId) === 'string'
      ? String(r.participant_id ?? r.participantId).trim()
      : '';
    const score = Number(r.score);
    const maxScore = Number(r.max_score ?? r.maxScore ?? 10);
    const correctPoints = Array.isArray(r.correct_points ?? r.correctPoints)
      ? ((r.correct_points ?? r.correctPoints) as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
    const mistakes = Array.isArray(r.mistakes)
      ? r.mistakes.filter((x): x is string => typeof x === 'string')
      : [];
    const improvements = Array.isArray(r.improvements)
      ? r.improvements.filter((x): x is string => typeof x === 'string')
      : [];
    const modelAnswer = typeof (r.model_answer ?? r.modelAnswer) === 'string'
      ? String(r.model_answer ?? r.modelAnswer)
      : '';
    const feedback = typeof r.feedback === 'string' ? r.feedback : '';

    if (!participantId) {
      return { ok: false, error: 'Every evaluation result must include participant_id.' };
    }
    if (!Number.isFinite(score) || score < 0 || score > maxScore) {
      return { ok: false, error: `Invalid score for participant ${participantId}.` };
    }

    results.push({
      participantId,
      score,
      maxScore,
      correctPoints,
      mistakes,
      improvements,
      modelAnswer,
      feedback,
    });
  }

  return {
    ok: true,
    data: {
      questionId,
      questionNumber,
      results,
      nextQuestionSuggestion,
    },
  };
}

