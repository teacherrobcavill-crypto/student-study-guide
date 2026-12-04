-- Idempotent schema initialization for Student Study Guide (shared env.DB)
-- Safe to run on an existing D1 database that already has slides_quiz_responses.

CREATE TABLE IF NOT EXISTS slides_quiz_responses (
  id TEXT PRIMARY KEY,
  lesson TEXT NOT NULL DEFAULT 'lesson1',
  student_name TEXT NOT NULL,
  student_id TEXT,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  answers_json TEXT NOT NULL,
  preset_name TEXT,
  preset_data TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  student_key TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_students_student_key ON students (student_key);

CREATE TABLE IF NOT EXISTS student_aliases (
  id TEXT PRIMARY KEY,
  alias_key TEXT NOT NULL UNIQUE,
  raw_name TEXT NOT NULL,
  student_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_student_aliases_student_id ON student_aliases (student_id);
CREATE INDEX IF NOT EXISTS idx_slides_quiz_student_id ON slides_quiz_responses (student_id);
CREATE INDEX IF NOT EXISTS idx_slides_quiz_lesson ON slides_quiz_responses (lesson);
