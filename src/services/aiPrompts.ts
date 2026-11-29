import type {
  AnswerSubmission,
  DifficultyLevel,
  ParsedEvaluationPayload,
  ParsedQuestionPayload,
  Question,
  RoomState,
} from '../types';

export function buildQuestionPrompt(
  room: RoomState,
  kind: 'initial' | 'next' | 'followup' = 'initial',
  focusTopic?: string
): string {
  const nextNumber = room.currentQuestionNumber + 1;
  const recentQuestions = room.questions
    .slice(-4)
    .map((q) => `Q${q.questionNumber}: ${q.questionText}`)
    .join('\n');

  const weakSummary =
    room.weakTopics.length > 0
      ? `Weak topics observed so far: ${room.weakTopics.join(', ')}.`
      : '';

  const directive =
    kind === 'initial'
      ? `Generate Question #${nextNumber} to start this ${room.interviewMode.replace('_', ' ')} interview.`
      : kind === 'followup'
        ? `Generate Follow-up Question #${nextNumber} targeting: ${focusTopic || room.weakTopics[0] || room.topic}.`
        : `Generate Next Question #${nextNumber} progressing naturally from previous questions${focusTopic ? ` (suggested focus: ${focusTopic})` : ''}.`;

  return [
    `You are the central AI technical interviewer for "${room.name}".`,
    `Topic: ${room.topic}`,
    `Difficulty: ${room.difficulty}`,
    `Mode: ${room.interviewMode}`,
    `Time Limit: ${room.questionTimerSeconds} seconds`,
    recentQuestions ? `\nPrevious Questions (do not repeat):\n${recentQuestions}` : '',
    weakSummary ? `\n${weakSummary}` : '',
    `\n${directive}`,
    `\nRespond ONLY with valid JSON (no extra prose outside JSON) matching this exact schema:`,
    JSON.stringify(
      {
        type: 'question',
        question_number: nextNumber,
        topic: focusTopic || room.topic,
        difficulty: room.difficulty,
        question: 'Your clear, concise interview question here.',
        expected_concepts: ['Concept 1', 'Concept 2', 'Concept 3'],
        max_marks: 10,
        time_limit_seconds: room.questionTimerSeconds,
      },
      null,
      2
    ),
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildEvaluationPrompt(
  room: RoomState,
  question: Question,
  answers: AnswerSubmission[]
): string {
  const participantMap = new Map(
    room.participants.map((p) => [p.participantId, p.displayName])
  );

  const formattedAnswers = answers
    .map((a) => {
      const name = participantMap.get(a.participantId) ?? a.participantId;
      return [
        `---`,
        `participant_id: "${a.participantId}" (${name})`,
        `answer: """${a.answerText}"""`,
      ].join('\n');
    })
    .join('\n');

  const expectedList =
    question.expectedConcepts.length > 0
      ? question.expectedConcepts.join(', ')
      : 'Core technical accuracy, depth, and practical clarity';

  return [
    `You are the central AI evaluator for "${room.name}".`,
    `Evaluate EVERY participant's answer independently using the exact same rubric.`,
    `\nQuestion #${question.questionNumber} (${question.topic} | ${question.difficulty}):`,
    `"${question.questionText}"`,
    `Expected concepts: ${expectedList}`,
    `Maximum score: ${question.maxMarks}`,
    `\nMarking Rubric (Total ${question.maxMarks} marks):`,
    `1. Technical correctness: 4 marks`,
    `2. Concept understanding: 2 marks`,
    `3. Explanation quality: 2 marks`,
    `4. Practical example: 1 mark`,
    `5. Communication and clarity: 1 mark`,
    `\nParticipant Answers:`,
    formattedAnswers,
    `\nRespond ONLY with valid JSON matching this exact schema (include one result object for EVERY participant_id listed above):`,
    JSON.stringify(
      {
        type: 'evaluation',
        question_number: question.questionNumber,
        results: answers.map((a) => ({
          participant_id: a.participantId,
          score: 0,
          max_score: question.maxMarks,
          correct_points: ['...'],
          mistakes: ['...'],
          improvements: ['...'],
          model_answer: 'Concise model answer...',
          feedback: 'Constructive feedback...',
        })),
        next_question_suggestion: 'Suggested next subtopic',
      },
      null,
      2
    ),
  ].join('\n');
}

export function buildOperatorHandoverPrompt(room: RoomState): string {
  const contextPayload = {
    room_id: room.roomId,
    topic: room.topic,
    difficulty: room.difficulty,
    current_question: room.currentQuestionNumber,
    completed_questions: room.evaluations.length,
    active_operator: room.activeOperatorId,
    participants: room.participants.map((p) => ({
      participant_id: p.participantId,
      display_name: p.displayName,
    })),
    questions_asked: room.questions.map((q) => ({
      question_number: q.questionNumber,
      topic: q.topic,
      question: q.questionText,
    })),
    leaderboard: room.leaderboard.map((l) => ({
      participant_id: l.participantId,
      display_name: l.displayName,
      total_marks: l.totalMarks,
      rank: l.rank,
    })),
    weak_topics: room.weakTopics,
    next_action:
      room.status === 'evaluating' ? 'evaluate_answers' : 'generate_next_question',
  };

  return [
    `You are taking over as the central AI interviewer for an ongoing AI Study Room session.`,
    `Do NOT restart the interview. Continue seamlessly from Question #${room.currentQuestionNumber}.`,
    `\nSaved Session Context:`,
    JSON.stringify(contextPayload, null, 2),
    `\nAcknowledge readiness and wait for the next question or evaluation prompt.`,
  ].join('\n');
}

export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; hint: string };

const VALID_DIFFICULTIES: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced'];

export function parseAiQuestionJson(
  rawText: string,
  fallbackRoom: RoomState
): ParseResult<ParsedQuestionPayload> {
  if (!rawText.trim()) {
    return {
      ok: false,
      error: 'Input is empty.',
      hint: 'Copy the JSON response from ChatGPT or Gemini and paste it here.',
    };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(extractJsonString(rawText)) as Record<string, unknown>;
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse'}`,
      hint: 'Ensure the AI response contains a complete JSON object starting with { and ending with }.',
    };
  }

  if (parsed.type && parsed.type !== 'question') {
    return {
      ok: false,
      error: `Expected "type": "question", but received "${String(parsed.type)}".`,
      hint: 'Use the Question prompt, not the Evaluation prompt.',
    };
  }

  const questionText =
    typeof parsed.question === 'string' ? parsed.question.trim() : '';
  if (questionText.length < 5) {
    return {
      ok: false,
      error: 'Missing or too-short "question" field.',
      hint: 'The JSON must include "question": "Your question text...".',
    };
  }

  const questionNumber = Number(
    parsed.question_number ?? fallbackRoom.currentQuestionNumber + 1
  );
  if (!Number.isInteger(questionNumber) || questionNumber < 1) {
    return {
      ok: false,
      error: '"question_number" must be a positive integer.',
      hint: `Set "question_number": ${fallbackRoom.currentQuestionNumber + 1}.`,
    };
  }

  const difficulty = VALID_DIFFICULTIES.includes(parsed.difficulty as DifficultyLevel)
    ? (parsed.difficulty as DifficultyLevel)
    : fallbackRoom.difficulty;

  const topic =
    typeof parsed.topic === 'string' && parsed.topic.trim().length >= 2
      ? parsed.topic.trim()
      : fallbackRoom.topic;

  const maxMarks = Number(parsed.max_marks ?? 10);
  const timeLimitSeconds = Number(
    parsed.time_limit_seconds ?? fallbackRoom.questionTimerSeconds
  );
  const expectedConcepts = Array.isArray(parsed.expected_concepts)
    ? parsed.expected_concepts.filter((c): c is string => typeof c === 'string')
    : [];

  return {
    ok: true,
    data: {
      type: 'question',
      question_number: questionNumber,
      topic,
      difficulty,
      question: questionText,
      expected_concepts: expectedConcepts,
      max_marks: Number.isFinite(maxMarks) && maxMarks > 0 ? maxMarks : 10,
      time_limit_seconds:
        Number.isInteger(timeLimitSeconds) && timeLimitSeconds >= 30
          ? timeLimitSeconds
          : fallbackRoom.questionTimerSeconds,
    },
  };
}

export function parseAiEvaluationJson(
  rawText: string,
  expectedParticipantIds: string[],
  expectedQuestionNumber: number
): ParseResult<ParsedEvaluationPayload> {
  if (!rawText.trim()) {
    return {
      ok: false,
      error: 'Evaluation input is empty.',
      hint: 'Paste the JSON evaluation returned by ChatGPT or Gemini.',
    };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(extractJsonString(rawText)) as Record<string, unknown>;
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse'}`,
      hint: 'Make sure the full JSON object from { to } was copied.',
    };
  }

  if (parsed.type && parsed.type !== 'evaluation') {
    return {
      ok: false,
      error: `Expected "type": "evaluation", got "${String(parsed.type)}".`,
      hint: 'Paste the evaluation JSON, not a question JSON.',
    };
  }

  if (!Array.isArray(parsed.results) || parsed.results.length === 0) {
    return {
      ok: false,
      error: 'Missing "results" array in evaluation JSON.',
      hint: 'The JSON must include "results": [ { "participant_id": "...", "score": ... } ].',
    };
  }

  const normalizedResults: ParsedEvaluationPayload['results'] = [];
  const seenIds = new Set<string>();

  for (const item of parsed.results) {
    if (!item || typeof item !== 'object') {
      return {
        ok: false,
        error: 'Each item in "results" must be an object.',
        hint: 'Check the JSON structure inside "results".',
      };
    }
    const r = item as Record<string, unknown>;
    const participantId = typeof r.participant_id === 'string' ? r.participant_id.trim() : '';
    const score = Number(r.score);
    const maxScore = Number(r.max_score ?? 10);

    if (!participantId) {
      return {
        ok: false,
        error: 'An evaluation entry is missing "participant_id".',
        hint: 'Every result must specify the exact participant_id.',
      };
    }
    if (seenIds.has(participantId)) {
      return {
        ok: false,
        error: `Duplicate evaluation entry for "${participantId}".`,
        hint: 'Each participant must appear only once in "results".',
      };
    }
    if (!Number.isFinite(score) || score < 0 || score > maxScore) {
      return {
        ok: false,
        error: `Invalid score (${String(r.score)}) for "${participantId}".`,
        hint: `Score must be between 0 and ${maxScore}.`,
      };
    }

    seenIds.add(participantId);
    normalizedResults.push({
      participant_id: participantId,
      score,
      max_score: maxScore,
      correct_points: Array.isArray(r.correct_points)
        ? r.correct_points.filter((x): x is string => typeof x === 'string')
        : [],
      mistakes: Array.isArray(r.mistakes)
        ? r.mistakes.filter((x): x is string => typeof x === 'string')
        : [],
      improvements: Array.isArray(r.improvements)
        ? r.improvements.filter((x): x is string => typeof x === 'string')
        : [],
      model_answer: typeof r.model_answer === 'string' ? r.model_answer : '',
      feedback: typeof r.feedback === 'string' ? r.feedback : '',
    });
  }

  const missing = expectedParticipantIds.filter((id) => !seenIds.has(id));
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Missing evaluation for participant(s): ${missing.join(', ')}.`,
      hint: 'Every submitted participant must have an evaluation before publishing.',
    };
  }

  return {
    ok: true,
    data: {
      type: 'evaluation',
      question_number: Number(parsed.question_number ?? expectedQuestionNumber),
      results: normalizedResults,
      next_question_suggestion:
        typeof parsed.next_question_suggestion === 'string'
          ? parsed.next_question_suggestion
          : undefined,
    },
  };
}

export function exportSessionAsJson(room: RoomState): string {
  return JSON.stringify(room, null, 2);
}

export function exportSessionAsText(room: RoomState): string {
  const lines: string[] = [
    `AI STUDY ROOM - SESSION REPORT`,
    `Room: ${room.name} (${room.roomId})`,
    `Topic: ${room.topic} | Difficulty: ${room.difficulty} | Mode: ${room.interviewMode}`,
    `Questions Completed: ${room.evaluations.length}/${room.questions.length}`,
    ``,
    `--- LEADERBOARD ---`,
  ];

  for (const entry of room.leaderboard) {
    lines.push(
      `#${entry.rank} ${entry.displayName} (${entry.participantId}): ${entry.totalMarks}/${entry.maxPossibleMarks} (Avg: ${entry.averageScore})`
    );
  }

  if (room.weakTopics.length > 0) {
    lines.push('', `Weak Topics: ${room.weakTopics.join(', ')}`);
  }

  lines.push('', `--- QUESTIONS & EVALUATIONS ---`);
  for (const q of room.questions) {
    lines.push(``, `Q${q.questionNumber} [${q.topic}]: ${q.questionText}`);
    const ev = room.evaluations.find((e) => e.questionId === q.questionId);
    if (ev) {
      for (const r of ev.results) {
        lines.push(`  - ${r.participantId}: ${r.score}/${r.maxScore} — ${r.feedback}`);
      }
    }
  }

  return lines.join('\n');
}

