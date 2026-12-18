import {getStore} from '@netlify/blobs';
import {research,demandResearchKey} from '../lib/records.mjs';
import {screenedLead,reportingBrief,readerItem} from '../lib/reporting-brief.mjs';
import reader from './reader.mjs';
import {available,blocked,editionKey,runBriefs,validBrief} from '../lib/brief-state.mjs';
import {briefModel,demandCandidates,readyCandidates,generateBriefs,screened} from './refresh-briefs.mjs';
export {validBrief};

const publicItem=({url,title,brief})=>({url,title,brief});
export async function deskArticles(store,now){
 const articles=await screened(category=>store.get('desk-v2-'+category,{type:'json'}).catch(()=>null),now,['en','es','fr']);
 return articles.filter(a=>screenedLead(a,[],now));
}

export async function generateArticle(lead,articles,now,options){
 const {store,model=briefModel(),discover=research,fetchImpl,apiKey=process.env.OPENROUTER_API_KEY}=options;
 const url=lead.url;
 const pool=demandCandidates(articles.filter(a=>a.language===lead.language),now,[]).filter(c=>c.url===url);
 if(pool.length){
  try{await discover(pool,{store,now,cacheKey:demandResearchKey,cacheOnly:true})}
  catch{ /* A failed record lookup leaves the screened reporting available. */ }
 }
 const candidate=readyCandidates(pool,[],now)[0];
 const full=!!candidate&&!!apiKey;
 return runBriefs({store,url,model:full?model:'openrouter/free',generate:async(claim,onCost)=>{
  if(full){
   let reserved=false;
   try{
    const result=await generateBriefs({candidate,now,model,onCost,fetchImpl,apiKey,
     claim:async urls=>{const accepted=await claim(urls);reserved=!!accepted;return accepted}});
    if(result||!reserved)return result;
   }catch(error){
    // Only recover from provider errors after a successful reservation.
    if(!reserved)throw error;
   }
  }else if(!await claim([url]))return null;
  const item=reportingBrief(lead,articles,pool[0]?.records||[],now);
  return {items:[item],generatedAt:now};
 }});
}

export async function serveBriefs(request,read,options={}){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','Netlify-CDN-Cache-Control':'no-store',
  'X-Cerf-Brief-Version':'5','Vary':'Cookie','X-Content-Type-Options':'nosniff'
 }});
 const post=request.method==='POST';
 if(!post&&request.method!=='GET')return reply({},405);
 if(post){
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return reply({},403);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')))return reply({},415);
 }
 const account=await reader(post?new Request(request.url,{headers:request.headers}):request);
 if(!account.ok)return reply({},account.status);
 try{
  const {hiddenSources=[]}=await account.json();
  const url=post?(await request.json().catch(()=>null))?.url:new URL(request.url).searchParams.get('url');
  if((post||url!==null)&&(typeof url!=='string'||!url.startsWith('https://')||url.length>4096))return reply({},400);
  const {store,model=briefModel()}=options;
  const state=await read(),now=Date.now();
  const {items,cached}=available(state,now);
  const visible=a=>readerItem(a,hiddenSources,Date.now());
  const respond=item=>{
   const view=visible(item);
   return view?reply({item:publicItem(view)}):reply({reason:'unavailable'},422);
  };
  const finished=[...items,...cached];
  const pending=state?.leases?.filter(l=>l.until>now).flatMap(l=>l.urls)||[];
  if(url){
   const hit=finished.find(a=>a.url===url);
   if(hit)return respond(hit);
   if(pending.includes(url))return reply({reason:'pending'},202);
   if(!post)return respond();
  }
  const limit=blocked(state,now,true,model);
  if(post&&limit)return reply({reason:limit},429);
  const articles=store?await deskArticles(store,now):[];
  if(!post){
   const eligible=[...new Set(articles.filter(a=>!hiddenSources.includes(a.publication||a.source)&&!hiddenSources.includes(a.via)&&
    !finished.some(item=>item.url===a.url)).map(a=>a.url))];
   return reply({generatedAt:items.length?state.generatedAt:0,items:items.map(visible).filter(Boolean).map(publicItem),
    cached:cached.map(visible).filter(Boolean).map(publicItem),eligible,limit});
  }
  const lead=articles.find(a=>a.url===url&&!hiddenSources.includes(a.publication||a.source)&&!hiddenSources.includes(a.via));
  if(!lead)return respond();
  const {item,reason}=await generateArticle(lead,articles,now,options);
  if(reason)return reply({reason},reason==='pending'?202:429);
  return respond(item);
 }catch{return reply({},503)}
}
export default request=>{
 const store=getStore({name:'cerf-news',consistency:'strong'});
 return serveBriefs(request,()=>store.get(editionKey,{type:'json'}),{store});
};
