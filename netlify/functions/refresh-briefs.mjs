import { getStore } from '@netlify/blobs';
import { importance, sameStory } from './cerf-news.mjs';

const categories=['political','world','finance','business','technology','science','health'];
const safeText=(value,max)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,max):'';

function summaryText(article){
 const summary=article?.summary;
 if(summary?.kind==='editorial'&&Array.isArray(summary.items))return summary.items.join(' ');
 return typeof summary?.text==='string'?summary.text:'';
}

function rank(article,now=Date.now()){
 const age=Math.max(0,now-article.date)/3600000;
 return (Number.isFinite(article.score)?article.score:importance(article)*20)+Math.max(0,12-age/2)+Math.min(3,article.corroboration||1)*4;
}

export function buildCandidates(articles,now=Date.now()){
 const fresh=articles.filter(a=>a&&typeof a.url==='string'&&typeof a.title==='string'&&Number.isFinite(a.date)&&now-a.date<72*3600000);
 const clusters=[];
 for(const article of fresh.sort((a,b)=>rank(b,now)-rank(a,now)||b.date-a.date)){
  const cluster=clusters.find(group=>group.some(other=>sameStory(article,other)));
  if(cluster)cluster.push(article);else clusters.push([article]);
 }
 return clusters.map((group,index)=>{
  const best=[...group].sort((a,b)=>rank(b,now)-rank(a,now)||b.date-a.date)[0];
  const seen=new Set(),evidence=[];
  for(const article of group){
   const name=safeText(article.publication||article.source,80),key=name+'|'+article.url;if(seen.has(key))continue;seen.add(key);
   evidence.push({publisher:name,title:safeText(article.title,220),description:safeText(summaryText(article),420),url:article.url});
  }
  return {id:'c'+index,title:best.title,url:best.url,publication:best.publication,source:best.source,date:best.date,category:best.category,language:'en',score:rank(best,now)+Math.min(4,evidence.length)*5,corroboration:new Set(evidence.map(e=>e.publisher)).size,evidence:evidence.slice(0,5)};
 }).sort((a,b)=>b.score-a.score||b.date-a.date).slice(0,30);
}

export function validateEditorial(raw,candidates){
 const byId=new Map(candidates.map(c=>[c.id,c])),out=[],categoriesSeen=new Map(),publishersSeen=new Map();
 for(const item of Array.isArray(raw?.items)?raw.items:[]){
  const candidate=byId.get(item?.id);if(!candidate||out.some(x=>x.url===candidate.url))continue;
  const what=safeText(item.what_happened,420),why=safeText(item.why_it_matters,360),uncertainty=safeText(item.uncertainty,280);
  if(!what||!why)continue;
  const categoryCount=categoriesSeen.get(candidate.category)||0,publisherCount=publishersSeen.get(candidate.publication)||0;
  if(categoryCount>=2||publisherCount>=2)continue;
  categoriesSeen.set(candidate.category,categoryCount+1);publishersSeen.set(candidate.publication,publisherCount+1);
  out.push({...candidate,brief:{what,why,uncertainty,confidence:['high','medium','low'].includes(item.confidence)?item.confidence:'medium',sources:candidate.evidence.map(e=>({name:e.publisher,url:e.url}))}});
  if(out.length===8)break;
 }
 return out;
}

function parseJSON(text){
 const clean=String(text||'').replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
 return JSON.parse(clean);
}

export async function generateBriefs({fetchImpl=fetch,now=Date.now(),apiKey=process.env.OPENROUTER_API_KEY}={}){
 if(!apiKey)throw new Error('OPENROUTER_API_KEY is not configured');
 const origin=process.env.URL||'https://thecerfreport.com';
 const feeds=await Promise.all(categories.map(async category=>{
  try{
   const response=await fetchImpl(origin+'/news/api?category='+category+'&language=en&v=20261216b',{signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw new Error('news '+response.status);
   const body=await response.json();return Array.isArray(body.articles)?body.articles:[];
  }catch{return []}
 }));
 const candidates=buildCandidates(feeds.flat(),now);
 if(candidates.length<5)throw new Error('Not enough current screened reporting');
 const evidence=candidates.map(({id,title,category,date,corroboration,evidence})=>({id,title,category,date:new Date(date).toISOString(),corroboration,evidence:evidence.map(({publisher,title,description})=>({publisher,title,description}))}));
 const instructions=`You are the cautious homepage editor for The Cerf Report. Select up to eight of the most consequential current story clusters from the supplied evidence. Significance beats novelty, outrage and celebrity. Balance categories, with no more than two stories from one category or publisher.\n\nFor each selected cluster, write:\n- what_happened: 35-65 words, factual and fully supported by the supplied headline or description.\n- why_it_matters: 25-50 words explaining concrete consequences. A restrained inference is allowed, but do not invent motives, impacts, numbers or background.\n- uncertainty: up to 35 words describing a material unknown, disputed point or reporting limitation; use an empty string if none is supported.\n- confidence: high, medium or low based only on the evidence and corroboration.\n\nNever copy long passages. Do not mention facts absent from the evidence. Omit any cluster that cannot support both factual fields. Return only JSON: {"items":[{"id":"c0","what_happened":"...","why_it_matters":"...","uncertainty":"...","confidence":"high"}]}`;
 const response=await fetchImpl('https://openrouter.ai/api/v1/chat/completions',{
  method:'POST',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','HTTP-Referer':'https://thecerfreport.com','X-Title':'The Cerf Report'},
  body:JSON.stringify({model:process.env.CERF_AI_MODEL||'openrouter/free',temperature:.1,max_tokens:3200,response_format:{type:'json_object'},messages:[{role:'system',content:instructions},{role:'user',content:JSON.stringify({generated_at:new Date(now).toISOString(),candidates:evidence})}]})
 });
 if(!response.ok)throw new Error('OpenRouter '+response.status);
 const result=await response.json(),raw=parseJSON(result?.choices?.[0]?.message?.content),items=validateEditorial(raw,candidates);
 if(items.length<3)throw new Error('AI returned too few supported briefs');
 return {generatedAt:now,model:result.model||process.env.CERF_AI_MODEL||'openrouter/free',policy:'ai-assisted-source-grounded-v1',items};
}

export default async function refreshBriefs(){
 try{
  const data=await generateBriefs();
  const store=getStore('cerf-news');
  await store.setJSON('briefs-en',data);
  console.log('Published',data.items.length,'Cerf Briefs');
  return new Response(null,{status:204});
 }catch(error){
  console.error('Cerf Brief refresh failed:',error?.message||error);
  return new Response(null,{status:500});
 }
}

export const config={schedule:'0 2,8,14,20 * * *'};
