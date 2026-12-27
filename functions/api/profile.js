import { json } from './_gallery-auth.js';

const USERS = new Set(['Chloe', 'Alex']);
const TYPES = new Map([
  ['webp', 'image/webp'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'],
  ['png', 'image/png'], ['gif', 'image/gif']
]);

function pictureUrl(user, ext, sha) {
  return '/api/profile?' + new URLSearchParams({user, image:ext, v:sha || ''});
}

// Keep the repository credential and GitHub's short-lived download URLs on the server.
export async function onRequestGet({request, env}) {
  const params = new URL(request.url).searchParams;
  const user = params.get('user');
  const ext = params.get('image');
  if (!USERS.has(user) || (ext !== null && !TYPES.has(ext))) return json({url:null}, 400);
  if (!env.GITHUB_REPO || !env.GITHUB_TOKEN) return json({url:null}, 503);
  const folder = 'https://api.github.com/repos/' + env.GITHUB_REPO + '/contents/data/profiles';
  const ref = '?ref=' + encodeURIComponent(env.GITHUB_BRANCH || 'main');
  const headers = {
    Authorization: 'Bearer ' + env.GITHUB_TOKEN,
    Accept: ext ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    'User-Agent': 'cf-pages-profile'
  };
  try {
    const response = await fetch(folder + (ext ? '/' + user + '.' + ext : '') + ref, {headers});
    if (!response.ok) return json({url:null}, response.status === 404 ? 404 : 502);
    if (ext) return new Response(response.body, {headers:{
      'Content-Type': TYPES.get(ext), 'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff', 'Cross-Origin-Resource-Policy':'same-origin'
    }});
    const files = await response.json();
    for (const type of TYPES.keys()) {
      const file = files.find(item => item.name === user + '.' + type);
      if (file) return json({url:pictureUrl(user, type, file.sha)});
    }
    return json({url:null});
  } catch {
    return json({error:'Could not load the profile picture.'}, 502);
  }
}

export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    const formData = await request.formData();
    const file = formData.get('avatar');
    const user = formData.get('user');

    if (!file || typeof file === 'string' || !USERS.has(user) || user !== context.data.account) {
      return new Response(JSON.stringify({ error: 'Missing file or user' }), {
        status: 400,
        headers: { 'content-type': 'application/json' }
      });
    }

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!TYPES.has(ext)) return json({ error: 'Choose a JPEG, PNG, WebP or GIF.' }, 400);
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const content = btoa(binary);

    const filename = `data/profiles/${user}.${ext}`;

    const repo = env.GITHUB_REPO;
    const token = env.GITHUB_TOKEN;
    const branch = env.GITHUB_BRANCH || 'main';

    if (!repo || !token) {
      return new Response(JSON.stringify({ error: 'Missing GITHUB_REPO or GITHUB_TOKEN' }), {
        status: 500,
        headers: { 'content-type': 'application/json' }
      });
    }

    const headers = {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'cf-pages-profile'
    };

    // Try to delete old extensions
    for (const oldExt of ['jpg', 'jpeg', 'png', 'webp', 'gif']) {
      if (oldExt === ext) continue;
      try {
        const getOld = await fetch(`https://api.github.com/repos/${repo}/contents/data/profiles/${user}.${oldExt}?ref=${branch}`, { headers });
        if (getOld.status === 200) {
          const oldJson = await getOld.json();
          await fetch(`https://api.github.com/repos/${repo}/contents/data/profiles/${user}.${oldExt}`, {
            method: 'DELETE',
            headers,
            body: JSON.stringify({ message: `Remove old profile pic for ${user}`, sha: oldJson.sha, branch })
          });
        }
      } catch (e) {}
    }

    let sha = null;
    const getRes = await fetch(`https://api.github.com/repos/${repo}/contents/${filename}?ref=${branch}`, { headers });
    if (getRes.status === 200) {
      const getJson = await getRes.json();
      sha = getJson.sha;
    }

    const body = {
      message: `Update profile picture for ${user}`,
      content: content,
      branch: branch
    };
    if (sha) body.sha = sha;

    const res = await fetch(`https://api.github.com/repos/${repo}/contents/${filename}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body)
    });

    const json = await res.json();
    if (!res.ok) {
      return new Response(JSON.stringify({ error: json.message || 'GitHub API error' }), {
        status: res.status,
        headers: { 'content-type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ ok: true, url: pictureUrl(user, ext, json.content?.sha) }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { 'content-type': 'application/json' }
    });
  }
}
