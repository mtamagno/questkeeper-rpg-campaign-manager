import { check } from './accounts.mjs';
import { createHash } from 'node:crypto';

// Dedicated repository with Pages already publishing the root of gh-pages.
// Retain unrelated entries. A concurrent commit rejects our non-forced update.
export async function pages(target, artifact, guard, request = fetch) {
  const { repo, token, base, marker } = target;
  check(/^[\w-]+\/[\w-]+$/.test(repo) && token);
  const call = async (path, body, method = body ? 'POST' : 'GET') => {
    const res = await request('https://api.github.com/repos/' + repo + '/' + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    check(res.ok);
    return res.json();
  };
  const info = await call('pages');
  check(
    info.html_url === base &&
      info.source?.branch === 'gh-pages' &&
      info.source.path === '/' &&
      info.build_type !== 'workflow',
  );
  const head = (await call('git/ref/heads/gh-pages')).object.sha;
  const tree = (await call('git/commits/' + head)).tree.sha;
  const existing = await call('git/trees/' + tree + '?recursive=1');
  check(!existing.truncated);
  const old = new Map(existing.tree.map((item) => [item.path, item.sha]));
  const blob = (bytes) =>
    createHash('sha1')
      .update('blob ' + bytes.length + '\0')
      .update(bytes)
      .digest('hex');
  check(
    old.has('.nojekyll') &&
      old.get('qk-' + target.slug + '/.questkeeper') === blob(Buffer.from(marker + '\n')),
  );
  if (!artifact) return;
  const changes = [],
    known = new Set(old.values());
  for (const [path, data] of artifact.files) {
    const sha = blob(data);
    if (old.get(path) === sha) continue;
    const item = { path, mode: '100644', type: 'blob' };
    if (!known.has(sha) && Buffer.from(data.toString()).equals(data))
      item.content = data.toString();
    else {
      if (!known.has(sha)) {
        check(
          (await call('git/blobs', { content: data.toString('base64'), encoding: 'base64' }))
            .sha === sha,
        );
        known.add(sha);
      }
      item.sha = sha;
    }
    changes.push(item);
  }
  if (!changes.length) return;
  const next = await call('git/trees', { base_tree: tree, tree: changes });
  const commit = await call('git/commits', {
    tree: next.sha,
    parents: [head],
    message: 'Publish ' + artifact.root + ' ' + artifact.version.slice(0, 12),
  });
  guard();
  await call('git/refs/heads/gh-pages', { sha: commit.sha, force: false }, 'PATCH');
}
