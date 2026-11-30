import type {
  AnswerSubmission,
  DirectAiProvider,
  ParsedEvaluationPayload,
  ParsedQuestionPayload,
  Question,
  RoomState,
} from '../types';
import {
  buildEvaluationPrompt,
  buildQuestionPrompt,
  parseAiEvaluationJson,
  parseAiQuestionJson,
} from './aiPrompts';

export const DIRECT_AI_PROVIDER_INFO: Record<
  DirectAiProvider,
  { label: string; model: string; freeTierNote: string }
> = {
  gemini: {
    label: 'Google Gemini (Free Tier)',
    model: 'gemini-2.5-flash',
    freeTierNote: 'Free API key from aistudio.google.com (no card needed).',
  },
  groq: {
    label: 'Groq (Free & Fast)',
    model: 'llama-3.3-70b-versatile',
    freeTierNote: 'Free API key from console.groq.com.',
  },
  openrouter: {
    label: 'OpenRouter (Free Models)',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    freeTierNote: 'Free :free models from openrouter.ai.',
  },
  openai: {
    label: 'OpenAI',
    model: 'gpt-4.1-mini',
    freeTierNote: 'Requires OpenAI API credits from platform.openai.com.',
  },
};

async function callAiText(
  provider: DirectAiProvider,
  apiKey: string,
  prompt: string
): Promise<string> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Please enter an API key in Settings -> Automatic AI API.');
  }

  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new Error(data.error?.message || `Gemini API error (${res.status})`);
    }
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini returned an empty response.');
    return text;
  }

  const endpointMap: Record<Exclude<DirectAiProvider, 'gemini'>, string> = {
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    openai: 'https://api.openai.com/v1/chat/completions',
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cleanKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/HARIRAJAN44/ai-study-room';
    headers['X-Title'] = 'AI Study Room';
  }

  const res = await fetch(endpointMap[provider], {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: DIRECT_AI_PROVIDER_INFO[provider].model,
      messages: [
        {
          role: 'system',
          content: 'You are a strict JSON-only technical interviewer and evaluator.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
    }),
  });

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `${provider.toUpperCase()} API error (${res.status})`);
  }
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error(`${provider.toUpperCase()} returned an empty response.`);
  return text;
}

export async function generateQuestionDirect(
  provider: DirectAiProvider,
  apiKey: string,
  room: RoomState,
  kind: 'initial' | 'next' | 'followup' = 'next',
  focusTopic?: string
): Promise<ParsedQuestionPayload> {
  const prompt = buildQuestionPrompt(room, kind, focusTopic);
  const raw = await callAiText(provider, apiKey, prompt);
  const parsed = parseAiQuestionJson(raw, room);
  if (!parsed.ok) {
    throw new Error(`AI returned invalid question JSON: ${parsed.error}`);
  }
  return parsed.data;
}

export async function evaluateAnswersDirect(
  provider: DirectAiProvider,
  apiKey: string,
  room: RoomState,
  question: Question,
  answers: AnswerSubmission[]
): Promise<ParsedEvaluationPayload> {
  const prompt = buildEvaluationPrompt(room, question, answers);
  const raw = await callAiText(provider, apiKey, prompt);
  const expectedIds = answers.map((a) => a.participantId);
  const parsed = parseAiEvaluationJson(raw, expectedIds, question.questionNumber);
  if (!parsed.ok) {
    throw new Error(`AI returned invalid evaluation JSON: ${parsed.error}`);
  }
  return parsed.data;
}

