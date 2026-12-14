import { randomBytes, createHash } from 'node:crypto';

// Only explicit contact codes connect accounts. No lookup by email or provider ID.
export function profiles({ db, run, one, all, now }, check) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS profiles (
 person TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 name TEXT NOT NULL, bio TEXT NOT NULL, revision INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS contacts (
 source TEXT REFERENCES accounts(id) ON DELETE CASCADE,
 target TEXT REFERENCES accounts(id) ON DELETE CASCADE,
 PRIMARY KEY(source,target), CHECK(source<>target));
 CREATE INDEX IF NOT EXISTS followers ON contacts(target);
 CREATE TABLE IF NOT EXISTS contact_codes (
 person TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 digest TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);`);
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  const profile = (person) =>
    one('SELECT name,bio,revision FROM profiles WHERE person=?', person) ?? {
      name: '',
      bio: '',
      revision: 0,
    };
  const label = (person) =>
    [profile(person).name, '✦', digest(person).slice(0, 6)].filter(Boolean).join(' ');
  function people(person) {
    return all(
      `SELECT target AS id,1 AS following,EXISTS(SELECT 1 FROM contacts b WHERE b.source=a.target AND b.target=a.source) AS follower FROM contacts a WHERE source=?
 UNION ALL SELECT source,0,1 FROM contacts a WHERE target=? AND NOT EXISTS(SELECT 1 FROM contacts b WHERE b.source=a.target AND b.target=a.source)`,
      person,
      person,
    ).map(({ id, following, follower }) => ({
      id,
      name: label(id),
      following: !!following,
      follower: !!follower,
      ...(following && follower ? { bio: profile(id).bio } : {}),
    }));
  }
  function follow(person, target) {
    check(
      target !== person &&
        !one('SELECT 1 FROM contacts WHERE source=? AND target=?', person, target),
      'contactInvalid',
      400,
    );
    check(
      one('SELECT count(*) n FROM contacts WHERE source=?', person).n < 100 &&
        one('SELECT count(*) n FROM contacts WHERE target=?', target).n < 100,
      'quota',
      413,
    );
    run('INSERT INTO contacts VALUES (?,?)', person, target);
  }
  const actions = {
    saveProfile(person, { name, bio, revision }) {
      check(
        typeof name === 'string' &&
          name.trim() &&
          name.length <= 48 &&
          !/[\p{Cc}\p{Cf}]/u.test(name) &&
          typeof bio === 'string' &&
          bio.length <= 400,
        'invalid',
        400,
      );
      check(profile(person).revision === revision, 'conflict', 409);
      run(
        'INSERT INTO profiles VALUES (?,?,?,?) ON CONFLICT(person) DO UPDATE SET name=excluded.name,bio=excluded.bio,revision=excluded.revision',
        person,
        name.trim(),
        bio.trim(),
        revision + 1,
      );
      return {};
    },
    contactCode(person) {
      const code = randomBytes(18).toString('base64url');
      run('DELETE FROM contact_codes WHERE person=? OR expires<=?', person, now());
      run('INSERT INTO contact_codes VALUES (?,?,?)', person, digest(code), now() + 86400000);
      return { code };
    },
    revokeCode(person) {
      run('DELETE FROM contact_codes WHERE person=?', person);
      return {};
    },
    follow(person, { code }) {
      check(typeof code === 'string' && code.length === 24, 'contactInvalid', 400);
      const contact = one(
        'SELECT person FROM contact_codes WHERE digest=? AND expires>?',
        digest(code),
        now(),
      );
      check(contact, 'contactInvalid', 400);
      follow(person, contact.person);
      run('DELETE FROM contact_codes WHERE person=?', contact.person);
      return {};
    },
    followBack(person, { target }) {
      check(one('SELECT 1 FROM contacts WHERE source=? AND target=?', target, person));
      follow(person, target);
      return {};
    },
    unfollow(person, { target }) {
      run('DELETE FROM contacts WHERE source=? AND target=?', person, target);
      return {};
    },
    removeFollower(person, { target }) {
      run('DELETE FROM contacts WHERE source=? AND target=?', target, person);
      return {};
    },
  };
  return {
    label,
    actions,
    home: (person) => ({
      profile: profile(person),
      contacts: people(person),
      codeExpires: one(
        'SELECT expires FROM contact_codes WHERE person=? AND expires>?',
        person,
        now(),
      )?.expires,
    }),
  };
}
