import { DurableObject } from 'cloudflare:workers';
import type {
  AnswerStatus,
  AnswerSubmission,
  Env,
  OperatorTransferRequest,
  Participant,
  Question,
  QuestionEvaluation,
  RoomEventType,
  RoomState,
  WsEvent,
} from '../types';
import {
  loadRoomSnapshotFromD1,
  saveAnswerInD1,
  saveEvaluationInD1,
  saveQuestionInD1,
  saveRoomSnapshotInD1,
  upsertParticipantInD1,
} from '../database/d1';
import {
  validateEvaluationInput,
  validatePublishQuestionInput,
} from '../validation/schemas';
import { computeLeaderboard } from './leaderboard';

interface WsAttachment {
  participantId: string;
}

export class RoomDurableObject extends DurableObject<Env> {
  private roomState: RoomState | null = null;
  private rateLimitMap = new Map<string, { count: number; resetAt: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  private async getState(roomId?: string): Promise<RoomState | null> {
    if (this.roomState) {
      return this.roomState;
    }
    const stored = await this.ctx.storage.get<RoomState>('roomState');
    if (stored) {
      this.roomState = stored;
      return stored;
    }
    if (roomId) {
      const fromD1 = await loadRoomSnapshotFromD1(this.env.DB, roomId);
      if (fromD1) {
        this.roomState = fromD1;
        await this.ctx.storage.put('roomState', fromD1);
        return fromD1;
      }
    }
    return null;
  }

  private async persistState(state: RoomState): Promise<void> {
    state.updatedAt = Date.now();
    this.roomState = state;
    await this.ctx.storage.put('roomState', state);
    await saveRoomSnapshotInD1(this.env.DB, state);
  }

  private checkRateLimit(key: string, maxRequests = 30, windowMs = 10_000): boolean {
    const now = Date.now();
    const entry = this.rateLimitMap.get(key);
    if (!entry || entry.resetAt <= now) {
      this.rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= maxRequests) {
      return false;
    }
    entry.count += 1;
    return true;
  }

  private broadcast<T>(type: RoomEventType, roomId: string, payload: T): void {
    const event: WsEvent<T> = {
      type,
      roomId,
      timestamp: Date.now(),
      payload,
    };
    const serialized = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(serialized);
      } catch {
        // Ignore closed sockets
      }
    }
  }

  private sanitizeStateForParticipant(state: RoomState, participantId: string): RoomState {
    const currentQuestion = state.questions.find(
      (q) => q.questionNumber === state.currentQuestionNumber
    );
    const hideOtherAnswers =
      !state.revealAnswersEarly &&
      state.status === 'collecting_answers' &&
      currentQuestion !== undefined;

    if (!hideOtherAnswers) {
      return state;
    }

    return {
      ...state,
      answers: state.answers.map((a) => {
        if (
          a.questionId === currentQuestion.questionId &&
          a.participantId !== participantId
        ) {
          return {
            ...a,
            answerText: '[Hidden until evaluation]',
          };
        }
        return a;
      }),
    };
  }

  async alarm(): Promise<void> {
    const state = await this.getState();
    if (!state || state.status !== 'collecting_answers') {
      return;
    }
    const currentQuestion = state.questions.find(
      (q) => q.questionNumber === state.currentQuestionNumber
    );
    if (!currentQuestion) {
      return;
    }
    if (Date.now() >= currentQuestion.deadlineAt) {
      state.status = 'evaluating';
      await this.persistState(state);
      const submittedCount = state.answers.filter(
        (a) => a.questionId === currentQuestion.questionId
      ).length;
      this.broadcast('ALL_ANSWERS_RECEIVED', state.roomId, {
        questionId: currentQuestion.questionId,
        questionNumber: currentQuestion.questionNumber,
        reason: 'timer_expired',
        submittedCount,
        totalParticipants: state.participants.length,
      });
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const roomIdHeader = request.headers.get('X-Room-Id') ?? undefined;
    const participantId = request.headers.get('X-Participant-Id') ?? '';

    if (participantId && !this.checkRateLimit(participantId)) {
      return Response.json({ error: 'Rate limit exceeded. Please slow down.' }, { status: 429 });
    }

    if (path === '/ws' && request.headers.get('Upgrade') === 'websocket') {
      const state = await this.getState(roomIdHeader);
      if (!state) {
        return Response.json({ error: 'Room not found.' }, { status: 404 });
      }
      const participant = state.participants.find((p) => p.participantId === participantId);
      if (!participant) {
        return Response.json({ error: 'Not a member of this room.' }, { status: 403 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ participantId } satisfies WsAttachment);

      participant.isConnected = true;
      await upsertParticipantInD1(this.env.DB, state.roomId, participant);
      await this.persistState(state);

      const resumeEvent: WsEvent<{ state: RoomState }> = {
        type: 'SESSION_RESUMED',
        roomId: state.roomId,
        timestamp: Date.now(),
        payload: { state: this.sanitizeStateForParticipant(state, participantId) },
      };
      server.send(JSON.stringify(resumeEvent));

      this.broadcast('PARTICIPANT_JOINED', state.roomId, {
        participant,
        participants: state.participants,
      });

      return new Response(null, { status: 101, webSocket: client });
    }

    if (path === '/internal/init' && request.method === 'POST') {
      const state = (await request.json()) as RoomState;
      this.roomState = state;
      await this.ctx.storage.put('roomState', state);
      return Response.json({ ok: true, state });
    }

    const state = await this.getState(roomIdHeader);
    if (!state) {
      return Response.json({ error: 'Room not found.' }, { status: 404 });
    }

    if (path === '/internal/state' && request.method === 'GET') {
      const member = state.participants.find((p) => p.participantId === participantId);
      if (!member) {
        return Response.json({ error: 'Unauthorized for this room.' }, { status: 403 });
      }
      return Response.json({
        state: this.sanitizeStateForParticipant(state, participantId),
      });
    }

    if (path === '/internal/join' && request.method === 'POST') {
      const incoming = (await request.json()) as Participant;
      const existing = state.participants.find(
        (p) => p.participantId === incoming.participantId
      );
      if (existing) {
        existing.displayName = incoming.displayName;
        existing.avatar = incoming.avatar;
        existing.aiProvider = incoming.aiProvider;
        existing.isConnected = true;
        await upsertParticipantInD1(this.env.DB, state.roomId, existing);
        await this.persistState(state);
        this.broadcast('PARTICIPANT_JOINED', state.roomId, {
          participant: existing,
          participants: state.participants,
        });
        return Response.json({
          state: this.sanitizeStateForParticipant(state, incoming.participantId),
        });
      }

      if (state.isLocked) {
        return Response.json({ error: 'Room is currently locked by the host.' }, { status: 403 });
      }
      if (state.participants.length >= state.maxParticipants) {
        return Response.json({ error: 'Room is full.' }, { status: 409 });
      }

      const newParticipant: Participant = {
        ...incoming,
        role: 'member',
        isOperator: false,
        isReady: false,
        isConnected: true,
        answerStatus: 'not_started',
        joinedAt: Date.now(),
      };
      state.participants.push(newParticipant);
      await upsertParticipantInD1(this.env.DB, state.roomId, newParticipant);
      await this.persistState(state);
      this.broadcast('PARTICIPANT_JOINED', state.roomId, {
        participant: newParticipant,
        participants: state.participants,
      });

      return Response.json({
        state: this.sanitizeStateForParticipant(state, incoming.participantId),
      });
    }

    if (path === '/internal/start' && request.method === 'POST') {
      if (state.ownerId !== participantId) {
        return Response.json({ error: 'Only the room owner can start the session.' }, { status: 403 });
      }
      if (state.participants.length < 2) {
        return Response.json(
          { error: 'At least 2 participants are required to start a multiplayer session.' },
          { status: 400 }
        );
      }
      state.status = 'in_progress';
      await this.persistState(state);
      this.broadcast('ROOM_UPDATED', state.roomId, {
        status: state.status,
        state,
      });
      return Response.json({ ok: true, state });
    }

    if (path === '/internal/question' && request.method === 'POST') {
      if (state.activeOperatorId !== participantId) {
        return Response.json(
          { error: 'Only the active AI operator can publish questions.' },
          { status: 403 }
        );
      }
      const body = await request.json();
      const parsed = validatePublishQuestionInput(body);
      if (!parsed.ok) {
        return Response.json({ error: parsed.error }, { status: 400 });
      }
      const duplicate = state.questions.find(
        (q) => q.questionNumber === parsed.data.questionNumber
      );
      if (duplicate) {
        return Response.json(
          { error: `Question ${parsed.data.questionNumber} has already been published.` },
          { status: 409 }
        );
      }

      const now = Date.now();
      const question: Question = {
        questionId: `q_${state.roomId}_${parsed.data.questionNumber}_${now}`,
        sessionId: state.sessionId,
        roomId: state.roomId,
        questionNumber: parsed.data.questionNumber,
        topic: parsed.data.topic,
        difficulty: parsed.data.difficulty,
        questionText: parsed.data.questionText,
        expectedConcepts: parsed.data.expectedConcepts,
        maxMarks: parsed.data.maxMarks,
        timeLimitSeconds: parsed.data.timeLimitSeconds,
        publishedBy: participantId,
        publishedAt: now,
        deadlineAt: now + parsed.data.timeLimitSeconds * 1000,
      };

      state.questions.push(question);
      state.currentQuestionNumber = question.questionNumber;
      state.status = 'collecting_answers';
      for (const p of state.participants) {
        p.answerStatus = 'not_started';
      }

      await saveQuestionInD1(this.env.DB, question);
      await this.persistState(state);
      await this.ctx.storage.setAlarm(question.deadlineAt);

      this.broadcast('QUESTION_PUBLISHED', state.roomId, {
        question,
        participants: state.participants,
      });

      return Response.json({ ok: true, question });
    }

    if (path === '/internal/answer' && request.method === 'POST') {
      const member = state.participants.find((p) => p.participantId === participantId);
      if (!member) {
        return Response.json({ error: 'Not a member of this room.' }, { status: 403 });
      }
      const body = (await request.json()) as { questionId?: string; answerText?: string };
      const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
      const answerText = typeof body.answerText === 'string' ? body.answerText.trim() : '';

      if (!questionId || answerText.length < 1) {
        return Response.json({ error: 'questionId and non-empty answerText are required.' }, { status: 400 });
      }
      const question = state.questions.find((q) => q.questionId === questionId);
      if (!question) {
        return Response.json({ error: 'Question not found.' }, { status: 404 });
      }
      const existingAnswer = state.answers.find(
        (a) => a.questionId === questionId && a.participantId === participantId
      );
      if (existingAnswer) {
        return Response.json({ error: 'Duplicate answer submission is not allowed.' }, { status: 409 });
      }

      const now = Date.now();
      const isLate = now > question.deadlineAt;
      if (isLate && !state.allowLateSubmissions) {
        return Response.json(
          { error: 'Submission window has closed and late submissions are disabled.' },
          { status: 403 }
        );
      }

      const answer: AnswerSubmission = {
        answerId: `ans_${questionId}_${participantId}`,
        roomId: state.roomId,
        questionId,
        participantId,
        answerText,
        submittedAt: now,
        isLate,
      };
      state.answers.push(answer);
      member.answerStatus = 'submitted';

      await saveAnswerInD1(this.env.DB, answer);

      const submittedForQuestion = state.answers.filter((a) => a.questionId === questionId);
      const activeParticipants = state.participants.filter((p) => p.isConnected);
      const allSubmitted =
        activeParticipants.length > 0 &&
        activeParticipants.every((p) =>
          submittedForQuestion.some((a) => a.participantId === p.participantId)
        );

      if (allSubmitted) {
        state.status = 'evaluating';
      }

      await this.persistState(state);

      this.broadcast('ANSWER_SUBMITTED', state.roomId, {
        questionId,
        participantId,
        submittedAt: now,
        isLate,
        answerStatus: 'submitted' as AnswerStatus,
        participants: state.participants,
      });

      if (allSubmitted) {
        this.broadcast('ALL_ANSWERS_RECEIVED', state.roomId, {
          questionId,
          questionNumber: question.questionNumber,
          reason: 'all_submitted',
          submittedCount: submittedForQuestion.length,
          totalParticipants: state.participants.length,
        });
      }

      return Response.json({ ok: true, answer, allSubmitted });
    }

    if (path === '/internal/evaluation' && request.method === 'POST') {
      if (state.activeOperatorId !== participantId) {
        return Response.json(
          { error: 'Only the active AI operator can publish evaluations.' },
          { status: 403 }
        );
      }
      const body = await request.json();
      const parsed = validateEvaluationInput(body);
      if (!parsed.ok) {
        return Response.json({ error: parsed.error }, { status: 400 });
      }
      const question = state.questions.find((q) => q.questionId === parsed.data.questionId);
      if (!question) {
        return Response.json({ error: 'Question not found.' }, { status: 404 });
      }

      const submittedParticipantIds = new Set(
        state.answers
          .filter((a) => a.questionId === parsed.data.questionId)
          .map((a) => a.participantId)
      );
      const evaluatedIds = new Set<string>();
      for (const res of parsed.data.results) {
        if (evaluatedIds.has(res.participantId)) {
          return Response.json(
            { error: `Duplicate evaluation for participant ${res.participantId}.` },
            { status: 400 }
          );
        }
        evaluatedIds.add(res.participantId);
      }

      for (const pid of submittedParticipantIds) {
        if (!evaluatedIds.has(pid)) {
          return Response.json(
            { error: `Missing evaluation for submitted participant ${pid}.` },
            { status: 400 }
          );
        }
      }

      const evaluation: QuestionEvaluation = {
        evaluationId: `eval_${parsed.data.questionId}`,
        roomId: state.roomId,
        questionId: parsed.data.questionId,
        questionNumber: parsed.data.questionNumber,
        results: parsed.data.results,
        nextQuestionSuggestion: parsed.data.nextQuestionSuggestion,
        approvedBy: participantId,
        publishedAt: Date.now(),
      };

      const existingIdx = state.evaluations.findIndex(
        (e) => e.questionId === parsed.data.questionId
      );
      if (existingIdx >= 0) {
        state.evaluations[existingIdx] = evaluation;
      } else {
        state.evaluations.push(evaluation);
      }

      const { leaderboard, weakTopics } = computeLeaderboard(
        state.participants,
        state.questions,
        state.evaluations
      );
      state.leaderboard = leaderboard;
      state.weakTopics = weakTopics;
      state.status = 'in_progress';

      await saveEvaluationInD1(this.env.DB, evaluation);
      await this.persistState(state);

      this.broadcast('EVALUATION_PUBLISHED', state.roomId, {
        evaluation,
        leaderboard,
        weakTopics,
        answers: state.answers.filter((a) => a.questionId === parsed.data.questionId),
      });

      return Response.json({ ok: true, evaluation, leaderboard });
    }

    if (path === '/internal/operator/transfer' && request.method === 'POST') {
      const body = (await request.json()) as { toParticipantId?: string };
      const toParticipantId = typeof body.toParticipantId === 'string' ? body.toParticipantId.trim() : '';

      if (state.ownerId !== participantId && state.activeOperatorId !== participantId) {
        return Response.json(
          { error: 'Only the room owner or active AI operator can initiate operator transfer.' },
          { status: 403 }
        );
      }
      const target = state.participants.find((p) => p.participantId === toParticipantId);
      if (!target) {
        return Response.json({ error: 'Target participant not found in room.' }, { status: 404 });
      }
      if (target.participantId === state.activeOperatorId) {
        return Response.json({ error: 'Target participant is already the active AI operator.' }, { status: 400 });
      }

      const transfer: OperatorTransferRequest = {
        requestId: `xfer_${Date.now()}`,
        fromParticipantId: state.activeOperatorId,
        toParticipantId,
        requestedAt: Date.now(),
        status: 'pending',
      };
      state.pendingOperatorTransfer = transfer;
      await this.persistState(state);

      this.broadcast('OPERATOR_TRANSFER_REQUESTED', state.roomId, { transfer });
      return Response.json({ ok: true, transfer });
    }

    if (path === '/internal/operator/respond' && request.method === 'POST') {
      const body = (await request.json()) as { accept?: boolean };
      const transfer = state.pendingOperatorTransfer;
      if (!transfer || transfer.status !== 'pending') {
        return Response.json({ error: 'No pending operator transfer.' }, { status: 404 });
      }
      if (transfer.toParticipantId !== participantId) {
        return Response.json({ error: 'Only the target participant can respond to this transfer.' }, { status: 403 });
      }

      if (!body.accept) {
        transfer.status = 'declined';
        state.pendingOperatorTransfer = null;
        await this.persistState(state);
        this.broadcast('ROOM_UPDATED', state.roomId, { state });
        return Response.json({ ok: true, accepted: false });
      }

      const previousOperatorId = state.activeOperatorId;
      state.activeOperatorId = participantId;
      for (const p of state.participants) {
        p.isOperator = p.participantId === participantId;
      }
      state.pendingOperatorTransfer = null;
      await this.persistState(state);

      this.broadcast('OPERATOR_CHANGED', state.roomId, {
        previousOperatorId,
        newOperatorId: participantId,
        state,
      });

      return Response.json({ ok: true, accepted: true, state });
    }

    if (path === '/internal/settings' && request.method === 'POST') {
      if (state.ownerId !== participantId) {
        return Response.json({ error: 'Only the room owner can update room settings.' }, { status: 403 });
      }
      const body = (await request.json()) as {
        isLocked?: boolean;
        allowLateSubmissions?: boolean;
        revealAnswersEarly?: boolean;
        removeParticipantId?: string;
      };

      if (typeof body.isLocked === 'boolean') {
        state.isLocked = body.isLocked;
      }
      if (typeof body.allowLateSubmissions === 'boolean') {
        state.allowLateSubmissions = body.allowLateSubmissions;
      }
      if (typeof body.revealAnswersEarly === 'boolean') {
        state.revealAnswersEarly = body.revealAnswersEarly;
      }
      if (typeof body.removeParticipantId === 'string' && body.removeParticipantId !== state.ownerId) {
        const targetId = body.removeParticipantId;
        state.participants = state.participants.filter((p) => p.participantId !== targetId);
        if (state.activeOperatorId === targetId) {
          state.activeOperatorId = state.ownerId;
          const owner = state.participants.find((p) => p.participantId === state.ownerId);
          if (owner) owner.isOperator = true;
        }
        this.broadcast('PARTICIPANT_REMOVED', state.roomId, { participantId: targetId });
      }

      await this.persistState(state);
      this.broadcast('ROOM_UPDATED', state.roomId, { state });
      return Response.json({ ok: true, state });
    }

    return Response.json({ error: 'Unknown Durable Object route.' }, { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') {
      return;
    }
    const attachment = ws.deserializeAttachment() as WsAttachment | null;
    if (!attachment?.participantId) {
      return;
    }
    const state = await this.getState();
    if (!state) {
      return;
    }
    const participant = state.participants.find(
      (p) => p.participantId === attachment.participantId
    );
    if (!participant) {
      return;
    }

    try {
      const data = JSON.parse(message) as { type?: string; payload?: Record<string, unknown> };
      if (data.type === 'PING') {
        ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
        return;
      }
      if (data.type === 'READY_TOGGLE') {
        participant.isReady = Boolean(data.payload?.isReady);
        await upsertParticipantInD1(this.env.DB, state.roomId, participant);
        await this.persistState(state);
        this.broadcast('PARTICIPANT_READY', state.roomId, {
          participantId: participant.participantId,
          isReady: participant.isReady,
          participants: state.participants,
        });
        return;
      }
      if (data.type === 'TYPING_STATUS') {
        const status = data.payload?.answerStatus as AnswerStatus | undefined;
        if (status === 'not_started' || status === 'typing') {
          if (participant.answerStatus !== 'submitted') {
            participant.answerStatus = status;
            this.broadcast('TYPING_STATUS', state.roomId, {
              participantId: participant.participantId,
              answerStatus: status,
              participants: state.participants,
            });
          }
        }
      }
    } catch {
      // Ignore malformed WS frames
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const attachment = ws.deserializeAttachment() as WsAttachment | null;
    if (!attachment?.participantId) {
      return;
    }
    const state = await this.getState();
    if (!state) {
      return;
    }
    const participant = state.participants.find(
      (p) => p.participantId === attachment.participantId
    );
    if (participant) {
      participant.isConnected = false;
      await upsertParticipantInD1(this.env.DB, state.roomId, participant);
      await this.persistState(state);
      this.broadcast('PARTICIPANT_LEFT', state.roomId, {
        participantId: participant.participantId,
        participants: state.participants,
      });
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}

