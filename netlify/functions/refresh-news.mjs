import {getStore} from '@netlify/blobs';
import {load} from 'cheerio';
import {briefCandidate,desks,collectFeeds,balancedCandidates,screen,fresh,fetchText,sameStory,balancedPublish} from './cerf-news.mjs';

// These are comparison headlines only. Never publish them or follow their links.
const benchmarks={AP:'apnews.com',CNN:'www.cnn.com',Fox:'www.foxnews.com',BBC:'www.bbc.com',Drudge:'www.drudgereport.com'};
export async function sampleHeadlines(){
 return Promise.all(Object.entries(benchmarks).map(async ([source,host])=>{
  try{
   const {html}=await fetchText('https://'+host+'/',[host.replace(/^www\./,'')],source==='CNN'?10000000:3500000);
   const $=load(html),titles=new Set();
   $('main h2,main h3,article h2,article h3,.container__headline-text,.PagePromo-title, a[href]').each((_,el)=>{
    const title=$(el).text().replace(/\s+/g,' ').trim();
    if(title.length>=36&&title.length<=165&&title.split(' ').length>=6&&!/catch up on today|watch live|cookie|subscribe|sign up|privacy policy|newsletter|terms of use/i.test(title))titles.add(title);
   });
   const sample=[...titles].slice(0,10);

   return {source,state:sample.length?'sampled':'empty',sampled:sample.length,unmatched:sample};
  }catch{return {source,state:'unavailable',sampled:0,unmatched:[]}}
 }));
}

export async function refresh(store){
 const start=Date.now(),requests=new Map();
 const edition=await store.get('member-briefs-v3-en',{type:'json'}).catch(()=>null);
 const leads=edition?.generatedAt<=start&&start-edition.generatedAt<12*3600000?
  edition.items.map(item=>item.brief?.sources?.[0]).filter(Boolean):[];
 const comparisons=Promise.all(desks.map(async category=>{
  const key='desk-v2-'+category;
  const [results,old]=await Promise.all([collectFeeds(category,requests),store.get(key,{type:'json'})]);
  const rows=balancedCandidates(results,48);
  // Reuse the existing hourly checks and request limit even after RSS rolls off.
  for(const source of leads){
   const a=briefCandidate(source,category);
   if(a&&!rows.some(row=>row.url===a.url))rows.unshift(a);
  }
  // Keep both accepted and rejected checks for one hour. A newly listed URL
  // takes priority over rechecking the same page every quarter hour.
  const memo=new Map((old?.memo||[]).filter(x=>start-x.time<3600000).map(x=>[x.url,x]));
  const pending=rows.filter(a=>!memo.has(a.url)||memo.get(a.url).title!==a.title);
  for(const a of pending)memo.delete(a.url);
  return {category,key,rows,memo,pending,results};
 }));
 const audit=sampleHeadlines();
 const groups=await comparisons;
 // Prioritize candidates that match the independent sample, without bypassing
 // access, language, freshness or per-publisher checks.
 const samples=await audit;
 const references=samples.flatMap(x=>x.unmatched);
 for(const group of groups){
  const hits=new Set(group.pending.filter(a=>leads.some(s=>s.url===a.url)||references.some(title=>sameStory(a,{title}))));
  group.pending.sort((a,b)=>Number(hits.has(b))-Number(hits.has(a)));
 }
 const queue=[];
 for(let i=0;i<48&&queue.length<66;i++)for(const g of groups){
  const a=g.pending[i];
  if(a&&queue.length<66&&!queue.some(x=>x.g===g&&x.a.url===a.url))queue.push({a,g});
 }
 let attempted=0;
 await Promise.all(Array.from({length:18},async()=>{
  while(queue.length&&Date.now()-start<16500){
   const {g,a}=queue.shift();attempted++;
   const article=await screen(a);
   g.memo.set(a.url,{url:a.url,title:a.title,time:start,article});
  }
 }));
 const articles=[],summary={};
 await Promise.all(groups.map(async ({category,key,rows,memo,results})=>{
  const checked=[...memo.values()].map(x=>x.article).filter(a=>a&&fresh(a)&&Date.now()-a.screenedAt<3600000);
  const sources=results.map(r=>({source:r.source,state:r.failed?'unavailable':r.items.length?'retrieved':'no eligible headlines',eligible:r.items.length}));
  const published=balancedPublish(checked.filter(a=>a.language==='en'));
  articles.push(...published);
  summary[category]={eligible:rows.length,screened:checked.length,published:published.length,failed:sources.filter(x=>x.state==='unavailable').length};
  if(results.some(r=>!r.failed))await store.setJSON(key,{time:start,results:sources,checked,memo:[...memo.values()]});
 }));
 const comparison=samples.map(row=>({...row,unmatched:row.unmatched.filter(title=>!articles.some(a=>sameStory(a,{title})))}));
 const report={time:start,attempted,summary,comparison};
 await store.setJSON('coverage-v2',report);
 return report;

}
export default async function scheduled(){
 const report=await refresh(getStore('cerf-news'));
 console.log('News refresh',report.attempted,report.summary,report.comparison.map(x=>[x.source,x.state,x.sampled,x.unmatched.length]));
 return new Response(null,{status:204});
}
export const config={schedule:'*/15 * * * *'};
