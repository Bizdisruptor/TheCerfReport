import {randomUUID} from 'node:crypto';
import {completeAnswers} from './questions.mjs';
import {validRecord} from './records.mjs';
import {fresh} from '../functions/cerf-news.mjs';

export const editionKey='member-briefs-v3-en';
const current=(time,now)=>Number.isFinite(time)&&time<=now&&now-time<12*3600000;
export function validBrief(item,hidden,now){
 const {sources,points}=item?.brief||{};
 const reporting=item?.brief?.format==='reporting-v1';
 if(!Array.isArray(sources)||!fresh(item,now)||!sources.length||sources.length>8||
    !Array.isArray(points)||points.length!==sources.length||sources[0]?.url!==item.url||sources[0]?.primary)return false;
 if(reporting){
  if(sources[0].title!==item.title||points.some(p=>!['report','claim','estimate','uncertain','headline','excerpt','record'].includes(p?.kind)))return false;
 }else if(!completeAnswers(points,sources)||sources.filter(s=>s&&!s.primary).length<2||!sources.some(s=>s?.primary))return false;
 const origins=new Set(),links=new Set();
 return sources.every((s,i)=>{
  if(!s?.origin||!s.name||!s.title||hidden.includes(s.name)||hidden.includes(s.via)||(s.primary?!validRecord({...s,text:points[i]?.text},now):!fresh(s,now))||origins.has(s.origin)||links.has(s.url))return false;
  try{const url=new URL(s.url);if(url.protocol!=='https:'||url.username||url.password||url.port)return false}catch{return false}
  origins.add(s.origin);links.add(s.url);
  const detail=points[i]?.context;
  if(detail!==undefined&&(!reporting||sources.length!==1||!['report','claim','estimate','uncertain'].includes(detail?.kind)||
     typeof detail.text!=='string'||!detail.text.trim()||detail.text.length>300||detail.text===points[i].text))return false;
  if(reporting&&(!!s.primary!==(points[i].kind==='record')||
     (points[i].kind==='headline'&&points[i].text!==s.title)))return false;
  return points[i]?.citation===i+1&&typeof points[i].text==='string'&&!!points[i].text.trim();
 });
}

export function available(state,now){
 const items=current(state?.generatedAt,now)?state.items.filter(a=>validBrief(a,[],now)):[];
 const urls=new Set(items.map(a=>a.url));
 const cached=(state?.cached||[]).filter(a=>current(a.generatedAt,now)&&!urls.has(a.url)&&validBrief(a,[],now));
 return {items,cached};
}

// The edition, rolling article cache, leases and spending share one ETag.
// Never replace an edition with a stale snapshot after a slow model call.
async function update(store,change){
 for(let i=0;i<16;i++){
  const entry=await store.getWithMetadata(editionKey,{type:'json',consistency:'strong'});
  if(entry&&!entry.etag)throw Error('Missing Brief state ETag');
  const state=entry?entry.data:{generatedAt:0,items:[]};
  const result=change(state);
  if(result)return result;
  const write=await store.setJSON(editionKey,state,entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true});
  if(write.modified)return;
  await new Promise(resolve=>setTimeout(resolve,Math.random()*40));
 }
 throw Error('Busy Brief store');
}

export function limits(state,now){
 const day=new Date(now).toISOString().slice(0,10),month=day.slice(0,7);
 const count=state?.day===day?state.count:0;
 const spent=state?.month===month?state.spent:0;
 if(!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(spent)||spent<0)throw Error('Invalid Brief quota');
 return {day,month,count,spent};
}

// Integer microdollars. At capped GPT-4.1 nano prices, 4,100 UTF-8 bytes
// plus chat framing and 300 output tokens cost less than $0.001.
const cap=1000000,reserve=1000;
export function blocked(state,now,demand,model){
 const {count,spent}=limits(state,now);
 if(spent>=cap||spent+(model==='openrouter/free'?0:reserve)>cap)return 'monthly';
 if(demand&&count>=30)return 'daily';
}

// Claim before research for reader requests. Scheduled runs acquire their
// article leases in the same transaction as the model reservation.
export async function runBriefs({store,url,generate,model,clock=Date.now}){
 const id=randomUUID(),demand=!!url;
 let owned=false,reason,charged=0,month,data,cost;
 function claim(state,urls,now){
  const leases=(state.leases||[]).filter(l=>l.until>now);
  if(leases.some(l=>l.urls.some(u=>urls.includes(u))))return 'pending';
  state.leases=[...leases,{id,urls,until:now+60000}];
 }
 if(demand){
  reason=await update(store,state=>{
   const now=clock(),{items,cached}=available(state,now);
   const item=[...items,...cached].find(a=>a.url===url);
   if(item)return {item};
   return claim(state,[url],now)||blocked(state,now,true,model);
  });
  if(reason)return typeof reason==='string'?{reason}:reason;
  owned=true;
 }
 try{
  data=await generate(async urls=>{
   let selected=urls;
   reason=await update(store,state=>{
    const now=clock(),quota=limits(state,now);
    const slot=Math.floor((now-2*3600000)/(6*3600000));
    if(demand){
     if(!state.leases?.some(l=>l.id===id&&l.until>now))return 'pending';
    }else{
     if(state.slot===slot)return 'scheduled';
     // A reader may already be generating one of the top stories.
     // Leave that URL to its owner and continue with the rest of the batch.
     const busy=new Set((state.leases||[]).filter(l=>l.until>now).flatMap(l=>l.urls));
     for(const a of available(state,now).cached)busy.add(a.url);
     selected=urls.filter(u=>!busy.has(u));
     if(!selected.length)return 'pending';
     claim(state,selected,now);
     state.slot=slot;
    }
    const limit=blocked(state,now,demand,model);
    if(limit)return limit;
    month=quota.month;
    charged=model==='openrouter/free'?0:reserve;
    Object.assign(state,quota,{spent:quota.spent+charged,count:quota.count+Number(demand)});
   });
   if(!reason)owned=true;
   return reason?false:selected;
  },value=>{cost=value});
  return {data,reason,item:data?.items[0]};
 }finally{
  if(owned)await update(store,state=>{
   if(!state.leases?.some(l=>l.id===id))return 'expired';
   state.leases=state.leases.filter(l=>l.id!==id);
   // Unknown charges (including network failures) retain the full reservation.
   if(month&&state.month===month&&Number.isFinite(cost)&&cost>=0)
    state.spent+=Math.ceil(cost*1e6)-charged;
   if(!data)return;
   const {cached,items}=available(state,clock());
   const replaced=new Set(data.items.map(a=>a.url));
   if(demand){
    state.cached=[...cached.filter(a=>!replaced.has(a.url)),...data.items.map(a=>({...a,generatedAt:data.generatedAt}))];
   }else{
    state.cached=[...cached,...items.map(a=>({...a,generatedAt:state.generatedAt}))].filter(a=>!replaced.has(a.url));
    Object.assign(state,data);
   }
  });
 }
}
