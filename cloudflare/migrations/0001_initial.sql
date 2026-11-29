-- Migration 0001: Initial AI Study Room D1 Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  avatar TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  max_participants INTEGER NOT NULL,
  question_timer_seconds INTEGER NOT NULL,
  interview_mode TEXT NOT NULL,
  allow_late_submissions INTEGER NOT NULL DEFAULT 0,
  reveal_answers_early INTEGER NOT NULL DEFAULT 0,
  is_locked INTEGER NOT NULL DEFAULT 0,
  passkey_hash TEXT NOT NULL,
  passkey_salt TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  active_operator_id TEXT NOT NULL,
  status TEXT NOT NULL,
  current_question_number INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS room_participants (
  room_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar TEXT NOT NULL,
  role TEXT NOT NULL,
  is_ready INTEGER NOT NULL DEFAULT 0,
  is_connected INTEGER NOT NULL DEFAULT 1,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (room_id, participant_id)
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  question_number INTEGER NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  question_text TEXT NOT NULL,
  expected_concepts TEXT NOT NULL,
  max_marks INTEGER NOT NULL,
  time_limit_seconds INTEGER NOT NULL,
  published_by TEXT NOT NULL,
  published_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS answers (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  answer_text TEXT NOT NULL,
  submitted_at INTEGER NOT NULL,
  is_late INTEGER NOT NULL DEFAULT 0,
  UNIQUE (room_id, question_id, participant_id)
);

CREATE TABLE IF NOT EXISTS evaluations (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  question_number INTEGER NOT NULL,
  participant_id TEXT NOT NULL,
  score REAL NOT NULL,
  max_score REAL NOT NULL,
  correct_points TEXT NOT NULL,
  mistakes TEXT NOT NULL,
  improvements TEXT NOT NULL,
  model_answer TEXT NOT NULL,
  feedback TEXT NOT NULL,
  next_question_suggestion TEXT,
  approved_by TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  UNIQUE (room_id, question_id, participant_id)
);

CREATE TABLE IF NOT EXISTS session_snapshots (
  room_id TEXT PRIMARY KEY,
  snapshot_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_room ON questions(room_id, question_number);
CREATE INDEX IF NOT EXISTS idx_answers_question ON answers(room_id, question_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_room ON evaluations(room_id, question_number);

