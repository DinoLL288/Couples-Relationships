import { getGalleryUser, json, sameOrigin } from './_gallery-auth.js';

// These routes have separate session, callback, widget or subscription flows.
// The GitHub-backed features use the signed login cookie, never a local user name.
const independent = new Set([
  'auth/login', 'auth/logout', 'auth/session', 'calendar-feed.ics', 'calendar-sync',
  'gallery', 'google-auth', 'question-room', 'shared-accounts', 'sticker-photo',
  'trackers', 'vault', 'world', 'youtube-config', 'youtube-videos'
]);

export async function onRequest(context) {
  const { request, env, data, next } = context;
  const path = new URL(request.url).pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
  if (independent.has(path)) return next();
  const account = await getGalleryUser(request, env);
  if (!account) return json({error: 'Sign in again to sync shared pages.'}, 401);
  if (!['GET','HEAD'].includes(request.method) && !sameOrigin(request)) {
    return json({error: 'Request rejected.'}, 403);
  }
  data.account = account;
  const result = await next();
  const headers = new Headers(result.headers);
  headers.set('Cache-Control', 'private, no-store');
  return new Response(result.body, {status:result.status, statusText:result.statusText, headers});
}
