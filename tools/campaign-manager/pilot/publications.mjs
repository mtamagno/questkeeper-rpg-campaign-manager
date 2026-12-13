import { check, hash } from './accounts.mjs';
import { snapshot, deliver, schema } from './reader.mjs';

export function publications({ db, run, one, all, now }) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS releases(slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE, digest TEXT, content TEXT, PRIMARY KEY(slug,digest));
 CREATE TABLE IF NOT EXISTS history(slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE, revision INTEGER, actor TEXT, event TEXT, digest TEXT, stamp INTEGER, PRIMARY KEY(slug,revision));
 CREATE TABLE IF NOT EXISTS reviews(slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE, actor TEXT REFERENCES accounts(id) ON DELETE CASCADE, revision INTEGER,digest TEXT,expires INTEGER,PRIMARY KEY(slug,actor));
 CREATE TABLE IF NOT EXISTS retired(slug TEXT PRIMARY KEY);
 CREATE TRIGGER IF NOT EXISTS reserveSlug AFTER DELETE ON workspaces BEGIN INSERT INTO retired VALUES(old.slug); END;`);
  const resolve = liveLookup(db);
  function verify(slug, content) {
    check(content.schema === schema && content.slug === slug, 'schema', 422);
    for (const id of content.media) {
      const media = one('SELECT bytes FROM media WHERE slug=? AND id=?', slug, id);
      check(media && hash(media.bytes) === id, 'media', 409);
    }
  }
  function update({ allow, person, slug, row, fresh, input }, event) {
    const { digest } = input;
    allow({ publish: 'publish', withdraw: 'unpublish', rollback: 'restoreCampaign' }[event]);
    check(
      input.confirm === true && typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest),
      'invalid',
      400,
    );
    if (
      input.revision === row.revision - 1 &&
      one(
        'SELECT 1 FROM history WHERE slug=? AND revision=? AND actor=? AND event=? AND digest=?',
        slug,
        row.revision,
        person,
        event,
        digest,
      )
    )
      return { revision: row.revision };
    fresh();
    if (event === 'publish') {
      check(
        one(
          'SELECT 1 FROM reviews WHERE slug=? AND actor=? AND revision=? AND digest=? AND expires>?',
          slug,
          person,
          row.revision,
          digest,
          now(),
        ),
        'conflict',
        409,
      );
      const content = snapshot(slug, JSON.parse(row.draft));
      check(hash(JSON.stringify(content)) === digest, 'conflict', 409);
      verify(slug, content);
      run('INSERT OR IGNORE INTO releases VALUES (?,?,?)', slug, digest, JSON.stringify(content));
    } else if (event === 'rollback') {
      const saved = one('SELECT content FROM releases WHERE slug=? AND digest=?', slug, digest);
      check(saved && hash(saved.content) === digest, 'conflict', 409);
      verify(slug, JSON.parse(saved.content));
    } else check(row.live === digest, 'conflict', 409);
    run(
      'UPDATE workspaces SET live=?,revision=revision+1 WHERE slug=?',
      event === 'withdraw' ? null : digest,
      slug,
    );
    run(
      'INSERT INTO history VALUES(?,?,?,?,?,?)',
      slug,
      row.revision + 1,
      person,
      event,
      digest,
      now(),
    );
    run('DELETE FROM reviews WHERE slug=?', slug);
    if (event !== 'withdraw') check(resolve(slug)?.revision === digest, 'conflict', 409);
    return { revision: row.revision + 1 };
  }
  return {
    init(slug) {
      check(!one('SELECT 1 FROM retired WHERE slug=?', slug), 'taken', 409);
    },
    actions: {
      review({ allow, slug, person, row, fresh }) {
        allow('reviewRelease');
        fresh();
        const draft = JSON.parse(row.draft),
          content = snapshot(slug, draft);
        const paths = content.paths;
        verify(slug, content);
        check(!draft.maps.some((m) => !m.shared && content.media.includes(m.image)), 'mixed', 409);
        const digest = hash(JSON.stringify(content));
        run(
          'INSERT OR REPLACE INTO reviews VALUES(?,?,?,?,?)',
          slug,
          person,
          row.revision,
          digest,
          now() + 900000,
        );
        const items = ['characters', 'sessions', 'maps'].flatMap((kind) =>
          draft[kind].map((r) => ({ kind, id: r.id, shared: r.shared })),
        );
        return { digest, items, paths: Object.keys(paths), images: content.media.length };
      },
      inspect({ slug, row, person, input, allow }) {
        allow('reviewRelease');
        check(
          one(
            'SELECT 1 FROM reviews WHERE slug=? AND actor=? AND revision=? AND digest=? AND expires>?',
            slug,
            person,
            row.revision,
            input.digest,
            now(),
          ),
        );
        const content = snapshot(slug, JSON.parse(row.draft));
        check(hash(JSON.stringify(content)) === input.digest);
        return content;
      },
      history({ slug, allow }) {
        allow('reviewRelease');
        return all(
          'SELECT h.*,r.digest IS NOT NULL AS retained FROM history h LEFT JOIN releases r ON r.slug=h.slug AND h.digest=r.digest WHERE h.slug=? ORDER BY revision DESC LIMIT 50',
          slug,
        );
      },
      publish: (ctx) => update(ctx, 'publish'),
      withdraw: (ctx) => update(ctx, 'withdraw'),
      rollback: (ctx) => update(ctx, 'rollback'),
    },
  };
}
function imageLoader(db, slug) {
  return (id) => db.prepare('SELECT bytes FROM media WHERE slug=? AND id=?').get(slug, id)?.bytes;
}
export function liveLookup(db) {
  const get = db.prepare(
    'SELECT r.content,r.digest FROM workspaces w JOIN releases r ON w.slug=r.slug AND w.live=r.digest WHERE w.slug=?',
  );
  return (slug) => {
    const row = get.get(slug);
    if (!row || hash(row.content) !== row.digest) return;
    return {
      revision: row.digest,
      content: JSON.parse(row.content),
      readImage: imageLoader(db, slug),
    };
  };
}
export function previewReader(shell) {
  return ({ path, res, key, desk }) => {
    if (!path.startsWith('/review/')) return false;
    const [, , slug, digest, ...parts] = path.split('/');
    const content = desk.command(key, 'inspect', { slug, digest });
    deliver(
      res,
      shell,
      { revision: digest, content, readImage: imageLoader(desk.db, slug) },
      '/review/' + slug + '/' + digest + '/',
      parts.join('/'),
      true,
    );
    return true;
  };
}
