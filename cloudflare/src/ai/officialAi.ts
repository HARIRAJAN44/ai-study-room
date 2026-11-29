import type { AnswerSubmission, Env, Question, RoomState } from '../types';

export type OfficialAiProvider = 'openai' | 'gemini';

function extractJson(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) {
    return trimmed.slice(first, last + 1);
  }
  return trimmed;
}

export function buildServerQuestionPrompt(
  room: RoomState,
  kind: 'initial' | 'next' | 'followup' = 'next',
  focusTopic?: string
): string {
  const nextNumber = room.currentQuestionNumber + 1;
  const recentQuestions = room.questions
    .slice(-4)
    .map((q) => `Q${q.questionNumber}: ${q.questionText}`)
    .join('\n');

  return [
    `You are the central AI technical interviewer for "${room.name}".`,
    `Topic: ${room.topic}`,
    `Difficulty: ${room.difficulty}`,
    `Mode: ${room.interviewMode}`,
    `Time Limit: ${room.questionTimerSeconds} seconds`,
    recentQuestions ? `\nPrevious Questions (do not repeat):\n${recentQuestions}` : '',
    room.weakTopics.length > 0 ? `\nWeak topics: ${room.weakTopics.join(', ')}` : '',
    `\nGenerate ${kind} Question #${nextNumber}${focusTopic ? ` focusing on ${focusTopic}` : ''}.`,
    `\nRespond ONLY with valid JSON matching:`,
    JSON.stringify({
      type: 'question',
      question_number: nextNumber,
      topic: focusTopic || room.topic,
      difficulty: room.difficulty,
      question: '...',
      expected_concepts: ['...'],
      max_marks: 10,
      time_limit_seconds: room.questionTimerSeconds,
    }),
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildServerEvaluationPrompt(
  room: RoomState,
  question: Question,
  answers: AnswerSubmission[]
): string {
  const participantMap = new Map(
    room.participants.map((p) => [p.participantId, p.displayName])
  );
  const formattedAnswers = answers
    .map(
      (a) =>
        `participant_id: "${a.participantId}" (${participantMap.get(a.participantId) ?? a.participantId})\nanswer: """${a.answerText}"""`
    )
    .join('\n---\n');

  return [
    `You are the central AI evaluator for "${room.name}".`,
    `Evaluate every participant independently using the same 10-mark rubric (Technical correctness 4, Concept understanding 2, Explanation quality 2, Practical example 1, Communication 1).`,
    `Question #${question.questionNumber} (${question.topic}): "${question.questionText}"`,
    `Expected concepts: ${question.expectedConcepts.join(', ') || 'Core technical accuracy'}`,
    `Answers:\n${formattedAnswers}`,
    `\nRespond ONLY with valid JSON matching:`,
    JSON.stringify({
      type: 'evaluation',
      question_number: question.questionNumber,
      results: answers.map((a) => ({
        participant_id: a.participantId,
        score: 0,
        max_score: question.maxMarks,
        correct_points: ['...'],
        mistakes: ['...'],
        improvements: ['...'],
        model_answer: '...',
        feedback: '...',
      })),
      next_question_suggestion: '...',
    }),
  ].join('\n');
}

async function callOpenAiResponses(apiKey: string, prompt: string): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4.1-mini',
      input: prompt,
    }),
  });
  const data = (await res.json()) as {
    output_text?: string;
    output?: Array<{ content?: Array<{ text?: string }> }>;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `OpenAI API error (${res.status})`);
  }
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text;
  }
  const text = data.output?.[0]?.content?.[0]?.text;
  if (!text) {
    throw new Error('OpenAI Responses API returned empty output.');
  }
  return text;
}

async function callGeminiDeveloperApi(apiKey: string, prompt: string): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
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
  if (!text) {
    throw new Error('Gemini Developer API returned empty output.');
  }
  return text;
}

export async function callOfficialAiJson(
  provider: OfficialAiProvider,
  prompt: string,
  env: Env
): Promise<unknown> {
  let rawText: string;
  if (provider === 'openai') {
    if (!env.OPENAI_API_KEY) {
      throw new Error(
        'OPENAI_API_KEY is not configured on the backend. Configure it with Wrangler secrets or use Mode 1 (Existing AI Apps).'
      );
    }
    rawText = await callOpenAiResponses(env.OPENAI_API_KEY, prompt);
  } else {
    if (!env.GEMINI_API_KEY) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the backend. Configure it with Wrangler secrets or use Mode 1 (Existing AI Apps).'
      );
    }
    rawText = await callGeminiDeveloperApi(env.GEMINI_API_KEY, prompt);
  }

  return JSON.parse(extractJson(rawText));
}

