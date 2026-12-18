import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {publish} from '../netlify/lib/generate-narratives.mjs';
import {official,clues,research} from '../netlify/lib/records.mjs';
import {validateEditorial} from '../netlify/functions/refresh-briefs.mjs';
const now=Date.parse('2026-12-17T12:00:00Z');
const url='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/widget';
const row=()=>({title:'Acme recalls battery packs',url:'https://news.example/a',clues:{links:[url]},evidence:[{description:'Battery packs were recalled following reports of fires.'}]});
const html='<meta name="date" content="2026-12-01"><h1>Recall of battery packs</h1><p>Acme recalled 16,000 battery packs following reports of overheating and smoke.</p>';
test('discover only eligible agency links, reject redirects and Lookalike domains',()=>{
 for(const u of ['https://www.fda.gov.evil.test/safety/widget','https://www.fda.gov@localhost/safety/test','https://www.fda.gov/safety/open?url=bad','http://www.fda.gov/safety/widget','https://www.fda.gov:1234/safety/widget'])assert.equal(official(u),'');
 const $=load('<article><a href="'+url+'#test">record</a></article><footer><a href="https://www.bls.gov/news.release/x">unrelated</a></footer>');
 assert.deepEqual(clues($,'').links,[url]);
});
test('dated primary record matches topic, shared cache avoids repeat requests',async()=>{
 const store={async get(){return this.data},async setJSON(k,data){this.data=data}};
 const c=row();let n=0;
 const read=async()=>{n++;return html};
 await research([c],{now,read,store});
 assert.equal(c.records[0].url,url);
 await research([row()],{now,read,store});assert.equal(n,1);
 for(const text of [html.replace('2026-12-01','2024-01-01'),html.replace('2026-12-01','2027-01-01'),html.replace(/battery packs/g,'fruit'),'<h1>Access denied</h1>']){
  const x=row();await research([x],{now,read:async()=>text});assert.deepEqual(x.records,[]);
 }
});
test('no evidence means no paid call or publication',async()=>{
 let calls=0;
 const read=async()=>({time:now,checked:[{url:'https://a.example/',publication:'A',title:'City approves transit plan',summary:{text:'The city will begin transit service in several new districts next month.'}},{url:'https://b.example/',publication:'B',title:'City approves transit plan',summary:{text:'The transit authority approved six additional routes serving nearby schools.'}}].map(a=>({...a,context:[a.summary.text],category:'world',language:'en',date:now-1000}))});
 const result=await publish({now,articles:(await read()).checked,apiKey:'mock',fetchImpl:async()=>{calls++}});
 assert.equal(result.data,undefined);assert.equal(calls,0);
 const c={id:'c0',...row(),records:[]};
 assert.deepEqual(validateEditorial({items:[{id:'c0',details:[0],records:[8]}]},[c],now),[]);
});
test('enforce total requests even during source failures',async()=>{
 const rows=[row(),row(),row()].map((c,i)=>({...c,clues:{links:[url+i]}}));
 const result=await research(rows,{now,limit:1,read:async()=>{throw Error('offline')}});
 assert.equal(result.requests,1);assert.equal(result.matched,0);
});
test('company and rule lookup derive identifiers from indexes and retain financial scope',async()=>{
 const c={...row(),title:'Sampletech recalls battery packs',clues:{entities:['Sampletech'],finance:true,regulatory:true,exports:true,privateBlock:true}};
 const read=async u=>{
  if(u.includes('documents.json'))return JSON.stringify({results:[{type:'Rule',title:'Additions to the Entity List',document_number:'2026-12345',publication_date:'2026-11-20'}]});
  if(u.includes('govinfo.gov'))return '<pre>2026-12345 End-User Review Committee. This rule is effective November 18, 2026. The ERC determined to add Sampletech. These additions are being made with a license requirement for all items subject to the EAR and presumption of denial.</pre>';
  if(u.includes('company_tickers'))return JSON.stringify({a:{title:'Sampletech CORP',cik_str:12345}});
  if(u.endsWith('CIK0000012345.json'))return JSON.stringify({name:'Sampletech Corp',cik:'12345',filings:{recent:{form:['10-Q'],filingDate:['2026-11-14'],reportDate:['2026-10-01'],accessionNumber:['0000012345-26-000001'],primaryDocument:['quarter.htm']}}});
  if(u.endsWith('000001234526000001/quarter.htm'))return '<p>We made a fraction of the allowed shipments under the licensing program. Hardware products revenue to Canada during the quarter was $1.1 billion. As a result, any Z200s shipped under the licensing program were subject to a 10% tariff upon importation into the United States.</p>';
  throw Error('invalid lookup');
 };
 await research([c],{now,read});
 assert.equal(c.records.length,2);
 assert.match(c.records[0].text,/other suppliers/);
 assert.match(c.records[1].text,/\$1.1 billion/);
 assert.match(c.records[1].text,/10%/);
 assert.doesNotMatch(c.records[1].text,/110 million/);
});

test('reader eligibility uses only the background record cache, even on a miss',async()=>{
 const cache=new Map();
 const store={get:async key=>cache.get(key),setJSON:async(key,data)=>cache.set(key,data)};
 let reads=0;
 const options={store,now,cacheKey:'brief-research-v1',read:async()=>{reads++;return html}};
 await research([row()],{...options,cacheOnly:true});
 assert.equal(reads,0);
 assert.equal(cache.size,0);
 await research([row()],options);
 const candidate=row();
 await research([candidate],{...options,cacheOnly:true});
 assert.equal(candidate.records.length,1);
 assert.equal(reads,1);
 assert.equal(cache.size,1);
});

test('only independently matched reviewed exhibits can cross article cache keys',async()=>{
 const {hearing}=await import('../netlify/lib/deeper.mjs');
 const record={name:'Hearing',title:'Committee testimony',url:hearing,date:now,checkedAt:now,text:'The license does not establish who received the final shipment.'};
 const cache={previous:{until:now+1000,records:[record,{...record,url,name:'Unrelated'}]}};
 const store={get:async()=>cache};
 const matching={...row(),clues:{entities:['Nvidia','Megaspeed'],exports:true}};
 const unrelated=row();
 await research([matching,unrelated],{store,now,cacheOnly:true});
 assert.deepEqual(matching.records,[record]);
 assert.deepEqual(unrelated.records,[]);
 cache.previous.until=now;
 await research([matching],{store,now,cacheOnly:true});
 assert.deepEqual(matching.records,[]);
});

test('a company mentioned outside the story cannot trigger an unrelated filing lookup',async()=>{
 const c={...row(),clues:{entities:['Sampletech'],finance:true,exports:true}};
 const result=await research([c],{now,read:async()=>{throw Error('unexpected lookup')}});
 assert.equal(result.requests,0);
 assert.deepEqual(c.records,[]);
});
