import { serializeLessonHtml } from '../../../../assets/lesson-codec.js';
import {
  TOPIC_MAP,
  mergeManifests,
  validateStudioSavePayload
} from './content-contract.js';

export class DraftPublishError extends Error {
  constructor(message, status = 400, details = null) {
    super(message);
    this.name = 'DraftPublishError';
    this.status = status;
    this.details = details;
  }
}

export async function publishDraft({
  repoPort,
  payload,
  pagesProject = 'student-study-guide'
}) {
  if (!payload || typeof payload !== 'object') {
    throw new DraftPublishError('Payload must be a JSON object', 400);
  }

  const topicSlug = String(payload.topicSlug || '').trim();
  const lessonNumber = Number(payload.lessonNumber) || 1;
  const branch = `content/${topicSlug}-lesson-${lessonNumber}`;

  // Read manifests from the draft branch if it already exists; otherwise fall back to main.
  // Never create an orphan branch before validation succeeds.
  const readManifest = async (filePath) => {
    const fromBranch = await repoPort.getFile(filePath, branch).catch(() => null);
    if (fromBranch) return fromBranch;
    return repoPort.getFile(filePath, 'main');
  };

  const [topicsFile, glossaryFile, practiceFile] = await Promise.all([
    readManifest('data/topics.json'),
    readManifest('data/glossary.json'),
    readManifest('data/practice-questions.json')
  ]);

  if (!topicsFile || !glossaryFile || !practiceFile) {
    throw new DraftPublishError('Could not read manifest files from repository.', 500);
  }

  const topicsData = JSON.parse(topicsFile.content);
  const glossaryData = JSON.parse(glossaryFile.content);
  const practiceData = JSON.parse(practiceFile.content);

  const existingGlossary = Array.isArray(glossaryData) ? glossaryData : glossaryData.terms || [];
  const validation = validateStudioSavePayload(payload, { existingGlossary });
  if (!validation.valid) {
    throw new DraftPublishError('Validation failed', 400, validation.errors);
  }

  const normalizedPayload = {
    ...payload,
    topicName: TOPIC_MAP.get(topicSlug) || payload.topicName || topicSlug
  };

  const lessonHtml = serializeLessonHtml(normalizedPayload);
  const merged = mergeManifests({ topicsData, glossaryData, practiceData, payload: normalizedPayload });

  await repoPort.ensureBranch(branch, 'main');

  const commitRes = await repoPort.commitFiles({
    branch,
    message: `chore(studio): save ${merged.lessonKey} (${payload.title})`,
    files: [
      { path: merged.targetPath, content: lessonHtml },
      { path: 'data/topics.json', content: `${JSON.stringify(merged.topicsData, null, 2)}\n` },
      { path: 'data/glossary.json', content: `${JSON.stringify(merged.glossaryData, null, 2)}\n` },
      { path: 'data/practice-questions.json', content: `${JSON.stringify(merged.practiceData, null, 2)}\n` }
    ]
  });

  const pr = await repoPort.ensurePullRequest({
    branch,
    title: `Lesson Studio: ${payload.title} (${merged.lessonKey})`,
    body: [
      `Authored in **Lesson Studio** for \`${merged.lessonKey}\`.`,
      '',
      `- **Target file:** \`/${merged.targetPath}\``,
      `- **Key Terms linked:** ${payload.keyTermIds?.length || 0} reused, ${payload.newKeyTerms?.length || 0} new`,
      `- **End-of-Lesson Check questions:** ${payload.questions?.length || 0}`,
      `- **Practice Questions added:** ${payload.practiceQuestions?.length || 0}`,
      '',
      'Review the Cloudflare Pages Preview URL before merging to `main`.'
    ].join('\n')
  });

  const branchSubdomain = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const previewUrl = `https://${branchSubdomain}.${String(pagesProject).trim()}.pages.dev/${merged.targetPath}`;

  return {
    ok: true,
    branch,
    commitSha: commitRes.commitSha,
    prNumber: pr.prNumber,
    prUrl: pr.prUrl,
    previewUrl,
    targetPath: merged.targetPath,
    lessonKey: merged.lessonKey
  };
}

export async function mergeDraftPr({ repoPort, prNumber, commitTitle }) {
  const num = Number(prNumber);
  if (!Number.isInteger(num) || num < 1) {
    throw new DraftPublishError('Valid prNumber is required.', 400);
  }
  const result = await repoPort.mergePullRequest(num, commitTitle);
  return {
    ok: true,
    merged: Boolean(result?.merged),
    sha: result?.sha || null,
    message: result?.message || 'Pull Request merged to main.'
  };
}
