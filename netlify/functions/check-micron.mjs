import {getStore} from '@netlify/blobs';
import {createHash} from 'node:crypto';
import {deskArticles,generateArticle} from './cerf-briefs.mjs';
import {available,limits,editionKey} from '../lib/brief-state.mjs';
import {readerItem,reportingBrief} from '../lib/reporting-brief.mjs';
export default async request=>{
 const auth=createHash('sha256').update(request.headers.get('authorization')||'').digest('hex');
 if(request.method!=='POST'||auth!=='e3e0286367daac8eb2a9e09a212803363962eea3a858afe6fcaf7ba5589a904a'||Date.now()>1797571547935)return new Response(null,{status:404});
 const store=getStore({name:'cerf-news',consistency:'strong'});
 const read=()=>store.get(editionKey,{type:'json'});
 const now=Date.now(),state=await read(),articles=await deskArticles(store,now);
 const url='https://www.cnbc.com/2026/12/17/micron-mu-q1-earnings-report-2027.html';
 const lead=articles.find(a=>a.url===url);
 const find=s=>available(s,Date.now()).cached.find(i=>i.url===url);
 const result={cachedBefore:!!find(state),count:limits(state,now).count,articles:articles.length,valid:0};
 for(const a of articles){
  try{if(readerItem(reportingBrief(a,articles,[],now),[],now))result.valid++}catch{}
 }
 if(lead){
  const run=await generateArticle(lead,articles,now,{store});
  const after=await read(),hit=find(after);
  Object.assign(result,{reason:run.reason,readable:!!readerItem(hit,[],Date.now()),sameTitle:hit?.title===lead.title,
   same:!!hit&&JSON.stringify(hit.brief)===JSON.stringify(run.item?.brief),format:hit?.brief.format,after:limits(after,now).count});
 }
 return Response.json(result,{headers:{'Cache-Control':'private,no-store'}});
};
