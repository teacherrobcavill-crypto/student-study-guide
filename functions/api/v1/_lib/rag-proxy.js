import { isAuthenticatedTeacher, jsonResponse } from './auth.js';

export async function requireTeacher(request, env) {
  const ok = await isAuthenticatedTeacher(request, env);
  if (!ok) {
    return jsonResponse({ error: 'Teacher authentication required.' }, 401);
  }
  return null;
}

export function getRagConfig(env) {
  const apiUrl = String(env?.RAG_API_URL || '').trim().replace(/\/+$/, '');
  const apiKey = String(env?.RAG_API_KEY || '').trim();
  return { apiUrl, apiKey, configured: Boolean(apiUrl) };
}

export async function proxyRagRequest(request, env, path, { method = 'GET', body = null } = {}) {
  const denied = await requireTeacher(request, env);
  if (denied) return denied;

  const { apiUrl, apiKey, configured } = getRagConfig(env);
  if (!configured) {
    return jsonResponse(
      {
        error: 'RAG_API_URL is not configured in Cloudflare Pages environment variables.',
        code: 'RAG_NOT_CONFIGURED'
      },
      503
    );
  }

  const headers = { Accept: 'application/json' };
  if (apiKey) headers['X-API-Key'] = apiKey;
  if (body !== null) headers['Content-Type'] = 'application/json';

  try {
    const res = await fetch(`${apiUrl}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { error: text || `Upstream returned HTTP ${res.status}` };
    }
    return jsonResponse(parsed, res.status);
  } catch (err) {
    return jsonResponse(
      {
        error: `Could not reach Mac Studio RAG service (${err?.message || 'network error'}). Make sure cloudflared and mac-studio-automarker are running.`,
        code: 'RAG_UNREACHABLE'
      },
      502
    );
  }
}
