import {getStore} from '@netlify/blobs';
import {createHash,randomUUID} from 'node:crypto';
import {editionKey,runBriefs,limits,available} from '../lib/brief-state.mjs';
import {generateBriefs,demandCandidates} from './refresh-briefs.mjs';
export default async function verify(request){
 const hash=createHash('sha256').update(request.headers.get('authorization')||'').digest('hex');
 if(request.method!=='POST'||hash!=='f1fef404cf39390d2c37c97f63ff9b5e11f1be2c87c636d00955eaf4b1778f6f'||Date.now()>1797569260872)return new Response(null,{status:404});
 const name='brief-verification-'+randomUUID();
 const storage=()=>getStore({name,consistency:'strong'});
 const store=storage(),read=()=>storage().get(editionKey,{type:'json'});
 const result={};
 try{
const now=Date.now(),hour=3600000;
const article={date:now-1000,language:'en',category:'world',title:'Trade talks end',source:'AP via NPR',publication:'NPR',url:'https://npr.org/a',context:['The delegations did not authorize a new proposal to expand border access.'],summary:{kind:'publisher',text:'The two delegations ended talks on Monday.'}};
const extra={...article,publication:'BBC',source:'BBC',url:'https://bbc.com/b',summary:{text:'The delegations did not authorize a new proposal to expand border access.'}};
const record={name:'Labor Department',origin:'Labor Department',primary:true,title:'Labor statistics',url:'https://www.bls.gov/news.release/empsit.htm',date:now-18*24*hour,checkedAt:now,text:'An original document provides additional evidence and context for this event.',label:'Official data'};
const funding={...record,name:'Budget office',origin:'Budget office',url:'https://www.bls.gov/news.release/budget.htm',text:'The transportation agency paid $5 million for the new border terminals.'};
 const model='openai/gpt-4.1-nano',url=article.url;
 await store.setJSON(editionKey,{...limits(null,now),count:29,spent:998000,items:[],generatedAt:0},{onlyIfNew:true});
 const [candidate]=demandCandidates([{...article,clues:{links:[record.url],entities:[]}},extra],now,[]);
 let calls=0;
 const generate=(claim,onCost)=>generateBriefs({candidate,now,claim,onCost,model,apiKey:'fixture',
  discover:async ([c])=>{c.records=[record,funding]},
  fetchImpl:async()=>{
   calls++;
   return Response.json({choices:[{message:{content:JSON.stringify({items:[{id:candidate.id,answers:[[0],[3],[2],[1]]}]})}}]});
  }});
 const requestArticle=url=>runBriefs({store:storage(),model,url,generate});
 const pair=await Promise.all([requestArticle(url),requestArticle(url)]);
 result.concurrent=pair.map(r=>r.reason||r.item?.brief.points.length);
 result.modelCalls=calls;
 result.dayCount=(await read()).count;
 result.daily=(await requestArticle('other')).reason;
 result.dailyCache=(await requestArticle(url)).item?.brief.points.length;
 let scheduled=0;
 const schedule=clock=>runBriefs({store:storage(),model,clock,generate:async claim=>{
  if(await claim(['scheduled']))scheduled++;
 }});
 await schedule(()=>now);
 result.scheduledCalls=scheduled;
 result.spent=(await read()).spent;
 result.monthly=(await requestArticle('other')).reason;
 result.monthlyCache=(await requestArticle(url)).item?.brief.points.length;
 result.scheduledBlock=(await schedule(()=>now+6*hour)).reason;
 result.finalCalls=calls;
 result.cacheEntries=available(await read(),Date.now()).cached.length;
 }catch(e){result.error=e.name;result.location=e.stack?.split('\n')[1]?.slice(-160)}
 finally{await store.delete(editionKey)}
 return Response.json(result,{headers:{'cache-control':'no-store'}});
}
