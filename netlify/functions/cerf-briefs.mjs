import {getStore} from '@netlify/blobs';
import {research,demandResearchKey} from '../lib/records.mjs';
import reader from './reader.mjs';
import {available,blocked,editionKey,runBriefs,validBrief} from '../lib/brief-state.mjs';
import {briefModel,demandCandidates,readyCandidates,generateBriefs,screened} from './refresh-briefs.mjs';
export {validBrief};

const publicItem=({url,title,brief})=>({url,title,brief});
export async function serveBriefs(request,read,options={}){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','Netlify-CDN-Cache-Control':'no-store',
  'Vary':'Cookie','X-Content-Type-Options':'nosniff'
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
  const visible=a=>validBrief(a,hiddenSources,Date.now());
  const respond=item=>item&&visible(item)?reply({item:publicItem(item)}):reply({reason:'unsupported'},422);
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
  const candidates=async()=>{
   const articles=await screened(category=>store.get('desk-v2-'+category,{type:'json'}),now);
   const pool=demandCandidates(articles,now,hiddenSources)
    .filter(c=>(!url||c.url===url)&&!finished.some(a=>a.url===c.url));
   if(!pool.length)return [];
   await (options.discover||research)(pool,{store,now,cacheKey:demandResearchKey,cacheOnly:true});
   return readyCandidates(pool,hiddenSources,now);
  };
  if(!post){
   // Desk outages must not prevent reads of already published Briefs.
   const pool=store?await candidates().catch(()=>[]):[];
   const eligible=[...new Set(pool.map(c=>c.url))];
   return reply({generatedAt:items.length?state.generatedAt:0,items:items.filter(visible).map(publicItem),
    cached:cached.filter(visible).map(publicItem),eligible,limit});
  }
  const candidate=(await candidates()).find(c=>c.url===url);
  if(!candidate)return respond();
  const {item,reason}=await runBriefs({store,url,model,generate:(claim,onCost)=>generateBriefs({
   candidate,now,model,claim,onCost,fetchImpl:options.fetchImpl,apiKey:options.apiKey
  })});
  if(reason)return reply({reason},reason==='pending'?202:429);
  return respond(item);
 }catch{return reply({},503)}
}
export default request=>{
 const store=getStore({name:'cerf-news',consistency:'strong'});
 return serveBriefs(request,()=>store.get(editionKey,{type:'json'}),{store});
};
