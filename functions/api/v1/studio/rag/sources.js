import { proxyRagRequest } from '../../_lib/rag-proxy.js';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const params = new URLSearchParams();
  for (const key of ['component', 'aos', 'tier']) {
    const val = url.searchParams.get(key);
    if (val) params.set(key, val);
  }
  const qs = params.toString();
  return proxyRagRequest(request, env, `/api/v1/rag/sources${qs ? `?${qs}` : ''}`);
}
