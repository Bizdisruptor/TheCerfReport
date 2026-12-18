import test from 'node:test';
import assert from 'node:assert/strict';
import {serveBriefs} from '../netlify/functions/cerf-briefs.mjs';
import {serveNews as handler,balancedPublish,sameStory,fresh} from '../netlify/functions/cerf-news.mjs';
import {generateBriefs} from '../netlify/functions/refresh-briefs.mjs';
import {refresh} from '../netlify/functions/refresh-news.mjs';
const now=Date.now(),hour=3600000;
const article={date:now-1000,language:'en',category:'world',title:'Trade talks end',source:'AP via NPR',publication:'NPR',url:'https://npr.org/a',context:['The delegations did not authorize a new proposal to expand border access.'],summary:{kind:'publisher',text:'The two delegations ended talks on Monday.'}};
const extra={...article,publication:'BBC',source:'BBC',url:'https://bbc.com/b',summary:{text:'The delegations did not authorize a new proposal to expand border access.'}};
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
 assert.equal((await (await serveBriefs(request,read)).json()).items.length,0);
 assert.deepEqual((await (await serveBriefs(request,async()=>({generatedAt:now-13*hour,items:[article]}))).json()).items,[]);
});
test('desk reads fail closed without network calls and suppress expired articles and internal evidence',async t=>{
 const spy=t.mock.method(globalThis,'fetch',()=>{throw Error()});
 for(const old of [null,{time:now-2*hour}])assert.equal((await handler({},async()=>old)).statusCode,503);
 const r=await handler({},async()=>({time:now,checked:[article,{...article,date:now-48*hour,url:'https://npr.org/b'}],results:[]}));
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
 const story=vm.runInNewContext(page.slice(page.indexOf('const openSummaries='),page.indexOf('const duplicateStop='))+';story',{node,URL,document:{createTextNode:t=>t}});
 const buttons=a=>story(a).children[1].children.filter(n=>n.tag==='button');
 assert.deepEqual(buttons(article).map(b=>b.text),['Summary']);
 const signedIn={...article,brief};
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
