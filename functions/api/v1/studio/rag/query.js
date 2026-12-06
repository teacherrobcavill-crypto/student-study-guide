import { jsonResponse } from '../../_lib/auth.js';
import { proxyRagRequest } from '../../_lib/rag-proxy.js';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }
  return proxyRagRequest(request, env, '/api/v1/rag/query', { method: 'POST', body });
}
