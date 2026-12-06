import { jsonResponse, requireTeacher } from '../_lib/auth.js';
import { DraftPublishError, mergeDraftPr } from '../_lib/draft-publisher.js';
import { createGitHubRepoPort, getGitHubConfig } from '../_lib/github.js';

export async function onRequestPost({ request, env }) {
  const denied = await requireTeacher(request, env);
  if (denied) return denied;

  const gh = getGitHubConfig(env);
  if (!gh.configured) {
    return jsonResponse({ error: 'GITHUB_TOKEN is not configured.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  try {
    const result = await mergeDraftPr({
      repoPort: createGitHubRepoPort(env),
      prNumber: body?.prNumber,
      commitTitle: body?.commitTitle
    });
    return jsonResponse(result);
  } catch (err) {
    if (err instanceof DraftPublishError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    return jsonResponse(
      { error: err?.message || 'Failed to merge Pull Request.' },
      err?.status && err.status >= 400 ? err.status : 500
    );
  }
}
