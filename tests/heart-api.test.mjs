import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/heart.js';

// The heart keepsakes API talks to GitHub; here fetch is stubbed so
// the handler can be exercised end to end. The actor comes from the
// request body when there is no session, the same fallback the
// endpoint itself uses.

function b64(text) {
  return Buffer.from(text, 'utf8').toString('base64');
}

function makeFetch(initialStore) {
  let current = initialStore;
  const puts = [];
  const fetchStub = async function (url, options) {
    const method = (options && options.method) || 'GET';
    if (method === 'GET') {
      if (current === null) {
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }
      return new Response(JSON.stringify({
        content: b64(JSON.stringify(current)),
        sha: 'abc123'
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    const body = JSON.parse(options.body);
    puts.push(body);
    current = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
    return new Response(JSON.stringify({ content: { sha: 'newsha' } }), {
      status: 200, headers: { 'content-type': 'application/json' }
    });
  };
  return { fetchStub, puts, savedStore: () => current };
}

function seedStore() {
  return {
    jar: [],
    quizzes: [
      { id: 'q-alex', question: 'Alex asks?', answer: 'A', author: 'Alex', guesses: {}, createdAt: '2026-12-01T00:00:00.000Z' },
      { id: 'q-dev', question: 'Dev asks?', answer: 'B', author: 'dev', guesses: {}, createdAt: '2026-12-01T00:00:00.000Z' }
    ]
  };
}

const env = { GITHUB_REPO: 'DinoLL288/Couples-Relationships', GITHUB_TOKEN: 'test-token', GITHUB_BRANCH: 'main' };

async function postGuess(stub, id, author, guess) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = stub;
  try {
    const res = await onRequestPost({
      request: new Request('https://example.com/api/heart', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'quizzes', action: 'guess', id, author, guess })
      }),
      env
    });
    return { status: res.status, json: await res.json() };
  } finally {
    globalThis.fetch = realFetch;
  }
}

test('dev cannot guess on a partner’s quiz, but can guess on its own', async () => {
  const github = makeFetch(seedStore());
  // A guess on Alex's quiz would land on the couple's quiz itself.
  const blocked = await postGuess(github.fetchStub, 'q-alex', 'dev', 'My guess');
  assert.equal(blocked.status, 403);
  assert.equal(github.puts.length, 0);
  assert.deepEqual(github.savedStore().quizzes[0].guesses, {});
  // Dev's own quiz is fair game.
  const own = await postGuess(github.fetchStub, 'q-dev', 'dev', 'My guess');
  assert.equal(own.status, 200);
  assert.equal(github.puts.length, 1);
  assert.equal(github.savedStore().quizzes[1].guesses.dev, 'My guess');
  // And a partner guessing on their own quiz is unaffected.
  const partner = await postGuess(github.fetchStub, 'q-alex', 'Alex', 'A');
  assert.equal(partner.status, 200);
  assert.equal(github.savedStore().quizzes[0].guesses.Alex, 'A');
});
