import type {
  AiProvider,
  AnswerSubmission,
  DifficultyLevel,
  InterviewMode,
  LeaderboardEntry,
  Participant,
  ParsedEvaluationPayload,
  ParsedQuestionPayload,
  Question,
  QuestionEvaluation,
  RoomState,
} from '../types';

interface LocalRoomRecord {
  passkey: string;
  state: RoomState;
}

const localRooms = new Map<string, LocalRoomRecord>();

function randomCode(len = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function computeLocalLeaderboard(
  participants: Participant[],
  questions: Question[],
  evaluations: QuestionEvaluation[]
): { leaderboard: LeaderboardEntry[]; weakTopics: string[] } {
  const topicMap = new Map(questions.map((q) => [q.questionId, q.topic]));
  const weakCounts = new Map<string, number>();

  const entries: LeaderboardEntry[] = participants.map((p) => {
    let totalMarks = 0;
    let maxPossibleMarks = 0;
    let questionsAttempted = 0;
    let correctAnswers = 0;
    let incorrectAnswers = 0;
    let bestScore = 0;
    const pWeak = new Set<string>();

    for (const ev of evaluations) {
      const r = ev.results.find((item) => item.participantId === p.participantId);
      if (!r) continue;
      questionsAttempted += 1;
      totalMarks += r.score;
      maxPossibleMarks += r.maxScore;
      if (r.score > bestScore) bestScore = r.score;
      if (r.maxScore > 0 && r.score / r.maxScore >= 0.6) {
        correctAnswers += 1;
      } else {
        incorrectAnswers += 1;
        const t = topicMap.get(ev.questionId);
        if (t) {
          pWeak.add(t);
          weakCounts.set(t, (weakCounts.get(t) ?? 0) + 1);
        }
      }
    }

    return {
      participantId: p.participantId,
      displayName: p.displayName,
      avatar: p.avatar,
      totalMarks: Math.round(totalMarks * 10) / 10,
      maxPossibleMarks: Math.round(maxPossibleMarks * 10) / 10,
      averageScore:
        questionsAttempted > 0 ? Math.round((totalMarks / questionsAttempted) * 10) / 10 : 0,
      questionsAttempted,
      correctAnswers,
      incorrectAnswers,
      bestScore: Math.round(bestScore * 10) / 10,
      weakTopics: Array.from(pWeak),
      rank: 1,
    };
  });

  entries.sort((a, b) => b.totalMarks - a.totalMarks || b.averageScore - a.averageScore);
  entries.forEach((e, i) => {
    e.rank = i > 0 && e.totalMarks === entries[i - 1].totalMarks ? entries[i - 1].rank : i + 1;
  });

  const weakTopics = Array.from(weakCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  return { leaderboard: entries, weakTopics };
}

export const localDevEngine = {
  createRoom(input: {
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
  }): { roomId: string; passkey: string; token: string; state: RoomState } {
    const roomId = randomCode(6);
    const passkey = (input.passkey || randomCode(6)).toUpperCase();
    const now = Date.now();
    const owner: Participant = {
      ...input.owner,
      role: 'owner',
      isOperator: true,
      isReady: true,
      isConnected: true,
      answerStatus: 'not_started',
      joinedAt: now,
    };

    const state: RoomState = {
      roomId,
      sessionId: `local_sess_${roomId}_${now}`,
      name: input.name,
      topic: input.topic,
      difficulty: input.difficulty,
      maxParticipants: input.maxParticipants,
      questionTimerSeconds: input.questionTimerSeconds,
      interviewMode: input.interviewMode,
      allowLateSubmissions: false,
      revealAnswersEarly: false,
      isLocked: false,
      ownerId: owner.participantId,
      activeOperatorId: owner.participantId,
      status: 'lobby',
      currentQuestionNumber: 0,
      participants: [owner],
      questions: [],
      answers: [],
      evaluations: [],
      leaderboard: [],
      weakTopics: [],
      pendingOperatorTransfer: null,
      createdAt: now,
      updatedAt: now,
    };

    localRooms.set(roomId, { passkey, state });
    return { roomId, passkey, token: `local_tok_${owner.participantId}`, state };
  },

  addLocalTestPeer(roomId: string, name = 'Alex (Local Peer)', aiProvider: AiProvider = 'gemini'): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found in local dev store.');
    const id = `PEER_${randomCode(4)}`;
    rec.state.participants.push({
      participantId: id,
      displayName: name,
      avatar: '🤖',
      role: 'member',
      isOperator: false,
      aiProvider,
      isReady: true,
      isConnected: true,
      answerStatus: 'not_started',
      joinedAt: Date.now(),
    });
    rec.state.updatedAt = Date.now();
    return { ...rec.state };
  },

  joinRoom(input: {
    roomId: string;
    passkey: string;
    participant: {
      participantId: string;
      displayName: string;
      avatar: string;
      aiProvider: AiProvider;
    };
  }): { roomId: string; token: string; state: RoomState } {
    const rec = localRooms.get(input.roomId.toUpperCase());
    if (!rec) throw new Error('Room not found in local dev mode. Create a room first or switch to Cloud mode.');
    if (rec.passkey !== input.passkey.toUpperCase()) throw new Error('Invalid room passkey.');
    if (rec.state.isLocked) throw new Error('Room is locked.');

    const existing = rec.state.participants.find(
      (p) => p.participantId === input.participant.participantId
    );
    if (!existing) {
      if (rec.state.participants.length >= rec.state.maxParticipants) {
        throw new Error('Room is full.');
      }
      rec.state.participants.push({
        ...input.participant,
        role: 'member',
        isOperator: false,
        isReady: false,
        isConnected: true,
        answerStatus: 'not_started',
        joinedAt: Date.now(),
      });
    } else {
      existing.isConnected = true;
    }
    rec.state.updatedAt = Date.now();
    return {
      roomId: rec.state.roomId,
      token: `local_tok_${input.participant.participantId}`,
      state: { ...rec.state },
    };
  },

  getRoom(roomId: string): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found.');
    return { ...rec.state };
  },

  startSession(roomId: string): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found.');
    if (rec.state.participants.length < 2) {
      throw new Error('At least 2 participants are required. In Local Dev Mode, tap "Add Local Test Peer" in the lobby.');
    }
    rec.state.status = 'in_progress';
    rec.state.updatedAt = Date.now();
    return { ...rec.state };
  },

  publishQuestion(roomId: string, participantId: string, payload: ParsedQuestionPayload): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found.');
    if (rec.state.activeOperatorId !== participantId) {
      throw new Error('Only the active AI operator can publish questions.');
    }
    const now = Date.now();
    const q: Question = {
      questionId: `q_${roomId}_${payload.question_number}_${now}`,
      sessionId: rec.state.sessionId,
      roomId,
      questionNumber: payload.question_number,
      topic: payload.topic,
      difficulty: payload.difficulty,
      questionText: payload.question,
      expectedConcepts: payload.expected_concepts,
      maxMarks: payload.max_marks,
      timeLimitSeconds: payload.time_limit_seconds,
      publishedBy: participantId,
      publishedAt: now,
      deadlineAt: now + payload.time_limit_seconds * 1000,
    };
    rec.state.questions.push(q);
    rec.state.currentQuestionNumber = q.questionNumber;
    rec.state.status = 'collecting_answers';
    rec.state.participants = rec.state.participants.map((p) => ({
      ...p,
      answerStatus: 'not_started',
    }));
    rec.state.updatedAt = now;
    return { ...rec.state };
  },

  submitAnswer(roomId: string, participantId: string, questionId: string, answerText: string): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found.');
    if (rec.state.answers.some((a) => a.questionId === questionId && a.participantId === participantId)) {
      throw new Error('Duplicate answer submission is not allowed.');
    }
    const now = Date.now();
    const answer: AnswerSubmission = {
      answerId: `ans_${questionId}_${participantId}`,
      roomId,
      questionId,
      participantId,
      answerText,
      submittedAt: now,
      isLate: false,
    };
    rec.state.answers.push(answer);
    rec.state.participants = rec.state.participants.map((p) =>
      p.participantId === participantId ? { ...p, answerStatus: 'submitted' } : p
    );
    const allSubmitted = rec.state.participants.every((p) => p.answerStatus === 'submitted');
    if (allSubmitted) {
      rec.state.status = 'evaluating';
    }
    rec.state.updatedAt = now;
    return { ...rec.state };
  },

  publishEvaluation(
    roomId: string,
    participantId: string,
    questionId: string,
    payload: ParsedEvaluationPayload
  ): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found.');
    const ev: QuestionEvaluation = {
      evaluationId: `eval_${questionId}`,
      roomId,
      questionId,
      questionNumber: payload.question_number,
      approvedBy: participantId,
      publishedAt: Date.now(),
      nextQuestionSuggestion: payload.next_question_suggestion,
      results: payload.results.map((r) => ({
        participantId: r.participant_id,
        score: r.score,
        maxScore: r.max_score,
        correctPoints: r.correct_points,
        mistakes: r.mistakes,
        improvements: r.improvements,
        modelAnswer: r.model_answer,
        feedback: r.feedback,
      })),
    };
    rec.state.evaluations.push(ev);
    const { leaderboard, weakTopics } = computeLocalLeaderboard(
      rec.state.participants,
      rec.state.questions,
      rec.state.evaluations
    );
    rec.state.leaderboard = leaderboard;
    rec.state.weakTopics = weakTopics;
    rec.state.status = 'in_progress';
    rec.state.updatedAt = Date.now();
    return { ...rec.state };
  },

  transferOperator(roomId: string, toParticipantId: string): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found.');
    rec.state.activeOperatorId = toParticipantId;
    rec.state.participants = rec.state.participants.map((p) => ({
      ...p,
      isOperator: p.participantId === toParticipantId,
    }));
    rec.state.pendingOperatorTransfer = null;
    rec.state.updatedAt = Date.now();
    return { ...rec.state };
  },

  updateSettings(
    roomId: string,
    settings: {
      isLocked?: boolean;
      allowLateSubmissions?: boolean;
      revealAnswersEarly?: boolean;
      removeParticipantId?: string;
    }
  ): RoomState {
    const rec = localRooms.get(roomId);
    if (!rec) throw new Error('Room not found.');
    if (typeof settings.isLocked === 'boolean') rec.state.isLocked = settings.isLocked;
    if (typeof settings.allowLateSubmissions === 'boolean')
      rec.state.allowLateSubmissions = settings.allowLateSubmissions;
    if (typeof settings.revealAnswersEarly === 'boolean')
      rec.state.revealAnswersEarly = settings.revealAnswersEarly;
    if (settings.removeParticipantId) {
      rec.state.participants = rec.state.participants.filter(
        (p) => p.participantId !== settings.removeParticipantId
      );
    }
    rec.state.updatedAt = Date.now();
    return { ...rec.state };
  },
};

