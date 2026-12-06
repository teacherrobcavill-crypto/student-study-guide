import { jsonResponse } from '../_lib/auth.js';
import { getGitHubConfig, mergePullRequest } from '../_lib/github.js';
import { requireTeacher } from '../_lib/rag-proxy.js';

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

  const prNumber = Number(body?.prNumber);
  if (!Number.isInteger(prNumber) || prNumber < 1) {
    return jsonResponse({ error: 'Valid prNumber is required.' }, 400);
  }

  try {
    const result = await mergePullRequest(env, prNumber, body?.commitTitle);
    return jsonResponse({
      ok: true,
      merged: Boolean(result?.merged),
      sha: result?.sha || null,
      message: result?.message || 'Pull Request merged to main.'
    });
  } catch (err) {
    return jsonResponse(
      { error: err?.message || 'Failed to merge Pull Request.' },
      err?.status && err.status >= 400 ? err.status : 500
    );
  }
}
