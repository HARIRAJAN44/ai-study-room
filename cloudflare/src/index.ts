import {
  buildServerEvaluationPrompt,
  buildServerQuestionPrompt,
  callOfficialAiJson,
  type OfficialAiProvider,
} from './ai/officialAi';
import {
  generatePasskey,
  generateRoomId,
  generateSalt,
  hashPasskey,
  signSessionToken,
  verifyPasskey,
  verifySessionToken,
} from './auth/crypto';
import { getRoomAuthRow, insertRoomInD1, upsertParticipantInD1 } from './database/d1';
import { RoomDurableObject } from './rooms/RoomDurableObject';
import type { Env, Participant, RoomState, TokenClaims } from './types';
import { validateCreateRoomInput, validateJoinRoomInput } from './validation/schemas';

export { RoomDurableObject };

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function authenticateRequest(
  request: Request,
  roomId: string,
  env: Env
): Promise<TokenClaims | null> {
  const authHeader = request.headers.get('Authorization');
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const url = new URL(request.url);
    token = url.searchParams.get('token') ?? '';
  }
  if (!token) {
    return null;
  }
  const claims = await verifySessionToken(token, env.TOKEN_SECRET);
  if (!claims || claims.roomId !== roomId) {
    return null;
  }
  return claims;
}

function getRoomStub(env: Env, roomId: string): DurableObjectStub {
  const id = env.ROOM_DO.idFromName(roomId);
  return env.ROOM_DO.get(id);
}

async function forwardToRoom(
  env: Env,
  roomId: string,
  participantId: string,
  internalPath: string,
  method: string,
  body?: unknown
): Promise<Response> {
  const stub = getRoomStub(env, roomId);
  const res = await stub.fetch(`https://room.internal${internalPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Room-Id': roomId,
      'X-Participant-Id': participantId,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return withCors(res);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === '/health' && request.method === 'GET') {
        return withCors(
          Response.json({
            status: 'ok',
            service: 'ai-study-room-backend',
            environment: env.ENVIRONMENT ?? 'development',
            timestamp: Date.now(),
          })
        );
      }

      if (path === '/api/ai/capabilities' && request.method === 'GET') {
        return withCors(
          Response.json({
            openai: Boolean(env.OPENAI_API_KEY),
            gemini: Boolean(env.GEMINI_API_KEY),
          })
        );
      }

      if (path === '/api/rooms' && request.method === 'POST') {
        const body = await request.json();
        const parsed = validateCreateRoomInput(body);
        if (!parsed.ok) {
          return withCors(Response.json({ error: parsed.error }, { status: 400 }));
        }

        const roomId = generateRoomId();
        const plainPasskey = (parsed.data.passkey || generatePasskey()).toUpperCase();
        const salt = generateSalt();
        const passkeyHash = await hashPasskey(plainPasskey, salt);
        const now = Date.now();

        const owner: Participant = {
          participantId: parsed.data.owner.participantId,
          displayName: parsed.data.owner.displayName,
          avatar: parsed.data.owner.avatar,
          role: 'owner',
          isOperator: true,
          aiProvider: parsed.data.owner.aiProvider,
          isReady: true,
          isConnected: true,
          answerStatus: 'not_started',
          joinedAt: now,
        };

        const initialState: RoomState = {
          roomId,
          sessionId: `sess_${roomId}_${now}`,
          name: parsed.data.name,
          topic: parsed.data.topic,
          difficulty: parsed.data.difficulty,
          maxParticipants: parsed.data.maxParticipants,
          questionTimerSeconds: parsed.data.questionTimerSeconds,
          interviewMode: parsed.data.interviewMode,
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

        await insertRoomInD1(env.DB, initialState, passkeyHash, salt);
        await upsertParticipantInD1(env.DB, roomId, owner);

        const stub = getRoomStub(env, roomId);
        await stub.fetch('https://room.internal/internal/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(initialState),
        });

        const token = await signSessionToken(
          { participantId: owner.participantId, roomId },
          env.TOKEN_SECRET
        );

        return withCors(
          Response.json(
            {
              roomId,
              passkey: plainPasskey,
              token,
              state: initialState,
            },
            { status: 201 }
          )
        );
      }

      if (path === '/api/rooms/join' && request.method === 'POST') {
        const body = await request.json();
        const parsed = validateJoinRoomInput(body);
        if (!parsed.ok) {
          return withCors(Response.json({ error: parsed.error }, { status: 400 }));
        }

        const authRow = await getRoomAuthRow(env.DB, parsed.data.roomId);
        if (!authRow) {
          return withCors(Response.json({ error: 'Room not found.' }, { status: 404 }));
        }

        const validPasskey = await verifyPasskey(
          parsed.data.passkey,
          authRow.passkey_salt,
          authRow.passkey_hash
        );
        if (!validPasskey) {
          return withCors(Response.json({ error: 'Invalid room passkey.' }, { status: 401 }));
        }

        const stub = getRoomStub(env, parsed.data.roomId);
        const joinRes = await stub.fetch('https://room.internal/internal/join', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Room-Id': parsed.data.roomId,
            'X-Participant-Id': parsed.data.participant.participantId,
          },
          body: JSON.stringify(parsed.data.participant),
        });

        if (!joinRes.ok) {
          return withCors(joinRes);
        }

        const data = (await joinRes.json()) as { state: RoomState };
        const token = await signSessionToken(
          {
            participantId: parsed.data.participant.participantId,
            roomId: parsed.data.roomId,
          },
          env.TOKEN_SECRET
        );

        return withCors(
          Response.json({
            roomId: parsed.data.roomId,
            token,
            state: data.state,
          })
        );
      }

      const roomMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)(\/.*)?$/);
      if (!roomMatch) {
        return withCors(Response.json({ error: 'Not found.' }, { status: 404 }));
      }

      const roomId = roomMatch[1].toUpperCase();
      const subPath = roomMatch[2] ?? '';

      if (subPath === '/ws' && request.headers.get('Upgrade') === 'websocket') {
        const claims = await authenticateRequest(request, roomId, env);
        if (!claims) {
          return withCors(Response.json({ error: 'Unauthorized WebSocket connection.' }, { status: 401 }));
        }
        const stub = getRoomStub(env, roomId);
        const headers = new Headers(request.headers);
        headers.set('X-Room-Id', roomId);
        headers.set('X-Participant-Id', claims.participantId);
        return stub.fetch('https://room.internal/ws', {
          headers,
        });
      }

      const claims = await authenticateRequest(request, roomId, env);
      if (!claims) {
        return withCors(Response.json({ error: 'Unauthorized.' }, { status: 401 }));
      }

      if (subPath === '' && request.method === 'GET') {
        return forwardToRoom(env, roomId, claims.participantId, '/internal/state', 'GET');
      }
      if (subPath === '/start' && request.method === 'POST') {
        return forwardToRoom(env, roomId, claims.participantId, '/internal/start', 'POST', {});
      }
      if (subPath === '/question' && request.method === 'POST') {
        const body = await request.json();
        return forwardToRoom(env, roomId, claims.participantId, '/internal/question', 'POST', body);
      }
      if (subPath === '/answer' && request.method === 'POST') {
        const body = await request.json();
        return forwardToRoom(env, roomId, claims.participantId, '/internal/answer', 'POST', body);
      }
      if (subPath === '/evaluation' && request.method === 'POST') {
        const body = await request.json();
        return forwardToRoom(env, roomId, claims.participantId, '/internal/evaluation', 'POST', body);
      }
      if (subPath === '/operator/transfer' && request.method === 'POST') {
        const body = await request.json();
        return forwardToRoom(env, roomId, claims.participantId, '/internal/operator/transfer', 'POST', body);
      }
      if (subPath === '/operator/respond' && request.method === 'POST') {
        const body = await request.json();
        return forwardToRoom(env, roomId, claims.participantId, '/internal/operator/respond', 'POST', body);
      }
      if (subPath === '/settings' && request.method === 'POST') {
        const body = await request.json();
        return forwardToRoom(env, roomId, claims.participantId, '/internal/settings', 'POST', body);
      }
      if (subPath === '/ai/generate-question' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
          provider?: OfficialAiProvider;
          kind?: 'initial' | 'next' | 'followup';
          focusTopic?: string;
        };
        const provider: OfficialAiProvider =
          body.provider === 'gemini' ? 'gemini' : 'openai';
        const stateRes = await forwardToRoom(
          env,
          roomId,
          claims.participantId,
          '/internal/state',
          'GET'
        );
        if (!stateRes.ok) return stateRes;
        const { state } = (await stateRes.json()) as { state: RoomState };
        if (state.activeOperatorId !== claims.participantId) {
          return withCors(
            Response.json(
              { error: 'Only the active AI operator can generate questions.' },
              { status: 403 }
            )
          );
        }
        const prompt = buildServerQuestionPrompt(
          state,
          body.kind ?? (state.questions.length === 0 ? 'initial' : 'next'),
          body.focusTopic
        );
        const generatedJson = await callOfficialAiJson(provider, prompt, env);
        return forwardToRoom(
          env,
          roomId,
          claims.participantId,
          '/internal/question',
          'POST',
          generatedJson
        );
      }
      if (subPath === '/ai/evaluate' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as {
          provider?: OfficialAiProvider;
          questionId?: string;
        };
        const provider: OfficialAiProvider =
          body.provider === 'gemini' ? 'gemini' : 'openai';
        const stateRes = await forwardToRoom(
          env,
          roomId,
          claims.participantId,
          '/internal/state',
          'GET'
        );
        if (!stateRes.ok) return stateRes;
        const { state } = (await stateRes.json()) as { state: RoomState };
        if (state.activeOperatorId !== claims.participantId) {
          return withCors(
            Response.json(
              { error: 'Only the active AI operator can run evaluation.' },
              { status: 403 }
            )
          );
        }
        const targetQuestion =
          state.questions.find((q) => q.questionId === body.questionId) ??
          state.questions.find((q) => q.questionNumber === state.currentQuestionNumber);
        if (!targetQuestion) {
          return withCors(
            Response.json({ error: 'No active question to evaluate.' }, { status: 404 })
          );
        }
        const answers = state.answers.filter(
          (a) => a.questionId === targetQuestion.questionId
        );
        if (answers.length === 0) {
          return withCors(
            Response.json({ error: 'No submitted answers to evaluate.' }, { status: 400 })
          );
        }
        const prompt = buildServerEvaluationPrompt(state, targetQuestion, answers);
        const generatedEval = (await callOfficialAiJson(provider, prompt, env)) as Record<
          string,
          unknown
        >;
        return forwardToRoom(
          env,
          roomId,
          claims.participantId,
          '/internal/evaluation',
          'POST',
          {
            ...generatedEval,
            questionId: targetQuestion.questionId,
          }
        );
      }
      if (subPath === '/history' && request.method === 'GET') {
        const res = await forwardToRoom(env, roomId, claims.participantId, '/internal/state', 'GET');
        if (!res.ok) return res;
        const { state } = (await res.json()) as { state: RoomState };
        return withCors(
          Response.json({
            roomId: state.roomId,
            topic: state.topic,
            questions: state.questions,
            answers: state.answers,
            evaluations: state.evaluations,
          })
        );
      }
      if (subPath === '/leaderboard' && request.method === 'GET') {
        const res = await forwardToRoom(env, roomId, claims.participantId, '/internal/state', 'GET');
        if (!res.ok) return res;
        const { state } = (await res.json()) as { state: RoomState };
        return withCors(
          Response.json({
            roomId: state.roomId,
            leaderboard: state.leaderboard,
            weakTopics: state.weakTopics,
          })
        );
      }

      return withCors(Response.json({ error: 'Not found.' }, { status: 404 }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      return withCors(Response.json({ error: message }, { status: 500 }));
    }
  },
};

