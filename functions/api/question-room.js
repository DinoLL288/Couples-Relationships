import { getGalleryUser } from './_gallery-auth.js';

// Live question-room proxy: forwards the request to the question-room
// Durable Object (including the WebSocket upgrade). The room itself
// takes identity from the request body, so when the caller is signed
// in, the signed-in session wins: a signed-in dev cannot act as Alex
// or Chloe by sending their name in the body or in ?user=, and a
// signed-in partner cannot be downgraded to someone else. Without a
// session the request passes through untouched, exactly as before.
export async function onRequest(context) {
  const { env, request } = context;
  if (!env.QUESTION_ROOM) {
    return new Response(JSON.stringify({ error: 'Live question room is not configured yet' }), {
      status: 503,
      headers: { 'content-type': 'application/json' }
    });
  }
  const id = env.QUESTION_ROOM.idFromName('couples-relationships-question-night');
  const room = env.QUESTION_ROOM.get(id);
  const sessionUser = await getGalleryUser(request, env);
  if (!sessionUser) return room.fetch(request);

  const url = new URL(request.url);
  const queryUser = url.searchParams.get('user');
  if (queryUser && queryUser !== sessionUser) url.searchParams.set('user', sessionUser);
  const urlChanged = url.href !== request.url;

  const contentType = request.headers.get('content-type') || '';
  if (request.method === 'POST' && contentType.includes('application/json')) {
    let body = null;
    try { body = await request.clone().json(); } catch { body = null; }
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      for (const key of ['user', 'uploader', 'author']) {
        if (typeof body[key] === 'string') body[key] = sessionUser;
      }
      // A body with no actor at all still belongs to the signed-in
      // user: without this the worker would see no one, and the dev
      // guards — which check for user === 'dev' — would never fire.
      if (typeof body.user !== 'string') body.user = sessionUser;
      return room.fetch(new Request(url, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify(body)
      }));
    }
    // Unparseable JSON: forward the untouched original request.
    if (urlChanged) return room.fetch(new Request(url, request));
    return room.fetch(request);
  }

  if (urlChanged) return room.fetch(new Request(url, request));
  return room.fetch(request);
}
