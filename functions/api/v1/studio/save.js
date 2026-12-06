import { jsonResponse, requireTeacher } from '../_lib/auth.js';
import { DraftPublishError, publishDraft } from '../_lib/draft-publisher.js';
import { createGitHubRepoPort, getGitHubConfig } from '../_lib/github.js';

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

  try {
    const result = await publishDraft({
      repoPort: createGitHubRepoPort(env),
      payload,
      pagesProject: env?.PAGES_PROJECT_NAME || 'student-study-guide'
    });
    return jsonResponse(result);
  } catch (err) {
    if (err instanceof DraftPublishError) {
      return jsonResponse({ error: err.message, details: err.details || undefined }, err.status);
    }
    return jsonResponse(
      { error: err?.message || 'Failed to save Lesson draft to GitHub.' },
      err?.status && err.status >= 400 ? err.status : 500
    );
  }
}
