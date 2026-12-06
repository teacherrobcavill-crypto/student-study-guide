import { jsonResponse } from '../_lib/auth.js';
import {
  commitFilesToBranch,
  ensureBranch,
  ensurePullRequest,
  getGitHubConfig,
  getRepoFile
} from '../_lib/github.js';
import { requireTeacher } from '../_lib/rag-proxy.js';
import {
  mergeManifests,
  serializeLessonHtml,
  validateStudioSavePayload
} from '../_lib/studio-schema.js';

export async function onRequestPost({ request, env }) {
  const denied = await requireTeacher(request, env);
  if (denied) return denied;

  const gh = getGitHubConfig(env);
  if (!gh.configured) {
    return jsonResponse(
      {
        error: 'GITHUB_TOKEN is not configured in Cloudflare Pages environment variables.',
        code: 'GITHUB_NOT_CONFIGURED'
      },
      503
    );
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const topicSlug = String(payload?.topicSlug || '').trim();
  const lessonNumber = Number(payload?.lessonNumber) || 1;
  const branch = `content/${topicSlug}-lesson-${lessonNumber}`;

  try {
    // Ensure draft branch exists (or use existing) and read latest manifests from it
    await ensureBranch(env, branch, 'main');

    const [topicsFile, glossaryFile, practiceFile] = await Promise.all([
      getRepoFile(env, 'data/topics.json', branch),
      getRepoFile(env, 'data/glossary.json', branch),
      getRepoFile(env, 'data/practice-questions.json', branch)
    ]);

    if (!topicsFile || !glossaryFile || !practiceFile) {
      return jsonResponse({ error: 'Could not read manifest files from GitHub.' }, 500);
    }

    const topicsData = JSON.parse(topicsFile.content);
    const glossaryData = JSON.parse(glossaryFile.content);
    const practiceData = JSON.parse(practiceFile.content);

    const existingGlossary = Array.isArray(glossaryData) ? glossaryData : glossaryData.terms || [];
    const validation = validateStudioSavePayload(payload, { existingGlossary });
    if (!validation.valid) {
      return jsonResponse(
        { error: 'Validation failed', details: validation.errors },
        400
      );
    }

    const lessonHtml = serializeLessonHtml(payload);
    const merged = mergeManifests({ topicsData, glossaryData, practiceData, payload });

    const commitRes = await commitFilesToBranch(env, {
      branch,
      message: `chore(studio): save ${merged.lessonKey} (${payload.title})`,
      files: [
        { path: merged.targetPath, content: lessonHtml },
        { path: 'data/topics.json', content: `${JSON.stringify(merged.topicsData, null, 2)}\n` },
        { path: 'data/glossary.json', content: `${JSON.stringify(merged.glossaryData, null, 2)}\n` },
        { path: 'data/practice-questions.json', content: `${JSON.stringify(merged.practiceData, null, 2)}\n` }
      ]
    });

    const pr = await ensurePullRequest(env, {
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

    const pagesProject = String(env?.PAGES_PROJECT_NAME || 'student-study-guide').trim();
    const branchSubdomain = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const previewUrl = `https://${branchSubdomain}.${pagesProject}.pages.dev/${merged.targetPath}`;

    return jsonResponse({
      ok: true,
      branch,
      commitSha: commitRes.commitSha,
      prNumber: pr.prNumber,
      prUrl: pr.prUrl,
      previewUrl,
      targetPath: merged.targetPath,
      lessonKey: merged.lessonKey
    });
  } catch (err) {
    return jsonResponse(
      { error: err?.message || 'Failed to save Lesson draft to GitHub.' },
      err?.status && err.status >= 400 ? err.status : 500
    );
  }
}
