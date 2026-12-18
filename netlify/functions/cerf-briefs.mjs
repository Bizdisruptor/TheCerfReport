import {completeAnswers} from '../lib/questions.mjs';
import {validRecord} from '../lib/records.mjs';
import {getStore} from '@netlify/blobs';
import reader from './reader.mjs';
import {fresh} from './cerf-news.mjs';

export function validBrief(item,hidden,now){
 const {sources,points}=item?.brief||{};
 if(!Array.isArray(sources)||!completeAnswers(points,sources)||!fresh(item,now)||!Array.isArray(sources)||sources.length<2||sources.length>8||
    !Array.isArray(points)||points.length!==sources.length||sources[0]?.url!==item.url)return false;
 if(sources.filter(s=>s&&!s.primary).length<2||!sources.some(s=>s?.primary)||sources[0].primary)return false;
 const origins=new Set(),links=new Set();
 return sources.every((s,i)=>{
  if(!s?.origin||!s.name||!s.title||hidden.includes(s.name)||(s.primary?!validRecord({...s,text:points[i]?.text},now):!fresh(s,now))||origins.has(s.origin)||links.has(s.url))return false;
  try{const url=new URL(s.url);if(url.protocol!=='https:'||url.username||url.password||url.port)return false}catch{return false}
  origins.add(s.origin);links.add(s.url);
  return points[i]?.citation===i+1&&typeof points[i].text==='string'&&!!points[i].text.trim();
 });
}
export async function serveBriefs(request,read){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','Netlify-CDN-Cache-Control':'no-store',
  'Vary':'Cookie','X-Content-Type-Options':'nosniff'
 }});
 if(request.method!=='GET')return reply({},405);
 const account=await reader(request);
 if(!account.ok)return reply({},account.status);
 // Alpha includes every confirmed reader. Paid entitlement is not required.
 try{
  const {hiddenSources=[]}=await account.json();
  const data=await read(),now=Date.now();
  if(!Number.isFinite(data?.generatedAt)||data.generatedAt>now||now-data.generatedAt>=12*3600000)
   return reply({generatedAt:0,items:[]});
  const items=data.items.filter(a=>validBrief(a,hiddenSources,now)).map(({url,title,brief})=>({url,title,brief}));
  return reply({generatedAt:data.generatedAt,items});
 }catch{return reply({},503)}
}
export default request=>serveBriefs(request,()=>getStore('cerf-news').get('member-briefs-v3-en',{type:'json'}));
