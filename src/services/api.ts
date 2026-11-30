import { CANDIDATE_LIVE_URLS } from '../config/backend';
import type {
  AiProvider,
  ConnectionMode,
  DifficultyLevel,
  InterviewMode,
  ParsedEvaluationPayload,
  ParsedQuestionPayload,
  RoomState,
} from '../types';
import { localDevEngine } from './localDevEngine';

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${cleanBase}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      `Network error connecting to ${cleanBase}. Check your backend URL or switch to Local Dev Mode in Settings.`
    );
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const roomApi = {
  async createRoom(
    mode: ConnectionMode,
    baseUrl: string,
    input: {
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
    }
  ): Promise<{ roomId: string; passkey: string; token: string; state: RoomState }> {
    if (mode === 'local_dev') {
      return localDevEngine.createRoom(input);
    }
    return requestJson(baseUrl, '/api/rooms', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async joinRoom(
    mode: ConnectionMode,
    baseUrl: string,
    input: {
      roomId: string;
      passkey: string;
      participant: {
        participantId: string;
        displayName: string;
        avatar: string;
        aiProvider: AiProvider;
      };
    }
  ): Promise<{ roomId: string; token: string; state: RoomState }> {
    if (mode === 'local_dev') {
      return localDevEngine.joinRoom(input);
    }
    return requestJson(baseUrl, '/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getRoom(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string
  ): Promise<{ state: RoomState }> {
    if (mode === 'local_dev') {
      return { state: localDevEngine.getRoom(roomId) };
    }
    return requestJson(baseUrl, `/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'GET',
      token,
    });
  },

  async startSession(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string
  ): Promise<{ state: RoomState }> {
    if (mode === 'local_dev') {
      return { state: localDevEngine.startSession(roomId) };
    }
    return requestJson(baseUrl, `/api/rooms/${encodeURIComponent(roomId)}/start`, {
      method: 'POST',
      token,
      body: JSON.stringify({}),
    });
  },

  async publishQuestion(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    participantId: string,
    payload: ParsedQuestionPayload
  ): Promise<{ state?: RoomState }> {
    if (mode === 'local_dev') {
      return { state: localDevEngine.publishQuestion(roomId, participantId, payload) };
    }
    return requestJson(baseUrl, `/api/rooms/${encodeURIComponent(roomId)}/question`, {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  async submitAnswer(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    participantId: string,
    questionId: string,
    answerText: string
  ): Promise<{ state?: RoomState }> {
    if (mode === 'local_dev') {
      return {
        state: localDevEngine.submitAnswer(roomId, participantId, questionId, answerText),
      };
    }
    return requestJson(baseUrl, `/api/rooms/${encodeURIComponent(roomId)}/answer`, {
      method: 'POST',
      token,
      body: JSON.stringify({ questionId, answerText }),
    });
  },

  async publishEvaluation(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    participantId: string,
    questionId: string,
    payload: ParsedEvaluationPayload
  ): Promise<{ state?: RoomState }> {
    if (mode === 'local_dev') {
      return {
        state: localDevEngine.publishEvaluation(roomId, participantId, questionId, payload),
      };
    }
    return requestJson(baseUrl, `/api/rooms/${encodeURIComponent(roomId)}/evaluation`, {
      method: 'POST',
      token,
      body: JSON.stringify({
        questionId,
        question_number: payload.question_number,
        results: payload.results,
        next_question_suggestion: payload.next_question_suggestion,
      }),
    });
  },

  async transferOperator(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    toParticipantId: string
  ): Promise<{ state?: RoomState }> {
    if (mode === 'local_dev') {
      return { state: localDevEngine.transferOperator(roomId, toParticipantId) };
    }
    return requestJson(
      baseUrl,
      `/api/rooms/${encodeURIComponent(roomId)}/operator/transfer`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ toParticipantId }),
      }
    );
  },

  async respondOperatorTransfer(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    accept: boolean
  ): Promise<{ state?: RoomState }> {
    if (mode === 'local_dev') {
      return { state: localDevEngine.getRoom(roomId) };
    }
    return requestJson(
      baseUrl,
      `/api/rooms/${encodeURIComponent(roomId)}/operator/respond`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ accept }),
      }
    );
  },

  async updateRoomSettings(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    settings: {
      isLocked?: boolean;
      allowLateSubmissions?: boolean;
      revealAnswersEarly?: boolean;
      removeParticipantId?: string;
    }
  ): Promise<{ state: RoomState }> {
    if (mode === 'local_dev') {
      return { state: localDevEngine.updateSettings(roomId, settings) };
    }
    return requestJson(baseUrl, `/api/rooms/${encodeURIComponent(roomId)}/settings`, {
      method: 'POST',
      token,
      body: JSON.stringify(settings),
    });
  },

  async getAiCapabilities(
    mode: ConnectionMode,
    baseUrl: string
  ): Promise<{ openai: boolean; gemini: boolean }> {
    if (mode === 'local_dev') {
      return { openai: false, gemini: false };
    }
    return requestJson(baseUrl, '/api/ai/capabilities', { method: 'GET' });
  },

  async generateQuestionOfficial(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    provider: 'openai' | 'gemini',
    kind: 'initial' | 'next' | 'followup'
  ): Promise<{ ok: boolean; question?: RoomState['questions'][number] }> {
    if (mode === 'local_dev') {
      throw new Error(
        'Mode 2 (Official AI API) requires Cloudflare Live mode with OPENAI_API_KEY or GEMINI_API_KEY configured on the backend.'
      );
    }
    return requestJson(
      baseUrl,
      `/api/rooms/${encodeURIComponent(roomId)}/ai/generate-question`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ provider, kind }),
      }
    );
  },

  async evaluateOfficial(
    mode: ConnectionMode,
    baseUrl: string,
    roomId: string,
    token: string,
    provider: 'openai' | 'gemini',
    questionId: string
  ): Promise<{ ok: boolean }> {
    if (mode === 'local_dev') {
      throw new Error(
        'Mode 2 (Official AI API) requires Cloudflare Live mode with OPENAI_API_KEY or GEMINI_API_KEY configured on the backend.'
      );
    }
    return requestJson(
      baseUrl,
      `/api/rooms/${encodeURIComponent(roomId)}/ai/evaluate`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ provider, questionId }),
      }
    );
  },

  async checkHealth(baseUrl: string, timeoutMs = 2500): Promise<boolean> {
    const cleanBase = baseUrl.trim().replace(/\/+$/, '');
    if (!cleanBase) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${cleanBase}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) return false;
      const data = (await res.json().catch(() => ({}))) as { status?: string };
      return data.status === 'ok';
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  },

  async autoDetectLiveBackend(preferredUrl?: string): Promise<string | null> {
    const candidates = Array.from(
      new Set([
        ...(preferredUrl?.trim() ? [preferredUrl.trim()] : []),
        ...CANDIDATE_LIVE_URLS,
      ])
    );
    for (const url of candidates) {
      if (await this.checkHealth(url)) {
        return url;
      }
    }
    return null;
  },
};

