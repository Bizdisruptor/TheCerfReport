import {getStore} from '@netlify/blobs';
import {createHash} from 'node:crypto';
import {deskArticles,generateArticle} from './cerf-briefs.mjs';
import {available,limits,editionKey} from '../lib/brief-state.mjs';
import {readerItem} from '../lib/reporting-brief.mjs';
import {desks,serveNews,sameStory,originOf} from './cerf-news.mjs';
import {demandCandidates,readyCandidates} from './refresh-briefs.mjs';
import {research,demandResearchKey} from '../lib/records.mjs';
export default async request=>{
 const auth=createHash('sha256').update(request.headers.get('authorization')||'').digest('hex');
 if(request.method!=='POST'||auth!=='4beb3f23a272bfa6dac8cac2283b68d7367c6b392e1750b4f4a967fb17529ce1'||Date.now()>1797571458083)return new Response(null,{status:404});
 const storage=()=>getStore({name:'cerf-news',consistency:'strong'});
 const read=()=>storage().get(editionKey,{type:'json'});
 const now=Date.now(),store=storage(),state=await read(),articles=await deskArticles(store,now);
 const {items,cached}=available(state,now);
 const result={scheduled:items.length,before:limits(state,now).count};
 const report=()=>Response.json(result,{headers:{'Cache-Control':'private,no-store'}});
 const published=new Set();
 await Promise.all(desks.flatMap(category=>['en','es','fr'].map(async language=>{
  const r=await serveNews({queryStringParameters:{category,language}},cat=>store.get('desk-v2-'+cat,{type:'json'}));
  if(r.statusCode===200)for(const a of JSON.parse(r.body).articles)published.add(a.url);
 })));
 result.published=published.size;
 result.recognized=[...published].filter(url=>articles.some(a=>a.url===url)).length;
 const eligible=articles.filter(a=>a.language==='en'&&published.has(a.url)&&![...items,...cached].some(b=>b.url===a.url));
 const multi=demandCandidates(eligible,now,[]);
 await research(multi,{store,now,cacheKey:demandResearchKey,cacheOnly:true});
 const full=readyCandidates(multi,[],now);
 const multiple=eligible.find(a=>full.some(c=>c.url===a.url))||eligible.find(a=>eligible.some(b=>a.url!==b.url&&originOf(a)!==originOf(b)&&sameStory(a,b)));
 const single=eligible.find(a=>a.context?.length&&!multi.some(c=>c.url===a.url)&&!articles.some(b=>b.url!==a.url&&sameStory(a,b)));
 const key='check-universal-c687aa9';
 const previous=await store.get(key,{type:'json'});
 if(!previous){
  if(!(await store.setJSON(key,{urls:[single,multiple].filter(Boolean).map(a=>a.url)},{onlyIfNew:true})).modified)return report();
  for(const lead of [single,multiple].filter(Boolean)){
   const run=await generateArticle(lead,articles,now,{store});
   if(run.reason)result.reason=run.reason;
  }
 }
 const after=await read();
 const urls=(await store.get(key,{type:'json'})).urls;
 result.checks=[];
 for(const url of urls){
  const item=available(after,Date.now()).cached.find(i=>i.url===url);
  if(!item){result.checks.push({missing:true});continue}
  const view=readerItem(item,[],Date.now());
  const lead=articles.find(a=>a.url===url);
  const again=lead&&await generateArticle(lead,articles,Date.now(),{store:storage()});
  result.checks.push({reports:item.brief.sources.filter(s=>!s.primary).length,records:item.brief.sources.filter(s=>s.primary).length,
   readable:!!view,format:item.brief.format||'four questions',same:JSON.stringify(again?.item?.brief)===JSON.stringify(item.brief)});
 }
 result.after=limits(await read(),now).count;
 result.sameCountOnRead=result.after===limits(after,now).count;
 return report();
};
