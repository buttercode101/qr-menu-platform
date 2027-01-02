import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  setupTestDb,
  makeRequest,
  cookieValue,
  cookieHeader,
  jsonBody,
  createGuestRestaurant,
  getMenus,
  createItem,
} from './helpers';

const ctx = setupTestDb('ownership');
after(() => ctx.cleanup());

test('restaurant creation ignores client user_id and keeps ownership private', async () => {
  const { POST } = await import('../src/app/api/restaurants/route');
  const { GET: getRestaurant } = await import('../src/app/api/restaurants/[slug]/route');
  const { get } = await import('../src/lib/db');

  const res = await POST(
    makeRequest('/api/restaurants', {
      method: 'POST',
      body: {
        name: 'Privacy Bistro',
        user_id: 'attacker-supplied-id',
        owner_key: 'attacker-owner-key-123456',
        is_published: false,
      },
    })
  );
  assert.equal(res.status, 200);
  const { slug, id } = await jsonBody<{ slug: string; id: string }>(res);
  const ownerKey = cookieValue(res, 'owner_key');
  assert.ok(ownerKey && ownerKey.length >= 16);

  const row = get<{ user_id: string | null; owner_key: string | null }>(
    'SELECT user_id, owner_key FROM restaurants WHERE id = ?',
    [id]
  );
  assert.equal(row?.user_id || '', '');
  assert.notEqual(row?.owner_key, 'attacker-owner-key-123456');

  const pub = await getRestaurant(
    makeRequest(`/api/restaurants/${slug}`),
    { params: Promise.resolve({ slug }) }
  );
  assert.equal(pub.status, 200);
  const pubData = await jsonBody<{ restaurant: Record<string, unknown> }>(pub);
  assert.equal(pubData.restaurant.name, 'Privacy Bistro');
  assert.equal('user_id' in pubData.restaurant, false);
  assert.equal('owner_key' in pubData.restaurant, false);

  // A different guest key cannot manage the restaurant.
  const intruder = cookieHeader({ owner_key: 'another-key-1234567890' });
  const denied = await (await import('../src/app/api/restaurants/[slug]/route')).PATCH(
    makeRequest(`/api/restaurants/${slug}`, {
      method: 'PATCH',
      body: { name: 'Hijacked' },
      cookie: intruder,
    }),
    { params: Promise.resolve({ slug }) }
  );
  assert.equal(denied.status, 403);

  const patch = await (await import('../src/app/api/restaurants/[slug]/route')).PATCH(
    makeRequest(`/api/restaurants/${slug}`, {
      method: 'PATCH',
      body: { name: 'Renamed Bistro' },
      cookie: cookieHeader({ owner_key: ownerKey }),
    }),
    { params: Promise.resolve({ slug }) }
  );
  assert.equal(patch.status, 200);
});

test('account-owned restaurants bind to the verified session, not request body', async () => {
  const { POST: signup } = await import('../src/app/api/auth/signup/route');
  const { POST: create } = await import('../src/app/api/restaurants/route');
  const { GET: list } = await import('../src/app/api/restaurants/route');
  const { get } = await import('../src/lib/db');

  const s = await signup(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: 'owner@example.com', password: 'StrongPass123!' },
    })
  );
  const session = cookieValue(s, 'session_token')!;
  assert.ok(session);

  // Signup with an existing guest cookie claims the guest restaurants.
  const guest = await createGuestRestaurant('Guest Kitchen');
  assert.equal(guest.res.status, 200);
  const claim = await signup(
    makeRequest('/api/auth/signup', {
      method: 'POST',
      body: { email: 'claimer@example.com', password: 'StrongPass123!' },
      cookie: guest.cookie,
    })
  );
  const claimSession = cookieValue(claim, 'session_token')!;
  const claimList = await list(
    makeRequest('/api/restaurants', { cookie: cookieHeader({ session_token: claimSession }) })
  );
  const claimData = await jsonBody<{ restaurants: { slug: string }[] }>(claimList);
  assert.ok(claimData.restaurants.some(r => r.slug === guest.slug));

  const res = await create(
    makeRequest('/api/restaurants', {
      method: 'POST',
      body: { name: 'Owned Place', user_id: 'some-other-user' },
      cookie: cookieHeader({ session_token: session }),
    })
  );
  assert.equal(res.status, 200);
  const { id, slug } = await jsonBody<{ id: string; slug: string }>(res);
  // A logged-in user does not get a guest recovery key.
  assert.equal(cookieValue(res, 'owner_key'), null);

  const row = get<{ user_id: string }>('SELECT user_id FROM restaurants WHERE id = ?', [id]);
  const user = get<{ id: string }>("SELECT id FROM users WHERE email = 'owner@example.com'")!;
  assert.equal(row?.user_id, user.id);
  assert.notEqual(row?.user_id, 'some-other-user');

  // Without the session, cannot read owner menus.
  const menusDenied = await (await import('../src/app/api/restaurants/[slug]/menus/route')).GET(
    makeRequest(`/api/restaurants/${slug}/menus`),
    { params: Promise.resolve({ slug }) }
  );
  assert.equal(menusDenied.status, 403);
});

test('recovery key rotation invalidates the old key and updates the cookie', async () => {
  const { POST: create } = await import('../src/app/api/restaurants/route');
  const { POST: rotate } = await import('../src/app/api/restaurants/[slug]/access/route');
  const { PATCH: patch } = await import('../src/app/api/restaurants/[slug]/route');

  // Two restaurants created by the same guest browser share a recovery key.
  const first = await createGuestRestaurant('First Group');
  const secondRes = await create(
    makeRequest('/api/restaurants', {
      method: 'POST',
      body: { name: 'Second Group' },
      cookie: first.cookie,
    })
  );
  const second = await jsonBody<{ slug: string }>(secondRes);
  assert.equal(cookieValue(secondRes, 'owner_key'), first.ownerKey);

  const rotated = await rotate(
    makeRequest(`/api/restaurants/${first.slug}/access`, {
      method: 'POST',
      cookie: first.cookie,
    }),
    { params: Promise.resolve({ slug: first.slug }) }
  );
  assert.equal(rotated.status, 200);
  const newKey = cookieValue(rotated, 'owner_key');
  assert.ok(newKey && newKey !== first.ownerKey);

  const oldKeyRes = await patch(
    makeRequest(`/api/restaurants/${first.slug}`, {
      method: 'PATCH',
      body: { name: 'Should Fail' },
      cookie: first.cookie,
    }),
    { params: Promise.resolve({ slug: first.slug }) }
  );
  assert.equal(oldKeyRes.status, 403);

  const newKeyRes = await patch(
    makeRequest(`/api/restaurants/${second.slug}`, {
      method: 'PATCH',
      body: { name: 'Second Renamed' },
      cookie: cookieHeader({ owner_key: newKey }),
    }),
    { params: Promise.resolve({ slug: second.slug }) }
  );
  assert.equal(newKeyRes.status, 200);

  const anonRotate = await rotate(
    makeRequest(`/api/restaurants/${first.slug}/access`, { method: 'POST' }),
    { params: Promise.resolve({ slug: first.slug }) }
  );
  assert.equal(anonRotate.status, 403);
});

test('draft menus stay private until published', async () => {
  const guest = await createGuestRestaurant('Draft Diner');
  const { data } = await getMenus(guest.slug, guest.cookie);
  const mainMenuId = data.menus[0].id;

  // Main menu is published by default and readable publicly.
  const { POST: createMenu } = await import('../src/app/api/restaurants/[slug]/menus/route');
  const draftRes = await createMenu(
    makeRequest(`/api/restaurants/${guest.slug}/menus`, {
      method: 'POST',
      body: { title: 'Winter Draft', is_published: false },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ slug: guest.slug }) }
  );
  assert.equal(draftRes.status, 200);
  const draftId = (await jsonBody<{ id: string }>(draftRes)).id;

  const addMain = await createItem(mainMenuId, { name: 'Public Dish', price: 10 }, guest.cookie);
  assert.equal(addMain.res.status, 200);
  const addDraft = await createItem(draftId, { name: 'Secret Dish', price: 12 }, guest.cookie);
  assert.equal(addDraft.res.status, 200);

  const { GET: publicMenu } = await import('../src/app/api/public/menu/[slug]/route');
  const pub = await publicMenu(makeRequest(`/api/public/menu/${guest.slug}`), {
    params: Promise.resolve({ slug: guest.slug }),
  });
  const pubData = await jsonBody<{ menus: { id: string; items: { name: string }[] }[] }>(pub);
  assert.equal(pubData.menus.length, 1);
  assert.equal(pubData.menus[0].id, mainMenuId);
  assert.equal(pubData.menus[0].items.some(i => i.name === 'Secret Dish'), false);

  const { GET: menuItems } = await import('../src/app/api/restaurants/[slug]/menu/[menuId]/items/route');
  const pubItems = await menuItems(
    makeRequest(`/api/restaurants/${guest.slug}/menu/${mainMenuId}/items`),
    { params: Promise.resolve({ slug: guest.slug, menuId: mainMenuId }) }
  );
  assert.equal(pubItems.status, 200);

  const draftAnon = await menuItems(
    makeRequest(`/api/restaurants/${guest.slug}/menu/${draftId}/items`),
    { params: Promise.resolve({ slug: guest.slug, menuId: draftId }) }
  );
  assert.equal(draftAnon.status, 404);

  const draftOwner = await menuItems(
    makeRequest(`/api/restaurants/${guest.slug}/menu/${draftId}/items`, { cookie: guest.cookie }),
    { params: Promise.resolve({ slug: guest.slug, menuId: draftId }) }
  );
  assert.equal(draftOwner.status, 200);

  // Menu ID from another restaurant cannot be fetched under this slug.
  const cross = await menuItems(
    makeRequest(`/api/restaurants/other-slug/menu/${mainMenuId}/items`),
    { params: Promise.resolve({ slug: 'other-slug', menuId: mainMenuId }) }
  );
  assert.equal(cross.status, 404);

  // Publishing makes the menu public.
  const { PATCH: patchMenu } = await import('../src/app/api/restaurants/[slug]/menus/[menuId]/route');
  const publish = await patchMenu(
    makeRequest(`/api/restaurants/${guest.slug}/menus/${draftId}`, {
      method: 'PATCH',
      body: { is_published: true },
      cookie: guest.cookie,
    }),
    { params: Promise.resolve({ slug: guest.slug, menuId: draftId }) }
  );
  assert.equal(publish.status, 200);
  const draftPublicNow = await menuItems(
    makeRequest(`/api/restaurants/${guest.slug}/menu/${draftId}/items`),
    { params: Promise.resolve({ slug: guest.slug, menuId: draftId }) }
  );
  assert.equal(draftPublicNow.status, 200);
});
