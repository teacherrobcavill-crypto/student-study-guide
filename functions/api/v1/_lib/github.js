const DEFAULT_REPO = 'teacherrobcavill-crypto/student-study-guide';

export function getGitHubConfig(env) {
  const token = String(env?.GITHUB_TOKEN || env?.GitHub_token || env?.github_token || '').trim();
  const repo = String(env?.GITHUB_REPO || DEFAULT_REPO).trim();
  return { token, repo, configured: Boolean(token && repo.includes('/')) };
}

async function ghFetch(env, path, options = {}) {
  const { token, repo } = getGitHubConfig(env);
  if (!token) {
    throw new Error('GITHUB_TOKEN is not configured in Cloudflare Pages environment variables.');
  }
  const url = path.startsWith('http')
    ? path
    : `https://api.github.com/repos/${repo}${path.startsWith('/') ? path : `/${path}`}`;

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'student-study-guide-lesson-studio',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(options.body ? { 'Content-Type': 'application/json' } : {})
  };

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const err = new Error(data?.message || `GitHub API error (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function getRepoFile(env, filePath, ref = 'main') {
  try {
    const data = await ghFetch(env, `/contents/${filePath}?ref=${encodeURIComponent(ref)}`);
    const decoded = decodeBase64Utf8(data.content || '');
    return { content: decoded, sha: data.sha };
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

function decodeBase64Utf8(b64) {
  const clean = String(b64).replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export async function ensureBranch(env, branchName, baseBranch = 'main') {
  try {
    const existing = await ghFetch(env, `/git/ref/heads/${encodeURIComponent(branchName)}`);
    return existing.object.sha;
  } catch (err) {
    if (err.status !== 404) throw err;
  }

  const baseRef = await ghFetch(env, `/git/ref/heads/${encodeURIComponent(baseBranch)}`);
  const baseSha = baseRef.object.sha;
  await ghFetch(env, '/git/refs', {
    method: 'POST',
    body: {
      ref: `refs/heads/${branchName}`,
      sha: baseSha
    }
  });
  return baseSha;
}

export async function commitFilesToBranch(env, { branch, message, files }) {
  const headSha = await ensureBranch(env, branch, 'main');
  const headCommit = await ghFetch(env, `/git/commits/${headSha}`);
  const baseTreeSha = headCommit.tree.sha;

  const treeItems = [];
  for (const file of files) {
    const blob = await ghFetch(env, '/git/blobs', {
      method: 'POST',
      body: {
        content: file.content,
        encoding: 'utf-8'
      }
    });
    treeItems.push({
      path: file.path,
      mode: '100644',
      type: 'blob',
      sha: blob.sha
    });
  }

  const newTree = await ghFetch(env, '/git/trees', {
    method: 'POST',
    body: {
      base_tree: baseTreeSha,
      tree: treeItems
    }
  });

  const newCommit = await ghFetch(env, '/git/commits', {
    method: 'POST',
    body: {
      message,
      tree: newTree.sha,
      parents: [headSha]
    }
  });

  await ghFetch(env, `/git/refs/heads/${encodeURIComponent(branch)}`, {
    method: 'PATCH',
    body: {
      sha: newCommit.sha,
      force: false
    }
  });

  return { commitSha: newCommit.sha };
}

export async function ensurePullRequest(env, { branch, title, body, base = 'main' }) {
  const { repo } = getGitHubConfig(env);
  const owner = repo.split('/')[0];
  const existing = await ghFetch(
    env,
    `/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}&base=${encodeURIComponent(base)}`
  );
  if (Array.isArray(existing) && existing.length > 0) {
    return { prNumber: existing[0].number, prUrl: existing[0].html_url, created: false };
  }

  const created = await ghFetch(env, '/pulls', {
    method: 'POST',
    body: { title, body, head: branch, base }
  });
  return { prNumber: created.number, prUrl: created.html_url, created: true };
}

export async function mergePullRequest(env, prNumber, commitTitle) {
  return ghFetch(env, `/pulls/${Number(prNumber)}/merge`, {
    method: 'PUT',
    body: {
      commit_title: commitTitle || `Publish Lesson Studio PR #${prNumber}`,
      merge_method: 'squash'
    }
  });
}

export function createGitHubRepoPort(env) {
  return {
    getFile: (filePath, ref) => getRepoFile(env, filePath, ref),
    ensureBranch: (branchName, baseBranch) => ensureBranch(env, branchName, baseBranch),
    commitFiles: (opts) => commitFilesToBranch(env, opts),
    ensurePullRequest: (opts) => ensurePullRequest(env, opts),
    mergePullRequest: (prNumber, commitTitle) => mergePullRequest(env, prNumber, commitTitle)
  };
}
