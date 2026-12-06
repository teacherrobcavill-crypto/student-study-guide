import { jsonResponse, requireTeacher } from '../../_lib/auth.js';
import { queryRagWithFallback } from '../../_lib/rag-proxy.js';

export async function onRequestPost({ request, env }) {
  const denied = await requireTeacher(request, env);
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }
  const res = await queryRagWithFallback(env, body);
  return jsonResponse(res.data, res.status);
}
