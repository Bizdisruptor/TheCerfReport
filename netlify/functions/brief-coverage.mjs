import {getStore} from '@netlify/blobs';
import {createHash} from 'node:crypto';
import {editionKey,available} from '../lib/brief-state.mjs';
import {screened,demandCandidates,readyCandidates,additions} from './refresh-briefs.mjs';
import {serveNews,desks} from './cerf-news.mjs';
import {research,demandResearchKey} from '../lib/records.mjs';
export default async request=>{
 const digest=s=>createHash('sha256').update(s).digest('hex');
 if(request.method!=='POST'||digest(request.headers.get('authorization')||'')!=='59c18b87edbcbcab6d45a2506860db44d971548504aae7e9a86dc0b332903d7d'||Date.now()>1797570731444)return new Response(null,{status:404});
 const store=getStore({name:'cerf-news',consistency:'strong'}),now=Date.now();
 const read=key=>store.get(key,{type:'json'});
 const {items,cached}=available(await read(editionKey),now);
 const batches=new Map();
 const articles=await screened(async k=>{const b=await read('desk-v2-'+k);batches.set(k,b);return b},now);
 const published=new Map();
 for(const category of desks){
  const r=await serveNews({queryStringParameters:{category}},async k=>batches.get(k));
  if(r.statusCode===200)for(const a of JSON.parse(r.body).articles)published.set(a.url,a.title.slice(0,55));
 }
 const name=u=>published.get(u)||digest(u).slice(0,7);
 const describe=a=>[name(a.url),...a.brief.sources.filter(s=>!s.primary).map(s=>name(s.url))];
 const pool=demandCandidates(articles,now,[]);
 await research(pool,{store,now,cacheKey:demandResearchKey,cacheOnly:true});
 const ready=readyCandidates(pool,[],now);
 return Response.json({public:published.size,scheduled:items.map(describe),cached:cached.map(describe),research:Object.keys(await read(demandResearchKey)||{}).length,
 candidates:pool.map(c=>[name(c.url),c.evidence.slice(1).map(e=>name(e.url)),c.evidence[0].label,additions(c).map(d=>d.label),c.records?.map(r=>r.label),ready.includes(c)])},{headers:{'cache-control':'private,no-store'}});
};
