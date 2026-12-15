import {test} from 'node:test';
import assert from 'node:assert/strict';
import reader, {membership} from '../netlify/functions/reader.mjs';

test('only active, unexpired administrative grants qualify', () => {
  const grant = {plan:'intelligence', status:'active', expires_at:'2030-01-01'};
  const now = Date.parse('2026-01-01');
  assert.equal(membership({user_metadata:{cerf_membership:grant}}, now), 'free');
  assert.equal(membership({app_metadata:{cerf_membership:grant}}, now), 'intelligence');
  for (const change of [{status:'canceled'}, {expires_at:'2020-01-01'}, {expires_at:null}])
    assert.equal(membership({app_metadata:{cerf_membership:{...grant,...change}}}, now), 'free');
});

test('private account reads require Identity verification and exclude personal fields', async t => {
  const url = 'https://thecerfreport.com/.netlify/functions/reader';
  const request = () => new Request(url, {headers:{cookie:'nf_jwt=example'}});
  assert.equal((await reader(new Request(url))).status, 401);
  assert.equal((await reader(new Request(url,{method:'PUT'}))).status, 405);
  const lookup = t.mock.method(globalThis, 'fetch', async () => new Response(null,{status:401}));
  assert.equal((await reader(request())).status, 401);
  lookup.mock.mockImplementation(async () => Response.json({id:'one',confirmed_at:'2026-01-01',
    email:'test@example.invalid', user_metadata:{cerf_topics:[],plan:'intelligence'}}));
  const result = await reader(request());
  assert.match(result.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await result.json(), {id:'one',topics:[],hiddenSources:[],language:'en',plan:'free'});
  lookup.mock.mockImplementation(async () => Response.json({id:'one',confirmed_at:'2026-01-01',
    user_metadata:{cerf_language:'es',cerf_hidden_sources:['NPR',false,42]}}));
  const saved=await (await reader(request())).json();
  assert.equal(saved.language,'es');
  assert.deepEqual(saved.hiddenSources,['NPR']);
});
