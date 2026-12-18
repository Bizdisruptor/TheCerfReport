import {test} from 'node:test';
import assert from 'node:assert/strict';
import {persistentIdentityCookieWrites,sessionFetch,ensureAccessCookie} from '../identity-session.js';

test('Identity cookies are promoted from tab-only to persistent first-party cookies', () => {
  const writes = persistentIdentityCookieWrites('other=x; nf_jwt=abc.def; nf_refresh=refresh-token', 3600);
  assert.deepEqual(writes, [
    'nf_jwt=abc.def; path=/; secure; samesite=lax; max-age=3600',
    'nf_refresh=refresh-token; path=/; secure; samesite=lax; max-age=3600'
  ]);
});

test('unrelated cookies are never rewritten', () => {
  assert.deepEqual(persistentIdentityCookieWrites('analytics=example'), []);
});

test('parallel expired Brief requests share one renewal and retry once', async () => {
  let refreshes=0,accepted=0;
  const send=sessionFetch(async()=>{refreshes++;return true},async(url,options)=>{
    assert.equal(url,'/news/briefs');
    assert.equal(options.body,'article');
    if(!refreshes)return {status:401};
    accepted++;
    return {status:200};
  });
  const responses=await Promise.all([1,2].map(()=>send('/news/briefs',{method:'POST',body:'article'})));
  assert.deepEqual(responses.map(r=>r.status),[200,200]);
  assert.equal(refreshes,1);
  assert.equal(accepted,2);
});

test('no POST replay on pending, quota, server failure or unsuccessful renewal', async () => {
  for(const status of [202,401,429,503]){
    let sends=0;
    const send=sessionFetch(async()=>false,async()=>{sends++;return {status}});
    assert.equal((await send('/news/briefs',{method:'POST'})).status,status);
    assert.equal(sends,1);
  }
});

test('repair a missing access cookie only for the matching saved login', () => {
  const token={access_token:'abc.def.ghi',refresh_token:'a+b/c'};
  const doc={cookie:'pref=yes; nf_refresh=a%2Bb%2Fc'};
  assert.equal(ensureAccessCookie(doc,()=>token),true);
  assert.equal(doc.cookie,'nf_jwt=abc.def.ghi; path=/; secure; samesite=lax; max-age=2592000');
  assert.equal(ensureAccessCookie(doc,()=>assert.fail('unnecessary storage read')),true);
  for(const cookie of ['', 'nf_refresh=other', 'nf_refresh=']){
    const cleared={cookie};
    assert.equal(ensureAccessCookie(cleared,()=>token),false);
    assert.equal(cleared.cookie,cookie);
  }
  for(const invalid of [null,{}, {...token,access_token:'abc; path=/'}]){
    assert.equal(ensureAccessCookie({cookie:'nf_refresh=a%2Bb%2Fc'},()=>invalid),false);
  }
});
