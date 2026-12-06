import { jsonResponse, requireTeacher } from '../../_lib/auth.js';
import { listRagSourcesWithFallback } from '../../_lib/rag-proxy.js';

export async function onRequestGet({ request, env }) {
  const denied = await requireTeacher(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const res = await listRagSourcesWithFallback(env, {
    component: url.searchParams.get('component') || undefined,
    aos: url.searchParams.get('aos') || undefined,
    tier: url.searchParams.get('tier') || undefined
  });
  return jsonResponse(res.data, res.status);
}
