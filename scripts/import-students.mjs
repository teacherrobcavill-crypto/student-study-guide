#!/usr/bin/env node
/**
 * Local CLI Roster Importer (never commits CSVs to git).
 *
 * Usage:
 *   node scripts/import-students.mjs path/to/students.csv [--db synthesis-db] [--remote] [--overwrite-pins] [--dry-run]
 *
 * Expects CSV columns: email,name,pin (with or without header row).
 * Generates salted PBKDF2-SHA256 PIN hashes compatible with functions/api/v1/_lib/auth.js
 * and applies them via `wrangler d1 execute`.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseRosterCsv } from '../functions/api/v1/teacher/students/import.js';

const args = process.argv.slice(2);
const csvPath = args.find((a) => !a.startsWith('--'));
const overwritePins = args.includes('--overwrite-pins');
const isRemote = args.includes('--remote');
const dryRun = args.includes('--dry-run');
const dbIdx = args.indexOf('--db');
const dbName = dbIdx !== -1 && args[dbIdx + 1] ? args[dbIdx + 1] : 'synthesis-db';

if (!csvPath) {
  console.error('Usage: node scripts/import-students.mjs <students.csv> [--db synthesis-db] [--remote] [--overwrite-pins] [--dry-run]');
  process.exit(1);
}

const fullPath = path.resolve(csvPath);
if (!fs.existsSync(fullPath)) {
  console.error(`File not found: ${fullPath}`);
  process.exit(1);
}

function hashPinSync(pin) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.pbkdf2Sync(String(pin), salt, 100000, 32, 'sha256');
  return {
    pinHash: derived.toString('hex'),
    pinSalt: salt.toString('hex')
  };
}

function sqlEscape(val) {
  return `'${String(val).replace(/'/g, "''")}'`;
}

const csvText = fs.readFileSync(fullPath, 'utf8');
const { rows, errors } = parseRosterCsv(csvText);

if (errors.length > 0) {
  console.warn(`Skipped ${errors.length} invalid row(s):`);
  for (const err of errors) {
    console.warn(`  Row ${err.row}: ${err.message}`);
  }
}

if (rows.length === 0) {
  console.error('No valid student rows found. Aborting.');
  process.exit(1);
}

const now = new Date().toISOString();
const statements = [];

for (const r of rows) {
  const id = crypto.randomUUID();
  const { pinHash, pinSalt } = hashPinSync(r.pin);
  const onConflict = overwritePins
    ? `DO UPDATE SET name = excluded.name, student_key = excluded.student_key, pin_hash = excluded.pin_hash, pin_salt = excluded.pin_salt, updated_at = excluded.updated_at`
    : `DO UPDATE SET name = excluded.name, student_key = excluded.student_key, updated_at = excluded.updated_at`;

  statements.push(
    `INSERT INTO students (id, email, name, student_key, pin_hash, pin_salt, created_at, updated_at) VALUES (${sqlEscape(id)}, ${sqlEscape(r.email)}, ${sqlEscape(r.name)}, ${sqlEscape(r.studentKey)}, ${sqlEscape(pinHash)}, ${sqlEscape(pinSalt)}, ${sqlEscape(now)}, ${sqlEscape(now)}) ON CONFLICT(email) ${onConflict};`
  );
}

const tmpSqlPath = path.join(process.cwd(), '.wrangler-import-students.tmp.sql');
fs.writeFileSync(tmpSqlPath, statements.join('\n') + '\n', 'utf8');

try {
  console.log(`Prepared ${rows.length} student upsert(s) (overwritePins=${overwritePins}).`);
  if (dryRun) {
    console.log('Dry run complete. SQL written to:', tmpSqlPath);
    process.exit(0);
  }
  const wranglerArgs = ['wrangler', 'd1', 'execute', dbName, isRemote ? '--remote' : '--local', '--file', tmpSqlPath];
  console.log('Running: npx', wranglerArgs.join(' '));
  execFileSync('npx', wranglerArgs, { stdio: 'inherit' });
  console.log('Student roster import complete.');
} finally {
  if (!dryRun && fs.existsSync(tmpSqlPath)) {
    fs.unlinkSync(tmpSqlPath);
  }
}
