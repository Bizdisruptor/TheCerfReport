import {getStore} from '@netlify/blobs';
import {publish} from '../lib/generate-narratives.mjs';
import {screenedLead,menu,revision} from '../lib/narrative.mjs';
import reader from './reader.mjs';
import {available,blocked,editionKey,validBrief} from '../lib/brief-state.mjs';
import {briefModel,screened} from './refresh-briefs.mjs';
export {validBrief};

const publicItem=({url,title,revision,brief})=>({url,title,revision,brief});
export async function deskArticles(store,now){
 const articles=await screened(category=>store.get('desk-v2-'+category,{type:'json'}).catch(()=>null),now,['en','es','fr']);
 return articles.filter(a=>screenedLead(a,[],now));
}

export async function serveBriefs(request,read,options={}){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','Netlify-CDN-Cache-Control':'no-store',
  'X-Cerf-Brief-Version':'6','Vary':'Cookie','X-Content-Type-Options':'nosniff'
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
  const articles=store?await deskArticles(store,now):[];
  const leads=new Map(articles.map(a=>[a.url,a]));
  const visible=item=>{
   const a=leads.get(item?.url);
   if(a&&(!screenedLead(a,hiddenSources,now)||revision(a)!==item.revision))return;
   if(validBrief(item,hiddenSources,now,a))return item;
  };
  const respond=item=>{
   const view=visible(item);
   return view?reply({item:publicItem(view)}):reply({reason:'unavailable'},422);
  };
  const finished=[...items,...cached].filter(visible);
  const pending=state?.leases?.filter(l=>l.until>now).flatMap(l=>l.urls)||[];
  if(url){
   const hit=finished.find(a=>a.url===url);
   if(hit)return respond(hit);
   if(pending.includes(url))return reply({reason:'pending'},202);
   if(!post)return respond();
  }
  if(!post){
   const limit=blocked(state,now,true,model);
   const eligible=[...new Set(articles.filter(a=>!hiddenSources.includes(a.publication||a.source)&&!hiddenSources.includes(a.via)&&
    !finished.some(item=>item.url===a.url)&&menu(a)).map(a=>a.url))];
   return reply({generatedAt:items.length?state.generatedAt:0,items:items.map(visible).filter(Boolean).map(publicItem),
    cached:cached.map(visible).filter(Boolean).map(publicItem),eligible,limit});
  }
  const lead=leads.get(url);
  if(!screenedLead(lead,hiddenSources,now))return respond();
  const {item,reason}=await publish({...options,articles:[lead],url,now,model});
  if(reason)return reply({reason},reason==='pending'?202:429);
  return respond(item);
 }catch{return reply({},503)}
}
export default request=>{
 const store=getStore({name:'cerf-news',consistency:'strong'});
 return serveBriefs(request,()=>store.get(editionKey,{type:'json'}),{store});
};
