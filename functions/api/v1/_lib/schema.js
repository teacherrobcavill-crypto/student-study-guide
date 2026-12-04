export async function ensureSchema(db) {
  if (!db) {
    throw new Error('D1 database binding (env.DB) is not configured');
  }

  await db.prepare(`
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
    )
  `).run();

  // Safely migrate existing shared D1 tables from synthesis.rjcaudio.co.uk
  const { results: cols } = await db.prepare(`PRAGMA table_info(slides_quiz_responses)`).all();
  const colNames = new Set((cols || []).map((c) => c.name));
  if (!colNames.has('lesson')) {
    await db.prepare(`ALTER TABLE slides_quiz_responses ADD COLUMN lesson TEXT NOT NULL DEFAULT 'lesson1'`).run();
  }
  if (!colNames.has('preset_name')) {
    await db.prepare(`ALTER TABLE slides_quiz_responses ADD COLUMN preset_name TEXT`).run();
  }
  if (!colNames.has('preset_data')) {
    await db.prepare(`ALTER TABLE slides_quiz_responses ADD COLUMN preset_data TEXT`).run();
  }
  if (!colNames.has('student_id')) {
    await db.prepare(`ALTER TABLE slides_quiz_responses ADD COLUMN student_id TEXT`).run();
  }

  await db.prepare(`
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      student_key TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      pin_salt TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `).run();

  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_students_student_key ON students (student_key)`).run();

  await db.prepare(`
    CREATE TABLE IF NOT EXISTS student_aliases (
      id TEXT PRIMARY KEY,
      alias_key TEXT NOT NULL UNIQUE,
      raw_name TEXT NOT NULL,
      student_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    )
  `).run();

  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_student_aliases_student_id ON student_aliases (student_id)`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_slides_quiz_student_id ON slides_quiz_responses (student_id)`).run();
}
