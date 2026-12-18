import {getStore} from '@netlify/blobs';
import {createHash} from 'node:crypto';
import {editionKey,runBriefs,limits,available,validBrief} from '../lib/brief-state.mjs';
import {generateBriefs,demandCandidates,screened,briefModel} from './refresh-briefs.mjs';
import {serveNews,desks} from './cerf-news.mjs';
import {indexedLinks} from '../lib/deeper.mjs';
import {research} from '../lib/records.mjs';

export default async function check(request){
 const hash=createHash('sha256').update(request.headers.get('authorization')||'').digest('hex');
 if(request.method!=='POST'||hash!=='7f1804a5b5dae69728a6974bd9912e2d2dc1023a848b8ce8998755c9492433a8'||Date.now()>1797569587731)return new Response(null,{status:404});
 const storage=()=>getStore({name:'cerf-news',consistency:'strong'});
 const read=()=>storage().get(editionKey,{type:'json'});
 const store=storage(),now=Date.now(),model=briefModel(),before=await read();
 const {items,cached}=available(before,now);
 const results={scheduled:items.length,cached:cached.length,count:limits(before,now).count};
 const report=()=>Response.json(results,{headers:{'Cache-Control':'private, no-store'}});
 const batches=new Map();
 const articles=await screened(async cat=>{
  const batch=await store.get('desk-v2-'+cat,{type:'json'});
  batches.set(cat,batch);return batch;
 },now);
 const published=new Set();
 for(const category of desks){
  const r=await serveNews({queryStringParameters:{category}},async k=>batches.get(k));
  if(r.statusCode===200)for(const a of JSON.parse(r.body).articles)published.add(a.url);
 }
 const pool=demandCandidates(articles,now,[]).filter(c=>published.has(c.url)&&![...items,...cached].some(a=>a.url===c.url));
 results.eligible=pool.length;
 let item=cached.find(a=>published.has(a.url));
 if(!item&&pool.length){
  const guard=await store.setJSON('release-check-81917b5',{now},{onlyIfNew:true});
  if(!guard.modified)return report();
  pool.sort((a,b)=>indexedLinks(b).length-indexedLinks(a).length);
  const audit=await research(pool,{now,ms:7000});
  results.matched=audit.matched;
  let submitted=false;
  for(const candidate of pool){
   if(!candidate.records?.length)continue;
   try{
    const run=await runBriefs({store,url:candidate.url,model,generate:(claim,onCost)=>generateBriefs({
     candidate,model,now,discover:async()=>audit,onCost,
     claim:async urls=>{const accepted=await claim(urls);submitted=!!accepted;return accepted}
    })});
    item=run.item;
    results.reason=run.reason;
   }catch(e){results.error=/^OpenRouter \d+$/.test(e.message)?e.message:e.name;break}
   if(submitted||item)break;
  }
  results.submitted=submitted;
 }
 if(item){
  const state=await read();
  const copy=available(state,Date.now()).cached.find(a=>a.url===item.url);
  results.records=copy?.brief.sources.filter(s=>s.primary).length;
  results.readable=validBrief(copy,[],Date.now());
  results.same=JSON.stringify(copy?.brief)===JSON.stringify(item.brief);
  const again=await runBriefs({store:storage(),url:item.url,model,generate:async()=>{throw Error('Cache miss')}});
  results.hit=JSON.stringify(again.item?.brief)===JSON.stringify(item.brief);
  results.noExtraCharge=limits(state,now).count===limits(await read(),now).count;
 }
 results.final=limits(await read(),now).count;
 return report();
}
