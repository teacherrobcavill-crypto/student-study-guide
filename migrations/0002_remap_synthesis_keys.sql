-- Idempotent D1 migration remapping legacy Synthesis lesson keys to canonical Topic keys (Ticket #25)
-- Safe to run multiple times against the shared env.DB database.

UPDATE slides_quiz_responses
SET lesson = 'synthesis:lesson-1'
WHERE lesson = 'lesson1' OR lesson IS NULL OR TRIM(lesson) = '';

UPDATE slides_quiz_responses
SET lesson = 'synthesis:lesson-2'
WHERE lesson = 'lesson2';

UPDATE slides_quiz_responses
SET lesson = 'synthesis:lesson-3'
WHERE lesson = 'lesson3';

UPDATE slides_quiz_responses
SET lesson = 'synthesis:assessment'
WHERE lesson = 'year1-eot';
