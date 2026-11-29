import { describe, expect, it } from 'vitest';
import {
  generateSalt,
  hashPasskey,
  signSessionToken,
  verifyPasskey,
  verifySessionToken,
} from '../auth/crypto';
import { computeLeaderboard } from '../rooms/leaderboard';
import type { Participant, Question, QuestionEvaluation } from '../types';
import {
  validateCreateRoomInput,
  validateEvaluationInput,
  validatePublishQuestionInput,
} from '../validation/schemas';

describe('Crypto & Auth', () => {
  it('hashes and verifies passkeys without storing plaintext', async () => {
    const salt = generateSalt();
    const hash = await hashPasskey('SECRET99', salt);
    expect(hash).not.toContain('SECRET99');
    expect(await verifyPasskey('SECRET99', salt, hash)).toBe(true);
    expect(await verifyPasskey('WRONGKEY', salt, hash)).toBe(false);
  });

  it('signs and verifies session tokens', async () => {
    const token = await signSessionToken(
      { participantId: 'USER_A', roomId: 'ROOM12' },
      'test-secret'
    );
    const claims = await verifySessionToken(token, 'test-secret');
    expect(claims?.participantId).toBe('USER_A');
    expect(claims?.roomId).toBe('ROOM12');
    expect(await verifySessionToken(token, 'wrong-secret')).toBeNull();
  });
});

describe('Input Validation', () => {
  it('validates create room input', () => {
    const valid = validateCreateRoomInput({
      name: 'Django Deep Dive',
      topic: 'Django ORM',
      difficulty: 'intermediate',
      maxParticipants: 4,
      questionTimerSeconds: 180,
      interviewMode: 'technical',
      owner: {
        participantId: 'u_123',
        displayName: 'Alice',
        avatar: '👩‍💻',
        aiProvider: 'chatgpt',
      },
    });
    expect(valid.ok).toBe(true);

    const invalid = validateCreateRoomInput({
      name: 'A',
      topic: 'Django',
      difficulty: 'impossible',
    });
    expect(invalid.ok).toBe(false);
  });

  it('validates question JSON and evaluation JSON', () => {
    const q = validatePublishQuestionInput({
      type: 'question',
      question_number: 1,
      topic: 'Django ORM',
      difficulty: 'beginner',
      question: 'What is Django ORM and why is it useful?',
      max_marks: 10,
      time_limit_seconds: 180,
    });
    expect(q.ok).toBe(true);

    const ev = validateEvaluationInput({
      questionId: 'q_1',
      question_number: 1,
      results: [
        {
          participant_id: 'USER_A',
          score: 8,
          max_score: 10,
          correct_points: ['Explained ORM mapping'],
          mistakes: ['Missed QuerySet laziness'],
          improvements: ['Mention select_related'],
          model_answer: 'Django ORM maps Python classes to DB tables.',
          feedback: 'Strong answer.',
        },
      ],
      next_question_suggestion: 'Django QuerySets',
    });
    expect(ev.ok).toBe(true);
  });
});

describe('Leaderboard Calculation', () => {
  it('computes ranks, averages, and weak topics accurately', () => {
    const participants: Participant[] = [
      {
        participantId: 'USER_A',
        displayName: 'Alice',
        avatar: '👩‍💻',
        role: 'owner',
        isOperator: true,
        aiProvider: 'chatgpt',
        isReady: true,
        isConnected: true,
        answerStatus: 'submitted',
        joinedAt: 1,
      },
      {
        participantId: 'USER_B',
        displayName: 'Bob',
        avatar: '🧑‍💻',
        role: 'member',
        isOperator: false,
        aiProvider: 'gemini',
        isReady: true,
        isConnected: true,
        answerStatus: 'submitted',
        joinedAt: 2,
      },
    ];

    const questions: Question[] = [
      {
        questionId: 'q1',
        sessionId: 's1',
        roomId: 'R1',
        questionNumber: 1,
        topic: 'Django ORM',
        difficulty: 'beginner',
        questionText: 'Explain Django ORM.',
        expectedConcepts: [],
        maxMarks: 10,
        timeLimitSeconds: 180,
        publishedBy: 'USER_A',
        publishedAt: 10,
        deadlineAt: 190,
      },
    ];

    const evaluations: QuestionEvaluation[] = [
      {
        evaluationId: 'e1',
        roomId: 'R1',
        questionId: 'q1',
        questionNumber: 1,
        approvedBy: 'USER_A',
        publishedAt: 200,
        results: [
          {
            participantId: 'USER_A',
            score: 9,
            maxScore: 10,
            correctPoints: ['Clear'],
            mistakes: [],
            improvements: [],
            modelAnswer: '...',
            feedback: 'Great',
          },
          {
            participantId: 'USER_B',
            score: 4,
            maxScore: 10,
            correctPoints: [],
            mistakes: ['Incomplete'],
            improvements: ['Study models'],
            modelAnswer: '...',
            feedback: 'Needs work',
          },
        ],
      },
    ];

    const { leaderboard, weakTopics } = computeLeaderboard(
      participants,
      questions,
      evaluations
    );
    expect(leaderboard[0].participantId).toBe('USER_A');
    expect(leaderboard[0].rank).toBe(1);
    expect(leaderboard[1].participantId).toBe('USER_B');
    expect(leaderboard[1].rank).toBe(2);
    expect(weakTopics).toContain('Django ORM');
  });
});

