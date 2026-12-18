import {randomUUID} from 'node:crypto';
import {validBrief} from './narrative.mjs';
export {validBrief};

export const editionKey='member-briefs-v3-en';
const current=(time,now)=>Number.isFinite(time)&&time<=now&&now-time<12*3600000;
export function available(state,now){
 const items=current(state?.generatedAt,now)?(state.items||[]).filter(a=>validBrief(a,[],now)):[];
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

// Reserve the revision and budget in a single conditional write. A CAS
// retry must recheck the cache before looking at the remaining budget.
export async function runBriefs({store,url,generate,model,clock=Date.now,revisions=new Map(),articles=new Map()}){
 const id=randomUUID(),demand=!!url;
 let owned=false,reason,charged=0,month,data,cost,hit;
 try{
  data=await generate(async urls=>{
   let selected;
   const result=await update(store,state=>{
    const now=clock(),{items,cached}=available(state,now);
    const ready=[...items,...cached].filter(a=>!revisions.has(a.url)||(a.revision===revisions.get(a.url)&&validBrief(a,[],now,articles.get(a.url))));
    if(demand){
     const item=ready.find(a=>a.url===url);
     if(item)return {item};
    }
    const slot=Math.floor((now-2*3600000)/(6*3600000));
    if(!demand&&state.slot===slot)return 'scheduled';
    const leases=(state.leases||[]).filter(l=>l.until>now);
    const busy=new Set(leases.flatMap(l=>l.urls));
    selected=urls.filter(u=>!busy.has(u)&&!ready.some(a=>a.url===u));
    if(!selected.length)return 'pending';
    const limit=blocked(state,now,demand,model);
    if(limit)return limit;
    const quota=limits(state,now);
    month=quota.month;
    charged=model==='openrouter/free'?0:reserve;
    state.leases=[...leases,{id,urls:selected,revisions:selected.map(u=>revisions.get(u)),until:now+60000}];
    if(!demand)state.slot=slot;
    Object.assign(state,quota,{spent:quota.spent+charged,count:quota.count+Number(demand)});
   });
   if(result){hit=result.item;reason=hit?undefined:result;return false}
   owned=true;
   return selected;
  },value=>{cost=value});
  return {data,reason,item:hit||data?.items[0]};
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
    state.items=items.filter(a=>!replaced.has(a.url));
    state.cached=[...cached.filter(a=>!replaced.has(a.url)),...data.items.map(a=>({...a,generatedAt:data.generatedAt}))];
   }else{
    state.cached=[...cached,...items.map(a=>({...a,generatedAt:state.generatedAt}))].filter(a=>!replaced.has(a.url));
    Object.assign(state,data);
   }
  });
 }
}
