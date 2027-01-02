import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, makeRequest, cookieValue, cookieHeader, jsonBody } from './helpers';

const ctx = setupTestDb('auth');
after(() => ctx.cleanup());

test('signup enforces password policy and normalizes email', async () => {
  const { POST } = await import('../src/app/api/auth/signup/route');

  const short = await POST(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: 'ada@example.com', password: 'short1' },
    })
  );
  assert.equal(short.status, 400);

  const noDigit = await POST(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: 'ada@example.com', password: 'onlyletters' },
    })
  );
  assert.equal(noDigit.status, 400);

  const ok = await POST(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: '  Ada@Example.com ', password: 'StrongPass123!', name: 'Ada' },
    })
  );
  assert.equal(ok.status, 200);
  const token = cookieValue(ok, 'session_token');
  assert.ok(token && token.length >= 32);
  const data = await jsonBody<{ email: string }>(ok);
  assert.equal(data.email, 'ada@example.com');

  const dup = await POST(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: 'ada@example.com', password: 'StrongPass123!' },
    })
  );
  assert.equal(dup.status, 409);
});

test('login, me, password verification and legacy hash upgrade', async () => {
  const { POST: signup } = await import('../src/app/api/auth/signup/route');
  const { POST: login } = await import('../src/app/api/auth/login/route');
  const { GET: me } = await import('../src/app/api/auth/me/route');
  const { get, run } = await import('../src/lib/db');

  const signupRes = await signup(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: 'grace@example.com', password: 'StrongPass123!' },
    })
  );
  assert.equal(signupRes.status, 200);

  const bad = await login(
    makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'grace@example.com', password: 'WrongPass123!' },
    })
  );
  assert.equal(bad.status, 401);

  const ok = await login(
    makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'GRACE@example.com', password: 'StrongPass123!' },
    })
  );
  assert.equal(ok.status, 200);
  const token = cookieValue(ok, 'session_token')!;
  assert.ok(token);

  const meRes = await me(makeRequest('/api/auth/me', { cookie: cookieHeader({ session_token: token }) }));
  const meData = await jsonBody<{ user: { email: string } | null }>(meRes);
  assert.equal(meData.user?.email, 'grace@example.com');

  // Existing account with a shorter legacy password can still sign in.
  const { hashPassword } = await import('../src/lib/auth');
  const legacyHash = hashPassword('old123');
  run(
    "INSERT INTO users (id, email, name, password_hash) VALUES (?, 'legacy@example.com', 'Legacy', ?)",
    [crypto.randomUUID(), legacyHash]
  );
  const legacy = await login(
    makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'legacy@example.com', password: 'old123' },
    })
  );
  assert.equal(legacy.status, 200);

  const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE email = 'legacy@example.com'");
  assert.ok(row?.password_hash.startsWith('scrypt$'));
});

test('logout and revoke-all sessions invalidate tokens', async () => {
  const { POST: signup } = await import('../src/app/api/auth/signup/route');
  const { POST: logout } = await import('../src/app/api/auth/logout/route');
  const { DELETE: revoke } = await import('../src/app/api/auth/sessions/route');
  const { GET: me } = await import('../src/app/api/auth/me/route');
  const { getAll, run } = await import('../src/lib/db');

  const s1 = await signup(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: 'linus@example.com', password: 'StrongPass123!' },
    })
  );
  const t1 = cookieValue(s1, 'session_token')!;
  const { POST: login } = await import('../src/app/api/auth/login/route');
  const l2 = await login(
    makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'linus@example.com', password: 'StrongPass123!' },
    })
  );
  const t2 = cookieValue(l2, 'session_token')!;
  assert.notEqual(t1, t2);

  const out = await logout(
    makeRequest('/api/auth/logout', {
      method: 'POST',
      cookie: cookieHeader({ session_token: t1 }),
    })
  );
  assert.equal(out.status, 200);
  const meAfterOut = await me(makeRequest('/api/auth/me', { cookie: cookieHeader({ session_token: t1 }) }));
  assert.equal((await jsonBody<{ user: unknown }>(meAfterOut)).user, null);

  const rev = await revoke(
    makeRequest('/api/auth/sessions', {
      method: 'DELETE',
      cookie: cookieHeader({ session_token: t2 }),
    })
  );
  assert.equal(rev.status, 200);
  const meAfterRevoke = await me(makeRequest('/api/auth/me', { cookie: cookieHeader({ session_token: t2 }) }));
  assert.equal((await jsonBody<{ user: unknown }>(meAfterRevoke)).user, null);
  assert.equal(getAll('SELECT token FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ?)', ['linus@example.com']).length, 0);

  // Prune expired sessions on next login.
  const uid = (await import('../src/lib/db')).get<{ id: string }>(
    "SELECT id FROM users WHERE email = 'linus@example.com'"
  )!.id;
  run("INSERT INTO sessions (token, user_id, expires_at) VALUES ('expired-token', ?, '2000-01-01T00:00:00.000Z')", [uid]);
  await login(
    makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'linus@example.com', password: 'StrongPass123!' },
    })
  );
  assert.equal(getAll('SELECT token FROM sessions WHERE token = ?', ['expired-token']).length, 0);
});
