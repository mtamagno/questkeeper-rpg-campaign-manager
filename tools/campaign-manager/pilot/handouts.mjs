import { check, hash, secret } from './accounts.mjs';

// A presenter shares a projection of ONE saved, unpublished map. A title and
// accessible description also work for letters without an image.
export function handouts({ db, run, one, all, now }) {
  db.exec(`CREATE TABLE IF NOT EXISTS reveals(
 id TEXT PRIMARY KEY,slug TEXT REFERENCES workspaces(slug) ON DELETE CASCADE,
 actor TEXT, audience TEXT, item TEXT, fingerprint TEXT, prepared INTEGER,
 available INTEGER, expires INTEGER, removed INTEGER);`);
  const project = (row, item) => {
    const draft = JSON.parse(row.draft),
      rec = draft.maps.find((m) => m.id === item && !m.shared && !m.party);
    const lang = draft.registry.defaultLocale;
    const title = rec?.title[lang],
      description = rec?.summary[lang];
    check(
      title &&
        description &&
        ![...draft.maps, ...draft.sessions].some(
          (m) => rec.image && m.image === rec.image && (m.shared || m.party),
        ),
      'accessible',
      400,
    );
    const bytes =
      rec.image && one('SELECT bytes FROM media WHERE slug=? AND id=?', row.slug, rec.image)?.bytes;
    check(!rec.image || (bytes && hash(bytes) === rec.image), 'media', 409);
    return {
      title,
      description,
      lang,
      image: bytes ? Buffer.from(bytes).toString('base64') : null,
    };
  };
  const active = (slug) =>
    one(
      'SELECT * FROM reveals WHERE slug=? AND available IS NOT NULL AND removed IS NULL AND expires>?',
      slug,
      now(),
    );
  const stop = (slug) =>
    run(
      'UPDATE reveals SET removed=? WHERE slug=? AND removed IS NULL AND available IS NOT NULL',
      now(),
      slug,
    );
  return {
    actions: {
      handoutList({ allow, slug, row, registry, label }) {
        allow('publish');
        const draft = JSON.parse(row.draft);
        const maps = draft.maps.filter((m) => !m.shared && !m.party);
        return {
          items: maps.map((m) => m.id),
          titles: maps.map((m) => m.title[draft.registry.defaultLocale]),
          names: Object.fromEntries(
            registry.memberships
              .filter((m) => m.status === 'active' && m.role === 'player')
              .map((m) => [m.subjectId, label(m.subjectId)]),
          ),
          players: registry.memberships
            .filter((m) => m.status === 'active' && m.role === 'player')
            .map((m) => m.subjectId),
          history: all(
            'SELECT item,audience,available,expires,removed FROM reveals WHERE slug=? AND available IS NOT NULL ORDER BY rowid DESC LIMIT 20',
            slug,
          ),
        };
      },
      rehearse({ allow, slug, row, input, person, registry, fresh }) {
        allow('publish');
        fresh();
        const { item, audience, minutes } = input;
        check(
          [5, 30, 120].includes(minutes) &&
            (audience === 'party' ||
              registry.memberships.some(
                (m) => m.status === 'active' && m.role === 'player' && m.subjectId === audience,
              )),
        );
        const card = project(row, item),
          id = secret();
        run('DELETE FROM reveals WHERE slug=? AND actor=? AND available IS NULL', slug, person);
        run(
          'INSERT INTO reveals VALUES(?,?,?,?,?,?,?,NULL,?,NULL)',
          id,
          slug,
          person,
          audience,
          item,
          hash(JSON.stringify(card)),
          now(),
          minutes * 60000,
        );
        return { id, audience, minutes, card };
      },
      reveal({ allow, slug, row, input, person, fresh }) {
        allow('publish');
        fresh();
        const r = one(
          'SELECT * FROM reveals WHERE slug=? AND actor=? AND id=?',
          slug,
          person,
          input.id,
        );
        check(input.confirm === true && r && r.removed === null);
        if (r.available !== null) {
          check(r.expires > now());
          return { available: r.available };
        }
        check(
          now() < r.prepared + 300000 &&
            hash(JSON.stringify(project(row, r.item))) === r.fingerprint,
          'conflict',
          409,
        );
        stop(slug);
        const available = now();
        run(
          'UPDATE reveals SET available=?,expires=? WHERE id=?',
          available,
          available + r.expires,
          r.id,
        );
        run(
          'DELETE FROM reveals WHERE slug=? AND available IS NOT NULL AND id NOT IN (SELECT id FROM reveals WHERE slug=? AND available IS NOT NULL ORDER BY rowid DESC LIMIT 20)',
          slug,
          slug,
        );
        return { available };
      },
      screen({ allow, slug, row, person, registry, input }) {
        allow('readPrivate');
        const r = active(slug);
        if (
          !r ||
          (person !== r.actor &&
            !(
              registry.memberships.some(
                (m) => m.status === 'active' && m.role === 'player' && m.subjectId === person,
              ) &&
              (r.audience === 'party' || r.audience === person)
            ))
        )
          return {};
        const info = { id: r.id, remaining: r.expires - now() };
        return input.current === r.id ? info : { ...info, card: project(row, r.item) };
      },
      conceal({ allow, slug, input }) {
        allow('publish');
        check(input.confirm === true && active(slug)?.id === input.id && input.id);
        stop(slug);
        return {};
      },
    },
    after(action, { slug }) {
      if (['save', 'accept', 'remove', 'join'].includes(action)) {
        stop(slug);
        run('DELETE FROM reveals WHERE slug=? AND available IS NULL', slug);
      }
      if (action === 'erase') {
        run(
          'DELETE FROM reveals WHERE available IS NULL AND actor NOT IN (SELECT id FROM accounts)',
        );
        run(
          "UPDATE reveals SET removed=? WHERE removed IS NULL AND (actor NOT IN (SELECT id FROM accounts) OR (audience!='party' AND audience NOT IN (SELECT id FROM accounts)))",
          now(),
        );
      }
    },
  };
}
