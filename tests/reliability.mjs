import test from 'node:test';
import assert from 'node:assert/strict';
import {serveBriefs} from '../netlify/functions/cerf-briefs.mjs';
import {serveNews as handler,balancedPublish,sameStory,fresh} from '../netlify/functions/cerf-news.mjs';
import {generateBriefs} from '../netlify/functions/refresh-briefs.mjs';
import {refresh} from '../netlify/functions/refresh-news.mjs';
const now=Date.now(),hour=3600000;
const article={date:now-1000,language:'en',category:'world',title:'Trade talks end',source:'AP via NPR',publication:'NPR',url:'https://npr.org/a',context:['The two delegations ended talks on Monday.'],summary:{kind:'publisher',text:'The two delegations ended talks on Monday.'}};
const extra={...article,context:['The delegations did not authorize a new proposal to expand border access.'],publication:'BBC',source:'BBC',url:'https://bbc.com/b',summary:{text:'The delegations did not authorize a new proposal to expand border access.'}};
const brief={points:[{label:'What happened',text:article.summary.text,citation:1},{label:'What happens next',text:extra.summary.text,citation:2}],
 sources:[article,extra].map(a=>({name:a.publication,origin:a.publication,url:a.url,title:a.title,date:a.date,category:a.category}))};
const record={name:'Labor Department',origin:'Labor Department',primary:true,title:'Labor statistics',url:'https://www.bls.gov/news.release/empsit.htm',date:now-18*24*hour,checkedAt:now,text:'An original document provides additional evidence and context for this event.',label:'Official data'};
const funding={...record,name:'Budget office',origin:'Budget office',url:'https://www.bls.gov/news.release/budget.htm',text:'The transportation agency paid $5 million for the new border terminals.'};
brief.sources.push(record,funding);
brief.points.push({label:record.label,text:record.text,citation:3},{label:'Costs',text:funding.text,citation:4});
brief.points.forEach((p,i)=>p.section=[0,3,2,1][i]);
test('briefs verify a confirmed account before reading, expire and are never public-cacheable',async t=>{
 let reads=0;
 const read=async()=>{reads++;return {generatedAt:now,items:[{...article,brief},{...article,date:now-49*hour,brief:{what:'old'}}]}};
 const request=new Request('https://thecerfreport.com/news/briefs',{headers:{cookie:'nf_jwt=mock'}});
 assert.equal((await serveBriefs(new Request(request.url),read)).status,401);
 const lookup=t.mock.method(globalThis,'fetch',async()=>Response.json({id:'unconfirmed'}));
 assert.equal((await serveBriefs(request,read)).status,401);
 assert.equal(reads,0);
 lookup.mock.mockImplementation(async()=>Response.json({id:'reader',confirmed_at:'2026-01-01'}));
 const r=await serveBriefs(request,read);
 assert.match(r.headers.get('cache-control'),/no-store/);
 assert.equal(r.headers.get('netlify-cdn-cache-control'),'no-store');
 assert.equal((await r.json()).items.length,1);
 lookup.mock.mockImplementation(async()=>Response.json({id:'reader',confirmed_at:'2026-01-01',user_metadata:{cerf_hidden_sources:['BBC']}}));
 const filtered=await (await serveBriefs(request,read)).json();
 assert.deepEqual(filtered.items[0].brief.sources.map(s=>s.name),['NPR']);
 assert.doesNotMatch(JSON.stringify(filtered),/BBC|bbc.com/);
 assert.deepEqual((await (await serveBriefs(request,async()=>({generatedAt:now-13*hour,items:[article]}))).json()).items,[]);
});
test('desk reads fail closed without network calls and suppress expired articles and internal evidence',async t=>{
 const spy=t.mock.method(globalThis,'fetch',()=>{throw Error()});
 for(const old of [null,{time:now-2*hour}])assert.equal((await handler({},async()=>old)).statusCode,503);
 const r=await handler({},async()=>({time:now,checked:[{...article,bodyPreview:'border access',context:['border access']},{...article,date:now-48*hour,url:'https://npr.org/b'}],results:[]}));
 assert.equal(JSON.parse(r.body).articles.length,1);
 assert.doesNotMatch(r.body,/border access/);
 assert.equal(spy.mock.callCount(),0);
 assert.ok(!fresh({...article,date:now+1},now));
 assert.ok(fresh({...article,category:'health',date:now-71*hour},now));
});
test('wire copies are one source and conflicting small numbers stay distinct',()=>{
 const [story]=balancedPublish([article,{...article,publication:'ABC News',source:'AP via ABC News',url:'https://abcnews.com/b'}]);
 assert.equal(story.corroboration,1);
 assert.equal(sameStory({title:'City confirms 4 injured after flooding'},{title:'City confirms 9 injured after flooding'}),false);
});
test('a scheduled review uses one mocked request and discards invented claims',async()=>{
 let calls=0;
 const read=async category=>({time:now,checked:category==='world'?[article,extra]:[]});
 const discover=async rows=>{for(const c of rows)c.records=[record,funding]};
 const result=await generateBriefs({discover,apiKey:'mock',now,read,fetchImpl:async(url,options)=>{
  calls++;
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
  assert.ok(JSON.parse(options.body).max_tokens<=400);
  return Response.json({choices:[{message:{content:JSON.stringify({items:[0,1,2].map(i=>({id:'c'+i,answers:[[0],[3],[2],[1]],what_happened:'fabricated'}))})}}]});
 }});
 assert.equal(calls,1);assert.equal(result.items.length,1);
 const fetchImpl=async()=>{throw Error('Unexpected AI request')};
 for(const opts of [{previousHash:result.inputHash},{claim:async()=>false},{read:async()=>({time:now,checked:[article]})}]){
  assert.equal(await generateBriefs({discover,apiKey:'mock',now,read,fetchImpl,...opts}),null);
 }
 assert.doesNotMatch(JSON.stringify(result),/fabricated/);
});
test('an outage leaves the existing desks intact and records failed benchmarks',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}));
 const writes=[];
 const report=await refresh({get:async()=>null,setJSON:async key=>writes.push(key)});
 assert.deepEqual(writes,['coverage-v2']);
 assert.equal(report.attempted,0);
 assert.ok(report.comparison.every(x=>x.state==='unavailable'));
});

test('public Summary and member Brief have separate accessible buttons and independent state',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 const node=(tag,text)=>({tag,text,children:[],classList:{add(){}},append(...els){this.children.push(...els)},setAttribute(k,v){this[k]=v}});
 const story=vm.runInNewContext(page.slice(page.indexOf('const openSummaries='),page.indexOf('const duplicateStop='))+';story',{node,URL,document:{createTextNode:t=>t},briefs:{}});
 const buttons=a=>story(a).children[1].children.filter(n=>n.tag==='button');
 assert.deepEqual(buttons(article).map(b=>b.text),['Summary']);
 assert.deepEqual(buttons({...article,canGenerate:true}).map(b=>b.text),['Summary','Generate Brief']);
 const signedIn={...article,brief,canGenerate:true};
 assert.equal(buttons(signedIn).length,2);
 const [summary,briefButton]=buttons(signedIn);
 assert.match(briefButton['aria-label'],/^Cerf Brief:/);
 assert.notEqual(summary['aria-controls'],briefButton['aria-controls']);
 briefButton.onclick();
 assert.equal(summary['aria-expanded'],'false');
 assert.equal(buttons(signedIn)[1]['aria-expanded'],'true');
 const panel=story(signedIn).children[3];
 const links=panel.children.filter(c=>c.className==='brief-field').map(p=>p.children.at(-1));
 assert.deepEqual(links.map(l=>[l.text,l.href,l.rel]),[['[1]',article.url,'noopener noreferrer'],['[4]',funding.url,'noopener noreferrer'],['[3]',record.url,'noopener noreferrer'],['[2]',extra.url,'noopener noreferrer']]);
 const bad=structuredClone(signedIn);bad.brief.sources[1].url='javascript:alert(1)';
 assert.equal(buttons(bad).length,1);
});

test('invalid citation chains never reach a reader',async()=>{
 const {validBrief}=await import('../netlify/functions/cerf-briefs.mjs');
 for(const breakIt of [b=>b.sources[1].origin=b.sources[0].origin,b=>b.sources[1].date=now-49*hour,
  b=>b.sources[1].url='javascript:void(0)',b=>b.points[1].citation=1,b=>b.sources.pop(),b=>b.sources[2].checkedAt=now-25*hour,b=>b.sources[2].primary=false,b=>b.sources[2].url='https://www.bls.gov.other.example/news.release/empsit.htm']){
  const b=structuredClone(brief);breakIt(b);
  assert.equal(validBrief({...article,brief:b},[],now),false);
 }
});
test('a current Brief can recheck only fresh newsroom leads on an approved desk',async()=>{
 const {briefCandidate}=await import('../netlify/functions/cerf-news.mjs');
 const s={url:'https://www.cbsnews.com/news/example/',name:'CBS News',category:'business',date:now-1000,title:'Trade report'};
 assert.equal(briefCandidate(s,'business').url,s.url);
 for(const patch of [{primary:true},{date:now-49*hour},{url:'https://example.com/'},{category:'world'}])
  assert.equal(briefCandidate({...s,...patch},'business'),undefined);
});

import {runBriefs,limits,editionKey} from '../netlify/lib/brief-state.mjs';
const model='openai/gpt-4.1-nano';
function briefStore(initial=null){
 let value=initial,version=1;
 return {
  read:async()=>structuredClone(value),
  get:async key=>key==='desk-v2-world'?{time:now,checked:[
   {...article,clues:{links:[record.url],entities:[]}},extra
  ]}:null,
  getWithMetadata:async(key,opts)=>{
   assert.equal(key,editionKey);
   assert.equal(opts.consistency,'strong');
   return value&&{data:structuredClone(value),etag:String(version)};
  },
  setJSON:async(key,data,opts)=>{
   assert.equal(key,editionKey);
   if(value?opts.onlyIfMatch!==String(version):!opts.onlyIfNew)return {modified:false};
   value=structuredClone(data);version++;
   return {modified:true};
  }
 };
}
test('reader requests share one generation and cached answers survive both limits',async t=>{
 let hidden=[],calls=0;
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'reader',confirmed_at:'yes',user_metadata:{cerf_hidden_sources:hidden}}));
 const store=briefStore({...limits(null,now),count:29,spent:999000,items:[],generatedAt:0});
 const started=Promise.withResolvers(),release=Promise.withResolvers();
 const options={store,model,apiKey:'mock',discover:async ([c])=>{c.records=[record,funding]},
  fetchImpl:async(_,opts)=>{
   calls++;started.resolve();await release.promise;
   const body=JSON.parse(opts.body),[row]=JSON.parse(body.messages[1].content);
   assert.equal(body.provider.max_price.completion,.4);
   return Response.json({choices:[{message:{content:JSON.stringify({items:[{id:row.id,answers:[[0],[3],[2],[1]]}]})}}]});
  }};
 const request=(url,cookie='nf_jwt=mock')=>serveBriefs(new Request('https://thecerfreport.com/news/briefs',{
  method:url?'POST':'GET',headers:{cookie,'content-type':'application/json'},body:url?JSON.stringify({url}):undefined
 }),store.read,options);
 assert.equal((await request(article.url,'')).status,401);
 assert.equal((await request('https://fake.example/a')).status,422);
 assert.ok((await (await request()).json()).eligible.includes(article.url));
 const first=request(article.url);
 await started.promise;
 assert.equal((await request(article.url)).status,202);
 release.resolve();
 const item=(await (await first).json()).item;
 assert.equal(item.brief.points.length,4);
 assert.equal((await store.read()).count,30);
 assert.equal((await store.read()).spent,1000000);
 assert.equal((await request(extra.url)).status,429);
 assert.deepEqual((await (await request(article.url,'nf_jwt=another')).json()).item,item);
 assert.deepEqual((await (await request()).json()).cached,[item]);
 hidden=['BBC'];
 const filtered=(await (await request(article.url)).json()).item;
 assert.deepEqual(filtered.brief.sources.map(s=>s.name),['NPR']);
 assert.doesNotMatch(JSON.stringify(filtered),/BBC|bbc.com/);
 hidden=['NPR'];
 assert.equal((await request(article.url)).status,422);
 assert.deepEqual((await (await request()).json()).cached,[]);
 hidden=[];
 assert.deepEqual((await (await request()).json()).cached,[item]);
 assert.equal(calls,1);
});

test('scheduled and demand race for the last reservation, with independent UTC resets',async()=>{
 const clock=()=>Date.UTC(2026,11,30,23,59),start=clock();
 const store=briefStore({...limits(null,start),spent:999000,items:[],generatedAt:0});
 let calls=0;
 const generate=url=>async claim=>{if(await claim([url]))calls++};
 const run=url=>runBriefs({store,model,url,clock,generate:generate(url||'top')});
 const results=await Promise.all([run(),run('other')]);
 assert.equal(calls,1);
 assert.ok(results.some(r=>r.reason==='monthly'));
 const state=await store.read();
 assert.equal(state.spent,1000000);
 assert.equal(limits(state,start+hour).spent,1000000);
 assert.equal(limits(state,start+25*hour).spent,0);
 assert.equal(limits(state,start+hour).count,0);
});

test('daily ceiling spares scheduled runs and missing evidence consumes no slot',async()=>{
 const store=briefStore({...limits(null,now),count:29,items:[],generatedAt:0});
 await runBriefs({store,model,url:'missing',generate:async()=>null});
 assert.equal((await store.read()).count,29);
 const generate=async(claim,onCost)=>{if(await claim(['lead']))onCost(.00025)};
 await runBriefs({store,model,url:'lead',generate});
 assert.equal((await runBriefs({store,model,url:'next',generate})).reason,'daily');
 await runBriefs({store,model,generate});
 const state=await store.read();
 assert.equal(state.count,30);
 assert.equal(state.spent,500);
 assert.deepEqual(state.leases,[]);
});

test('a reader claim leaves unrelated scheduled articles available',async()=>{
 const store=briefStore({items:[],generatedAt:0,leases:[{id:'other',urls:['busy'],until:now+60000}]});
 await runBriefs({store,model,generate:async claim=>{
  assert.deepEqual(await claim(['busy','other']),['other']);
 }});
 const state=await store.read();
 assert.equal(state.count,0);
 assert.equal(state.leases.length,1);
 assert.equal(state.leases[0].id,'other');
});

test('publishing a new edition retains valid older and on-demand Briefs with their original expiry',async()=>{
 const {available}=await import('../netlify/lib/brief-state.mjs');
 const item={...article,brief};
 const other=structuredClone(item);
 other.url=other.brief.sources[0].url='https://npr.org/other';
 const store=briefStore({generatedAt:now-hour,items:[item],cached:[{...other,generatedAt:now}]});
 const next=structuredClone(item);
 next.url=next.brief.sources[0].url='https://npr.org/next';
 await runBriefs({store,model,generate:async claim=>{
  assert.deepEqual(await claim([next.url]),[next.url]);
  return {generatedAt:now,items:[next]};
 }});
 const state=await store.read();
 assert.deepEqual(available(state,now).items,[next]);
 assert.deepEqual(available(state,now).cached.map(a=>a.url),[other.url,item.url]);
 assert.deepEqual(available(state,now+11*hour).cached.map(a=>a.url),[other.url]);
});

test('Generate Brief follows an existing request without reposting and opens the cited result',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 const calls=[],briefs={items:[]};
 const context={briefs,seq:1,URL,render(){},setTimeout:fn=>fn(),fetch:async(url,opts)=>{
  calls.push([url,opts.method||'GET']);
  return calls.length===1?Response.json({reason:'pending'},{status:202}):Response.json({item:{url:article.url,title:article.title,brief}});
 }};
 context.readerSession={fetch:context.fetch};
 const ui=vm.runInNewContext(page.slice(page.indexOf('const openSummaries='),page.indexOf('const duplicateStop='))+';({requestBrief,openSummaries})',context);
 await ui.requestBrief(article);
 assert.deepEqual(calls,[['/news/briefs','POST'],['/news/briefs?url='+encodeURIComponent(article.url),'GET']]);
 assert.equal(briefs.cached[0].url,article.url);
 assert.ok(ui.openSummaries.has('brief:'+article.url));
 assert.equal(briefs.items.length,0);
});

test('partial evidence generates a shared reporting Brief without charging the model or citing stale documents',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'reader',confirmed_at:'yes'}));
 let calls=0;
 for(const records of [[],[record],[record,{...funding,checkedAt:now-25*hour}],[record,{...funding,text:'The agency announced a plan to open the new border terminals.'}]]){
  const store=briefStore();
  const options={store,model,apiKey:'mock',discover:async(pool,{cacheOnly})=>{
   assert.equal(cacheOnly,true);
   for(const c of pool)c.records=records;
  },fetchImpl:async()=>{calls++}};
  const send=method=>serveBriefs(new Request('https://thecerfreport.com/news/briefs',{
   method,headers:{cookie:'nf_jwt=mock','content-type':'application/json'},
   body:method==='POST'?JSON.stringify({url:article.url}):undefined
  }),store.read,options);
  const response=await send('GET');
  assert.equal(response.status,200);
  assert.ok((await response.json()).eligible.includes(article.url));
  const result=await send('POST');
  assert.equal(result.status,200);
  const {item}=await result.json();
  assert.equal(item.brief.format,'reporting-v1');
  assert.equal(item.brief.sources.filter(s=>s.primary).length,records.filter(r=>now-r.checkedAt<hour).length);
  assert.deepEqual((await (await send('GET')).json()).cached,[item]);
  assert.deepEqual((await (await send('POST')).json()).item,item);
  assert.equal((await store.read()).count,1);
  assert.equal((await store.read()).spent,0);
 }
 assert.equal(calls,0);
});

test('complete screened evidence still produces a cited Brief when the model omits an answer',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'reader',confirmed_at:'yes'}));
 const store=briefStore();
 const options={store,model,apiKey:'mock',discover:async pool=>{for(const c of pool)c.records=[record,funding]},
  fetchImpl:async()=>Response.json({choices:[{message:{content:'{"items":[]}'}}]})};
 const response=await serveBriefs(new Request('https://thecerfreport.com/news/briefs',{
  method:'POST',headers:{cookie:'nf_jwt=mock','content-type':'application/json'},body:JSON.stringify({url:article.url})
 }),store.read,options);
 assert.equal(response.status,200);
 const {item}=await response.json();
 assert.equal(item.brief.grouping,'editorial');
 for(const point of item.brief.points){
  const source=item.brief.sources[point.citation-1];
  const index=brief.sources.findIndex(s=>s.url===source.url);
  assert.equal(point.text,brief.points[index].text);
  assert.equal(point.section,brief.points[index].section);
 }
 assert.equal((await store.read()).cached.length,1);
});

test('a story losing eligibility while open falls back to its labeled publisher summary',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 const briefs={eligible:[article.url,extra.url],items:[]};
 const context={briefs,seq:1,URL,render(){},readerSession:{fetch:async()=>Response.json({reason:'unsupported'},{status:422})}};
 const ui=vm.runInNewContext(page.slice(page.indexOf('const openSummaries='),page.indexOf('const duplicateStop='))+';({requestBrief,openSummaries,briefMessages})',context);
 await ui.requestBrief(article);
 assert.equal(ui.briefMessages.has(article.url),false);
 assert.ok(ui.openSummaries.has('summary:'+article.url));
 assert.ok(briefs.unavailable.has(article.url));
 assert.equal(briefs.items.length,0);
});

test('separate stories retain scheduled, cached and Generate Brief controls after merging headlines',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 const match=vm.runInNewContext(page.slice(page.indexOf('const duplicateStop='),page.indexOf('function render(){'))+';matchBriefs');
 const first={...article,brief};
 const second={...article,title:'Districts open transit service',url:'https://a.example/transport'};
 const third={...article,title:'Coastal towns prepare for flooding',url:'https://b.example/weather'};
 const duplicate={...third,url:'https://c.example/forecast'};
 const cache={...second,brief:{...brief,sources:[{...brief.sources[0],title:second.title,url:second.url},...brief.sources.slice(1)]}};
 const edition={items:[first],cached:[cache],eligible:[third.url]};
 const rows=[article,second,duplicate,third];
 const {all,featured}=match(rows,edition,[]);
 assert.equal(all.length,3);
 assert.equal(featured.length,1);
 assert.equal(all[0].brief,brief);
 assert.equal(all[1].brief,cache.brief);
 assert.equal(all[2].url,third.url);
 assert.ok(all[2].canGenerate);
 assert.equal(match(rows,null,[]).all.some(a=>a.brief||a.canGenerate),false);
 assert.equal(match(rows,edition,['BBC']).all.some(a=>a.brief),false);
 assert.equal(match([extra],{cached:[cache]},[]).all[0].brief,cache.brief);
 assert.equal(match([{...extra,title:'A different headline'}],{cached:[cache]},[]).all[0].brief,undefined);
});

test('all screened languages and headline-only stories get a cited Brief without invented details',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'reader',confirmed_at:'yes'}));
 const store=briefStore();
 const checked=['en','es','fr'].map((language,i)=>({...article,language,url:'https://npr.org/'+i,
  title:['Court hears allegations','Noticias de la ciudad','Les nouvelles du jour'][i],context:[],summary:undefined}));
 checked.push({...article,url:'https://npr.org/old',date:now-49*hour});
 store.get=async k=>k==='desk-v2-world'?{time:now,checked}:null;
 const request=url=>serveBriefs(new Request('https://thecerfreport.com/news/briefs',{
  method:url?'POST':'GET',headers:{cookie:'nf_jwt=mock','content-type':'application/json'},
  body:url?JSON.stringify({url,title:'Fake',context:['Invented']}):undefined
 }),store.read,{store,model,fetchImpl:assert.fail});
 assert.deepEqual((await (await request()).json()).eligible,checked.slice(0,3).map(a=>a.url));
 for(const a of checked.slice(0,3)){
  const {item}=await (await request(a.url)).json();
  assert.deepEqual(item.brief.points,[{kind:'headline',text:a.title,citation:1}]);
  assert.equal(item.brief.sources[0].url,a.url);
  assert.doesNotMatch(JSON.stringify(item),/Fake|Invented/);
 }
 assert.equal((await request(checked[3].url)).status,422);
 assert.equal((await store.read()).count,3);
 assert.equal((await store.read()).spent,0);
});

test('single-report Briefs retain attribution and share a single quota reservation',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'reader',confirmed_at:'yes'}));
 const store=briefStore({...limits(null,now),count:29,items:[],generatedAt:0});
 const single={...article,title:'Transit contract challenged',context:['The lawsuit alleges that transit officials ignored a conflict of interest.']};
 store.get=async k=>k==='desk-v2-world'?{time:now,checked:[single]}:null;
 const request=()=>serveBriefs(new Request('https://thecerfreport.com/news/briefs',{
  method:'POST',headers:{cookie:'nf_jwt=mock','content-type':'application/json'},
  body:JSON.stringify({url:single.url})
 }),store.read,{store,model,fetchImpl:assert.fail});
 const responses=await Promise.all([request(),request()]);
 assert.ok(responses.some(r=>r.status===200));
 assert.ok(responses.every(r=>[200,202].includes(r.status)));
 const {item}=await (await request()).json();
 assert.equal(item.brief.sources.length,1);
 assert.equal(item.brief.points[0].kind,'claim');
 assert.equal(item.brief.points[0].text,single.context[0]);
 assert.equal((await store.read()).count,30);
 assert.equal((await store.read()).cached.length,1);
});

test('every visible article gets a member control, including when the desk list is newer than the Brief list',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 const match=vm.runInNewContext(page.slice(page.indexOf('const duplicateStop='),page.indexOf('function render(){'))+';matchBriefs');
 const rows=[article,{...extra,title:'Noticias del día',language:'es'},{...extra,title:'Une affaire judiciaire',url:'https://example.org/fr',language:'fr'}];
 assert.ok(match(rows,{eligible:[],items:[]},[]).all.every(a=>a.canGenerate));
 assert.ok(match(rows,null,[]).all.every(a=>!a.canGenerate));
});

test('provider outage falls back to sourced excerpts under a single reservation',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:'reader',confirmed_at:'yes'}));
 const store=briefStore();
 const options={store,model,apiKey:'mock',discover:async pool=>{for(const c of pool)c.records=[record,funding]},
  fetchImpl:async()=>new Response(null,{status:503})};
 const response=await serveBriefs(new Request('https://thecerfreport.com/news/briefs',{
  method:'POST',headers:{cookie:'nf_jwt=mock','content-type':'application/json'},body:JSON.stringify({url:article.url})
 }),store.read,options);
 assert.equal(response.status,200);
 const {item}=await response.json();
 assert.equal(item.brief.format,'reporting-v1');
 assert.equal((await store.read()).count,1);
 assert.equal((await store.read()).spent,1000);
});

test('a lost POST response recovers a single-source Brief by lead URL after a headline edit',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 const item={...article,brief:{format:'reporting-v1',sources:[brief.sources[0]],
  points:[{kind:'report',text:article.summary.text,citation:1}]}};
 const revised={...article,title:'Trade talks end on Monday'};
 const calls=[],briefs={items:[]};
 const context={briefs,seq:1,URL,render(){},setTimeout:fn=>fn(),readerSession:{fetch:async(url,opts)=>{
  calls.push(opts.method||'GET');
  if(opts.method==='POST')throw Error('Connection reset');
  return Response.json({item});
 }}};
 const ui=vm.runInNewContext(page.slice(page.indexOf('const openSummaries='),page.indexOf('function render(){'))+';({requestBrief,openSummaries,matchBriefs})',context);
 await ui.requestBrief(revised);
 assert.deepEqual(calls,['POST','GET']);
 assert.ok(ui.openSummaries.has('brief:'+article.url));
 assert.deepEqual(ui.matchBriefs([revised],briefs,[]).all[0].brief,item.brief);
});

test('a newer Brief format checks for an automatic update without repeating generation',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 let calls=0,checks=0;
 const context={briefs:{items:[]},seq:1,URL,render(){},checkNewsBuild(){checks++},readerSession:{fetch:async()=>{
  calls++;
  return Response.json({},{headers:{'X-Cerf-Brief-Version':'99'}});
 }}};
 const ui=vm.runInNewContext(page.slice(page.indexOf('const openSummaries='),page.indexOf('const duplicateStop='))+';({requestBrief,briefMessages})',context);
 await ui.requestBrief(article);
 assert.equal(calls,1);
 assert.equal(ui.briefMessages.get(article.url),'update');
 assert.equal(checks,1);
});

test('automatic news updates wait for a safe moment and restore the tab without a reload loop',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const page=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(page,/no independent second report|No primary document is cited/);
 const storage=new Map(),expanded=new Set(['summary:a']),messages=new Map([['b','pending']]);
 const elements={search:{value:'Micron'},refresh:{disabled:false},preferences:{hidden:true}};
 let reloads=0,y=0,build='a'.repeat(24);
 const context={AbortSignal,document:{hidden:false},location:{pathname:'/news/',reload(){reloads++}},
  sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  scrollY:500,scrollTo:(x,v)=>{y=v},render(){},$:id=>elements[id],openSummaries:expanded,briefMessages:messages,
  fetch:async()=>Response.json({build})};
 const ui=vm.runInNewContext(page.slice(page.indexOf('const newsBuild='),page.indexOf("document.addEventListener('visibilitychange',refreshVisibleNews)")).replace("const newsBuild='';","const newsBuild='"+build+"';")+';({checkNewsBuild,resumeNews,refreshVisibleNews})',context);
 await ui.checkNewsBuild();
 messages.clear();
 await ui.checkNewsBuild();
 build='b'.repeat(24);
 elements.preferences.hidden=false;
 await ui.checkNewsBuild();
 elements.preferences.hidden=true;
 messages.set('b','pending');
 await ui.checkNewsBuild();
 assert.equal(reloads,0);
 messages.set('b','update');
 context.load=()=>assert.fail('do not start a competing headline refresh during upgrade');
 await ui.refreshVisibleNews();
 assert.equal(reloads,1);
 elements.search.value='';expanded.clear();
 ui.resumeNews();
 assert.equal(elements.search.value,'Micron');
 assert.deepEqual([...expanded],['summary:a','brief:b']);
 assert.equal(y,500);
 await ui.checkNewsBuild();
 assert.equal(reloads,1);
});
