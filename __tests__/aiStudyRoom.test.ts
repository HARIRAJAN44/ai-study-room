import {
  buildEvaluationPrompt,
  buildOperatorHandoverPrompt,
  buildQuestionPrompt,
  parseAiEvaluationJson,
  parseAiQuestionJson,
} from '../src/services/aiPrompts';
import { localDevEngine } from '../src/services/localDevEngine';

describe('AI Prompt Generation & JSON Parsing', () => {
  it('generates central question, evaluation, and handover prompts', () => {
    const created = localDevEngine.createRoom({
      name: 'Django Squad',
      topic: 'Django Backend Development',
      difficulty: 'beginner',
      maxParticipants: 4,
      questionTimerSeconds: 180,
      interviewMode: 'technical',
      owner: {
        participantId: 'USER_A',
        displayName: 'Alice',
        avatar: '👩‍💻',
        aiProvider: 'chatgpt',
      },
    });

    const qPrompt = buildQuestionPrompt(created.state, 'initial');
    expect(qPrompt).toContain('Django Backend Development');
    expect(qPrompt).toContain('"type": "question"');

    const parsedQ = parseAiQuestionJson(
      '```json\n{"type":"question","question_number":1,"topic":"Django ORM","difficulty":"beginner","question":"What is Django ORM and why is it useful?","expected_concepts":["ORM","QuerySet"],"max_marks":10,"time_limit_seconds":180}\n```',
      created.state
    );
    expect(parsedQ.ok).toBe(true);
    if (!parsedQ.ok) return;

    const afterQ = localDevEngine.publishQuestion(created.roomId, 'USER_A', parsedQ.data);
    const question = afterQ.questions[0];

    localDevEngine.addLocalTestPeer(created.roomId, 'Bob');
    const peerId = localDevEngine.getRoom(created.roomId).participants[1].participantId;

    localDevEngine.submitAnswer(created.roomId, 'USER_A', question.questionId, 'ORM maps models to tables.');
    const afterAnswers = localDevEngine.submitAnswer(
      created.roomId,
      peerId,
      question.questionId,
      'ORM lets Python talk to SQL.'
    );

    const evalPrompt = buildEvaluationPrompt(afterAnswers, question, afterAnswers.answers);
    expect(evalPrompt).toContain('Technical correctness: 4 marks');
    expect(evalPrompt).toContain('USER_A');
    expect(evalPrompt).toContain(peerId);

    const handover = buildOperatorHandoverPrompt(afterAnswers);
    expect(handover).toContain('Do NOT restart the interview');
    expect(handover).toContain(created.roomId);
  });

  it('rejects invalid question JSON and missing participant evaluations', () => {
    const created = localDevEngine.createRoom({
      name: 'Test Room',
      topic: 'React Native',
      difficulty: 'intermediate',
      maxParticipants: 4,
      questionTimerSeconds: 180,
      interviewMode: 'technical',
      owner: {
        participantId: 'USER_A',
        displayName: 'Alice',
        avatar: '👩‍💻',
        aiProvider: 'chatgpt',
      },
    });

    const badQ = parseAiQuestionJson('not json at all', created.state);
    expect(badQ.ok).toBe(false);

    const missingParticipantEval = parseAiEvaluationJson(
      JSON.stringify({
        type: 'evaluation',
        question_number: 1,
        results: [
          {
            participant_id: 'USER_A',
            score: 8,
            max_score: 10,
            correct_points: ['Good'],
            mistakes: [],
            improvements: [],
            model_answer: '...',
            feedback: 'Nice',
          },
        ],
      }),
      ['USER_A', 'USER_B'],
      1
    );
    expect(missingParticipantEval.ok).toBe(false);
  });
});

describe('Local Dev Multiplayer Room Engine', () => {
  it('enforces passkey, prevents duplicate answers, scores leaderboard, and transfers operator', () => {
    const created = localDevEngine.createRoom({
      name: 'Systems Room',
      topic: 'Distributed Systems',
      difficulty: 'advanced',
      maxParticipants: 4,
      questionTimerSeconds: 180,
      interviewMode: 'system_design',
      passkey: 'PASS99',
      owner: {
        participantId: 'USER_A',
        displayName: 'Alice',
        avatar: '👩‍💻',
        aiProvider: 'chatgpt',
      },
    });

    expect(() =>
      localDevEngine.joinRoom({
        roomId: created.roomId,
        passkey: 'WRONG1',
        participant: {
          participantId: 'USER_B',
          displayName: 'Bob',
          avatar: '🧑‍💻',
          aiProvider: 'gemini',
        },
      })
    ).toThrow('Invalid room passkey');

    localDevEngine.joinRoom({
      roomId: created.roomId,
      passkey: 'PASS99',
      participant: {
        participantId: 'USER_B',
        displayName: 'Bob',
        avatar: '🧑‍💻',
        aiProvider: 'gemini',
      },
    });

    const started = localDevEngine.startSession(created.roomId);
    expect(started.status).toBe('in_progress');

    const qRes = parseAiQuestionJson(
      JSON.stringify({
        type: 'question',
        question_number: 1,
        topic: 'CAP Theorem',
        difficulty: 'advanced',
        question: 'Explain trade-offs in CAP theorem during network partitions.',
        expected_concepts: ['Consistency', 'Availability', 'Partition tolerance'],
        max_marks: 10,
        time_limit_seconds: 180,
      }),
      started
    );
    if (!qRes.ok) throw new Error('Expected valid question');

    const withQ = localDevEngine.publishQuestion(created.roomId, 'USER_A', qRes.data);
    const qId = withQ.questions[0].questionId;

    localDevEngine.submitAnswer(created.roomId, 'USER_A', qId, 'CP vs AP under partition.');
    expect(() =>
      localDevEngine.submitAnswer(created.roomId, 'USER_A', qId, 'Duplicate attempt')
    ).toThrow('Duplicate answer submission');

    localDevEngine.submitAnswer(created.roomId, 'USER_B', qId, 'Partition tolerance is mandatory.');

    const evalRes = parseAiEvaluationJson(
      JSON.stringify({
        type: 'evaluation',
        question_number: 1,
        results: [
          {
            participant_id: 'USER_A',
            score: 9,
            max_score: 10,
            correct_points: ['Clear CP/AP trade-off'],
            mistakes: [],
            improvements: [],
            model_answer: 'During a partition, choose C or A.',
            feedback: 'Excellent.',
          },
          {
            participant_id: 'USER_B',
            score: 7,
            max_score: 10,
            correct_points: ['Noted P is mandatory'],
            mistakes: ['Missed concrete examples'],
            improvements: ['Give Dynamo/Spanner example'],
            model_answer: 'During a partition, choose C or A.',
            feedback: 'Good.',
          },
        ],
      }),
      ['USER_A', 'USER_B'],
      1
    );
    if (!evalRes.ok) throw new Error('Expected valid evaluation');

    const evaluated = localDevEngine.publishEvaluation(created.roomId, 'USER_A', qId, evalRes.data);
    expect(evaluated.leaderboard[0].participantId).toBe('USER_A');
    expect(evaluated.leaderboard[0].totalMarks).toBe(9);

    const transferred = localDevEngine.transferOperator(created.roomId, 'USER_B');
    expect(transferred.activeOperatorId).toBe('USER_B');
    expect(transferred.questions.length).toBe(1);
    expect(transferred.evaluations.length).toBe(1);
  });
});

