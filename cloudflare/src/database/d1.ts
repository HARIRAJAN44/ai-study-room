import type {
  AnswerSubmission,
  Participant,
  Question,
  QuestionEvaluation,
  RoomState,
} from '../types';

export interface RoomAuthRow {
  id: string;
  passkey_hash: string;
  passkey_salt: string;
  is_locked: number;
  max_participants: number;
}

export async function insertRoomInD1(
  db: D1Database,
  room: RoomState,
  passkeyHash: string,
  passkeySalt: string
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO rooms (
          id, name, topic, difficulty, max_participants, question_timer_seconds,
          interview_mode, allow_late_submissions, reveal_answers_early, is_locked,
          passkey_hash, passkey_salt, owner_id, active_operator_id, status,
          current_question_number, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        room.roomId,
        room.name,
        room.topic,
        room.difficulty,
        room.maxParticipants,
        room.questionTimerSeconds,
        room.interviewMode,
        room.allowLateSubmissions ? 1 : 0,
        room.revealAnswersEarly ? 1 : 0,
        room.isLocked ? 1 : 0,
        passkeyHash,
        passkeySalt,
        room.ownerId,
        room.activeOperatorId,
        room.status,
        room.currentQuestionNumber,
        room.createdAt,
        room.updatedAt
      ),
    db
      .prepare(
        `INSERT OR REPLACE INTO session_snapshots (room_id, snapshot_json, updated_at)
         VALUES (?, ?, ?)`
      )
      .bind(room.roomId, JSON.stringify(room), room.updatedAt),
  ]);
}

export async function getRoomAuthRow(db: D1Database, roomId: string): Promise<RoomAuthRow | null> {
  return db
    .prepare(
      `SELECT id, passkey_hash, passkey_salt, is_locked, max_participants
       FROM rooms WHERE id = ?`
    )
    .bind(roomId)
    .first<RoomAuthRow>();
}

export async function upsertParticipantInD1(
  db: D1Database,
  roomId: string,
  participant: Participant
): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO room_participants
       (room_id, participant_id, display_name, avatar, role, is_ready, is_connected, joined_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      roomId,
      participant.participantId,
      participant.displayName,
      participant.avatar,
      participant.role,
      participant.isReady ? 1 : 0,
      participant.isConnected ? 1 : 0,
      participant.joinedAt
    )
    .run();
}

export async function saveQuestionInD1(db: D1Database, q: Question): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO questions
       (id, room_id, session_id, question_number, topic, difficulty, question_text,
        expected_concepts, max_marks, time_limit_seconds, published_by, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      q.questionId,
      q.roomId,
      q.sessionId,
      q.questionNumber,
      q.topic,
      q.difficulty,
      q.questionText,
      JSON.stringify(q.expectedConcepts),
      q.maxMarks,
      q.timeLimitSeconds,
      q.publishedBy,
      q.publishedAt
    )
    .run();
}

export async function saveAnswerInD1(db: D1Database, a: AnswerSubmission): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO answers
       (id, room_id, question_id, participant_id, answer_text, submitted_at, is_late)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      a.answerId,
      a.roomId,
      a.questionId,
      a.participantId,
      a.answerText,
      a.submittedAt,
      a.isLate ? 1 : 0
    )
    .run();
}

export async function saveEvaluationInD1(db: D1Database, ev: QuestionEvaluation): Promise<void> {
  const statements = ev.results.map((r) =>
    db
      .prepare(
        `INSERT OR REPLACE INTO evaluations
         (id, room_id, question_id, question_number, participant_id, score, max_score,
          correct_points, mistakes, improvements, model_answer, feedback,
          next_question_suggestion, approved_by, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        `${ev.evaluationId}_${r.participantId}`,
        ev.roomId,
        ev.questionId,
        ev.questionNumber,
        r.participantId,
        r.score,
        r.maxScore,
        JSON.stringify(r.correctPoints),
        JSON.stringify(r.mistakes),
        JSON.stringify(r.improvements),
        r.modelAnswer,
        r.feedback,
        ev.nextQuestionSuggestion ?? null,
        ev.approvedBy,
        ev.publishedAt
      )
  );
  if (statements.length > 0) {
    await db.batch(statements);
  }
}

export async function saveRoomSnapshotInD1(db: D1Database, room: RoomState): Promise<void> {
  await db.batch([
    db
      .prepare(
        `UPDATE rooms SET
          status = ?,
          active_operator_id = ?,
          is_locked = ?,
          allow_late_submissions = ?,
          reveal_answers_early = ?,
          current_question_number = ?,
          updated_at = ?
         WHERE id = ?`
      )
      .bind(
        room.status,
        room.activeOperatorId,
        room.isLocked ? 1 : 0,
        room.allowLateSubmissions ? 1 : 0,
        room.revealAnswersEarly ? 1 : 0,
        room.currentQuestionNumber,
        room.updatedAt,
        room.roomId
      ),
    db
      .prepare(
        `INSERT OR REPLACE INTO session_snapshots (room_id, snapshot_json, updated_at)
         VALUES (?, ?, ?)`
      )
      .bind(room.roomId, JSON.stringify(room), room.updatedAt),
  ]);
}

export async function loadRoomSnapshotFromD1(
  db: D1Database,
  roomId: string
): Promise<RoomState | null> {
  const row = await db
    .prepare(`SELECT snapshot_json FROM session_snapshots WHERE room_id = ?`)
    .bind(roomId)
    .first<{ snapshot_json: string }>();
  if (!row) {
    return null;
  }
  try {
    return JSON.parse(row.snapshot_json) as RoomState;
  } catch {
    return null;
  }
}

