import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {onRequest} from '../functions/api/_middleware.js';
import {issueSession} from '../functions/api/_gallery-auth.js';
import {onRequestGet} from '../functions/api/profile.js';
import {onRequest as dataRoute} from '../functions/data/[[path]].js';

const env={GALLERY_SESSION_SECRET:crypto.randomUUID(), GITHUB_REPO:'example/test',GITHUB_TOKEN:'fixture'};
function context(path,options={}){
  const request=new Request('https://site.test/api/'+path,options);
  return {env,request,data:{},next:()=>new Response('ok')};
}
test('Pages does not publish data files',()=>{
  const routes=JSON.parse(readFileSync('_routes.json','utf8'));
  assert.ok(routes.include.includes('/data/*'));
  assert.equal(dataRoute().status,404);
});
test('every GitHub-backed API requires a signed session except the separately verified feed',async()=>{
  for(const name of readdirSync('functions/api').filter(f=>f.endsWith('.js')&&f!=='calendar-feed.ics.js')){
    if(!readFileSync('functions/api/'+name,'utf8').includes('api.github.com'))continue;
    const response=await onRequest(context(name.slice(0,-3)));
    assert.equal(response.status,401,name);
  }
  for(const path of ['auth/login','auth/session','calendar-feed.ics','trackers']) {
    assert.equal((await onRequest(context(path))).status,200);
  }
});
test('signed private requests work without caching and cross-origin writes are rejected',async()=>{
  const cookie='gallery_session='+await issueSession('Alex',env.GALLERY_SESSION_SECRET);
  const ctx=context('calendar',{headers:{cookie}});
  const res=await onRequest(ctx);
  assert.equal(res.status,200);
  assert.equal(ctx.data.account,'Alex');
  assert.match(res.headers.get('cache-control'),/no-store/);
  for(const origin of ['https://site.test','https://other.test']){
    const write=context('calendar',{method:'POST',headers:{cookie,origin}});
    assert.equal((await onRequest(write)).status,origin==='https://site.test'?200:403);
  }
});
test('profile uses only a local image address and streams authenticated GitHub content',async t=>{
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer fixture');
    if(url.includes('Alex.webp'))return new Response('image bytes');
    return Response.json([{name:'Alex.webp',sha:'example',download_url:'https://example.invalid/temporary'}]);
  });
  const {url}=await (await onRequestGet(context('profile?user=Alex'))).json();
  assert.equal(url,'/api/profile?user=Alex&image=webp&v=example');
  const img=await onRequestGet(context(url.slice(5)));
  assert.equal(img.headers.get('content-type'),'image/webp');
  assert.equal(await img.text(),'image bytes');
});
