import { jsonResponse } from '../_lib/auth.js';
import { getGitHubConfig } from '../_lib/github.js';
import { getRagConfig, requireTeacher } from '../_lib/rag-proxy.js';

export async function onRequestGet({ request, env }) {
  const denied = await requireTeacher(request, env);
  if (denied) return denied;

  const rag = getRagConfig(env);
  const gh = getGitHubConfig(env);

  return jsonResponse({
    authenticated: true,
    ragConfigured: rag.configured,
    githubConfigured: gh.configured,
    githubRepo: gh.repo
  });
}
