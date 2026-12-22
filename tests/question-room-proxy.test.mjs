import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/question-room.js';
import { issueSession } from '../functions/api/_gallery-auth.js';

// The Pages function that forwards to the question-room worker must
// never trust the caller: when a gallery session exists, the session
// user wins over any user the request body or URL claims to be, so
// the test login cannot pass the worker's dev guards by sending
// user: "Alex". Without a session the request passes through
// untouched, keeping the site's no-auth design.

const SECRET = 'test-gallery-session-secret';
const ORIGIN = 'https://chloe-and-alex.pages.dev';

function makeRoom(calls) {
  return {
    idFromName: () => 'room-id',
    get: () => ({
      fetch: async request => {
        const body = request.method === 'POST' ? await request.json().catch(() => null) : null;
        calls.push({ method: request.method, url: request.url, body });
        return new Response(JSON.stringify({ ok: true }), {
          status: 200, headers: { 'content-type': 'application/json' }
        });
      }
    })
  };
}

function env(room) {
  return { GALLERY_SESSION_SECRET: SECRET, QUESTION_ROOM: room };
}

async function sessionCookie(user) {
  const token = await issueSession(user, SECRET);
  return `gallery_session=${token}`;
}

function postRequest(body, cookie) {
  const headers = { 'content-type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  return new Request(`${ORIGIN}/api/question-room`, {
    method: 'POST', headers, body: JSON.stringify(body)
  });
}

function getRequest(query, cookie) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  return new Request(`${ORIGIN}/api/question-room${query}`, { headers });
}

test('a signed-in dev cannot spoof Alex in a POST body', async () => {
  const calls = [];
  const cookie = await sessionCookie('dev');
  const res = await onRequest({
    request: postRequest({ action: 'mood', user: 'Alex', date: '2026-12-22', mood: '😊' }, cookie),
    env: env(makeRoom(calls))
  });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.user, 'dev');
});

test('a signed-in Alex cannot spoof Chloe in a POST body', async () => {
  const calls = [];
  const cookie = await sessionCookie('Alex');
  await onRequest({
    request: postRequest({ action: 'mood', user: 'Chloe', date: '2026-12-22', mood: '😊' }, cookie),
    env: env(makeRoom(calls))
  });
  assert.equal(calls[0].body.user, 'Alex');
});

test('a POST with no session user still passes the body through', async () => {
  const calls = [];
  await onRequest({
    request: postRequest({ action: 'mood', user: 'Alex', date: '2026-12-22', mood: '😊' }),
    env: env(makeRoom(calls))
  });
  assert.equal(calls[0].body.user, 'Alex');
});

test('a POST body with no user gains the session user', async () => {
  const calls = [];
  const cookie = await sessionCookie('dev');
  await onRequest({
    request: postRequest({ action: 'mood', date: '2026-12-22', mood: '😊' }, cookie),
    env: env(makeRoom(calls))
  });
  assert.equal(calls[0].body.user, 'dev');
});

test('a signed-in dev cannot spoof a partner in ?user= on a GET', async () => {
  const calls = [];
  const cookie = await sessionCookie('dev');
  const res = await onRequest({
    request: getRequest('?view=mood&user=Chloe', cookie),
    env: env(makeRoom(calls))
  });
  assert.equal(res.status, 200);
  assert.equal(new URL(calls[0].url).searchParams.get('user'), 'dev');
});

test('a GET with no session leaves ?user= alone', async () => {
  const calls = [];
  await onRequest({
    request: getRequest('?view=mood&user=Chloe'),
    env: env(makeRoom(calls))
  });
  assert.equal(new URL(calls[0].url).searchParams.get('user'), 'Chloe');
});
