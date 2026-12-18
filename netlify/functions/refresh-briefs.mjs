import {publish} from '../lib/generate-narratives.mjs';
import {screenedLead} from '../lib/narrative.mjs';
import {indexedLinks} from '../lib/deeper.mjs';
import {completeAnswers} from '../lib/questions.mjs';
import {validRecord} from '../lib/records.mjs';
import { getStore } from '@netlify/blobs';
import { importance, sameStory, fresh, originOf, desks } from './cerf-news.mjs';

const categories=desks;
const safeText=(value,max)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,max):'';

function rank(article,now=Date.now()){
 const age=Math.max(0,now-article.date)/3600000;
 return (Number.isFinite(article.score)?article.score:importance(article)*20)+Math.max(0,12-age/2)+Math.min(3,article.corroboration||1)*4;
}

function safeLink(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port}catch{return false}
}
function complete(text){
 return typeof text==='string'&&text.length>=30&&text.length<=300&&text.split(/\s+/).length<=25&&
  /[.!?]$/.test(text)&&!/[\[\]{}…]|\.\.\.|\b[A-Z]\.$|^(?:And,|Read more|Subscribe|Sign up)/i.test(text);
}
const termsOf=text=>new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])
 .filter(w=>w.length>=4&&!/^(?:says|said|will|have|that|from|this|they|with|were|about|would|could|after|their|into|also|more|than|been|very|when|some|what|where|according)$/.test(w)));
function significance(text){
 if(/whereabouts (?:are |were |remain )?unknown|unknown whereabouts|not in (?:\w+ )?custody|taken into custody|remains at large|turned himself in|surrendered to|(?:was|has been) arrested/i.test(text))return [12,'Custody status'];
 if(/nationwide (?:arrest )?warrant|warrant (?:for|was issued)/i.test(text))return [10,'Arrest warrant'];
 if(/[$€£]\s*\d|\d[\d,.]*\s*(?:%|billion|million|trillion)|\b(?:tariffs?|revenue|royalties)\b/i.test(text))return [6,'Financial stakes'];
 if(/\b(?:without|no evidence|no (?:formal|knowledge|indication)|did not (?:review|authorize|investigate|verify)|unverified|could not confirm|never reviewed|no sign)\b/i.test(text))return [8,'Limits of the evidence'];
 if(/\b(?:approved|voted|authorized|overruled|waived|rejected|licenses?|exception|oversight|audit|investigated|reviewed|testified)\b/i.test(text))return [5,'Decision and oversight'];
 if(/\b(?:deadline|will (?:begin|start|end|vote|meet|take effect)|scheduled|takes? effect|due (?:by|on)|next (?:week|month|year)|effective (?:on|from))\b/i.test(text))return [4,'What happens next'];
 if(/\b(?:affected|affects?|requires?|eligible|barred|must|because|allows?|prevents?|as a result|will (?:pay|lose|receive|face|need))\b/i.test(text))return [3,'Why it matters'];
 return [/\d/.test(text)?2:1,'Additional reporting'];
}
export function rankedPassages(article){
 const title=termsOf(article.title);
 // The headline helps rank and cluster stories. Only screened body text
 // can supply a passage, even if the feed preview scores higher.
 return [...new Set(article.context||[])].filter(complete).flatMap((text,index)=>{
  if(text===article.title)return [];
  if(/(?:legal (?:and|or) reputational|could have (?:significant |far-reaching )?implications|remains to be seen|time will tell|raises (?:serious )?questions|^it |^they |^this (?:is|was) |^he |^she )/i.test(text))return [];
  const words=[...termsOf(text)],shared=words.filter(t=>title.has(t)).length;
  const [priority,label]=significance(text);
  const newNumber=(text.match(/\d[\d,.]*/g)||[]).some(n=>!article.title.includes(n));
  if(words.length-shared<2&&!newNumber)return [];
  if(!shared&&label!=='Custody status'&&index>1)return [];
  if(!newNumber&&sameStory({title:article.title},{title:text})&&words.length-shared<4)return [];
  const score=priority+Math.min(shared,2)+(newNumber?2:0);
  return [{text,label,score}];
 }).sort((a,b)=>b.score-a.score);
}
// A hearing can produce several distinct headlines. Keep those headlines
// separate in the feed, but corroborate them when the reporting identifies
// the same committee, subject, event window and reviewed record.
function hearingMatch(a,b){
 if(Math.abs(a.date-b.date)>36*3600000)return false;
 const record=indexedLinks(a)[0];
 if(!record||!a.clues?.entities||!b.clues?.entities||record!==indexedLinks(b)[0])return false;
 const committee=article=>{
  if(!/\b(?:hearing|testimony|testifies|testified|senators?|export laws)\b/i.test(article.title))return;
  const text=[article.title,...(article.context||[])].join(' ');
  return text.match(/\b(?:Senate|House) (?:[A-Z][a-z]+ ){1,3}Committee\b/)?.[0];
 };
 const panel=committee(a);
 return !!panel&&panel===committee(b)&&a.clues.entities.some(name=>
  b.clues.entities.includes(name)&&termsOf(a.title).has(name.toLowerCase())&&termsOf(b.title).has(name.toLowerCase()));
}

export function buildCandidates(articles,now=Date.now(),everyLead=false){
 const eligible=articles.filter(a=>a&&safeLink(a.url)&&typeof a.title==='string'&&fresh(a,now)&&a.language==='en');
 const passages=new Map(eligible.map(a=>[a,rankedPassages(a)]));
 const clusters=[];
 for(const article of eligible.filter(a=>passages.get(a).length).sort((a,b)=>rank(b,now)-rank(a,now)||b.date-a.date)){
  const cluster=clusters.find(group=>sameStory(article,group[0])||hearingMatch(article,group[0]));
  if(cluster)cluster.push(article);else clusters.push([article]);
 }
 const groups=everyLead?clusters.flatMap(group=>group.length<2?[]:
  group.map(lead=>[lead,...group.filter(a=>a!==lead&&(sameStory(lead,a)||hearingMatch(lead,a)))])):clusters;
 return groups.map((group,index)=>{
  const best=group[0];
  const seen=new Set(),links=new Set(),evidence=[];
  for(const article of group){
   // Prefer a passage unique to this article when syndicated text overlaps.
   const available=passages.get(article).filter(p=>!evidence.some(e=>e.description===p.text));
   const opening=available.find(p=>!group.some(other=>other!==article&&other.url!==article.url&&passages.get(other).some(x=>x.text===p.text)))||available[0];
   if(!opening)continue;
   const rest=available.filter(p=>p!==opening);
   const name=safeText(article.publication||article.source,80),key=originOf(article);
   if(!name||seen.has(key)||links.has(article.url)||evidence.some(e=>e.publisher===name||e.description===opening.text))continue;
   seen.add(key);links.add(article.url);
   evidence.push({...(article.via?{via:article.via}:{}),disputes:article.clues?.disputes,origin:key,date:article.date,category:article.category,context:rest.map(p=>p.text),publisher:name,title:safeText(article.title,220),description:opening.text,label:opening.label,url:article.url});
  }
  const hints=group.map(a=>a.clues).filter(Boolean);
  const clues={links:[...new Set(hints.flatMap(h=>h.links))],entities:[...new Set(hints.flatMap(h=>h.entities))]};
  for(const flag of ['exports','regulatory','privateBlock','finance'])clues[flag]=hints.some(h=>h[flag]);
  return {clues,id:'c'+index,title:best.title,url:best.url,publication:best.publication,source:best.source,date:best.date,category:best.category,language:'en',score:rank(best,now)+Math.min(4,evidence.length)*5,corroboration:Math.min(5,evidence.length),evidence:evidence.slice(0,5)};
 }).sort((a,b)=>b.score-a.score||b.date-a.date);
}

// Build a short menu of verifiable additions before spending any AI tokens.
// A headline, another outlet name or a restatement cannot qualify on its own.
export function additions(candidate){
 const [lead,...others]=candidate.evidence;
 const words=t=>new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
 const known=words(lead.title+' '+lead.description);
 const options=[];
 for(const [offset,e] of others.entries()){
  const i=offset+1;
  const sentences=[e.description,...e.context].sort((a,b)=>Number(significance(b)[1]==='Custody status')-Number(significance(a)[1]==='Custody status'));
  for(const text of sentences){
   if(!complete(text)||options.some(o=>o.text===text))continue;
   const terms=[...words(text)].filter(w=>w.length>3);
   if(terms.filter(w=>!known.has(w)).length<Math.max(3,terms.length*.35)||!terms.some(w=>known.has(w)))continue;
   const [,label]=significance(text);
   if(options.some(o=>sameStory({title:o.text},{title:text})))continue;
   options.push({index:i,text,label});
   break;
  }
  if(options.length===3)break;
 }
 return options;
}

export function validateEditorial(raw,candidates,now=Date.now()){
 const byId=new Map(candidates.map(c=>[c.id,c])),out=[],categoriesSeen=new Map(),publishersSeen=new Map();
 for(const item of Array.isArray(raw?.items)?raw.items:[]){
  const candidate=byId.get(item?.id);if(!candidate||out.some(x=>x.url===candidate.url))continue;
  // The model selects stories. Only text from the screened record can reach a reader.
  const lead=candidate.evidence[0];
  if(!lead?.description||lead.description===lead.title)continue;
  const options=additions(candidate);
  const chosen=[...new Set(Array.isArray(item.details)?item.details:[])];
  if(!chosen.length||chosen.some(i=>!Number.isInteger(i)||!options[i]))continue;
  const selected=[...new Set(Array.isArray(item.records)?item.records:[])];
  if(!selected.length||selected.some(i=>!Number.isInteger(i)||!validRecord(candidate.records?.[i],now)))continue;
  // A dispute needs its matching regulation. Comparisons require both filings.
  if(candidate.requiredRule!=null&&!selected.includes(candidate.requiredRule))selected.unshift(candidate.requiredRule);
  for(const i of [...selected]){
   const pair=candidate.records[i]?.pairedUrl;
   if(!pair)continue;
   const j=candidate.records.findIndex(r=>r.url===pair);
   if(!selected.includes(j))selected.push(j);
  }
  if(selected.length>6||selected.some(i=>!validRecord(candidate.records[i],now)))continue;
  const cited=[lead],points=[{label:lead.label||'Additional reporting',text:lead.description,citation:1}];
  for(const index of chosen){
   if(cited.length>=Math.min(4,8-selected.length))break;
   const detail=options[index],source=candidate.evidence[detail.index];
   if(cited.some(s=>s.origin===source.origin||s.url===source.url))continue;
   cited.push(source);
   points.push({label:detail.label===lead.label?'From '+source.publisher:detail.label,text:detail.text,citation:cited.length});
  }
  if(cited.length<2)continue;
  const categoryCount=categoriesSeen.get(candidate.category)||0,publisherCount=publishersSeen.get(candidate.publication)||0;
  if(categoryCount>=2||publisherCount>=2)continue;
  categoriesSeen.set(candidate.category,categoryCount+1);publishersSeen.set(candidate.publication,publisherCount+1);
  const {url,title,date,category}=candidate;
  const sources=cited.map(e=>({name:e.publisher,...(e.via?{via:e.via}:{}),origin:e.origin,title:e.title,url:e.url,date:e.date,category:e.category}));
  for(const i of selected){
   const r=candidate.records[i];
   if(sources.some(s=>s.url===r.url||s.name===r.name))continue;
   sources.push({name:r.name,origin:r.name,title:r.title,url:r.url,date:r.date,checkedAt:r.checkedAt,primary:true});
   points.push({text:r.text,label:r.label,citation:sources.length});
  }
  if(!sources.some(s=>s.primary))continue;
  if(item.sections instanceof Map){
   points.forEach((p,i)=>{p.section=item.sections.get(sources[i].url)});
   if(!completeAnswers(points,sources))continue;
   if(candidate.evidence.some(e=>[e.description,...(e.context||[])].some(t=>significance(t)[1]==='Custody status'))&&
      !points.some(p=>significance(p.text)[1]==='Custody status'))continue;
  }
  out.push({url,title,date,category,brief:{points,sources}});
  if(out.length===12)break;
 }
 return out;
}

export const briefModel=()=>process.env.CERF_AI_MODEL||'openrouter/free';
export async function screened(read,now,languages=['en']){
 const feeds=await Promise.all(categories.map(async category=>{
  const batch=await read(category);
  if(!Number.isFinite(batch?.time)||batch.time>now||now-batch.time>=3600000)return [];
  return batch.checked.filter(a=>languages.includes(a?.language)&&fresh(a,now));
 }));
 return feeds.flat();
}

export function demandCandidates(articles,now,hidden){
 const visible=articles.filter(a=>!hidden.includes(a.publication||a.source)&&!hidden.includes(a.via));
 const pool=buildCandidates(visible,now,true).filter(c=>c.evidence[0]?.url===c.url&&additions(c).length);
 // A single newsroom can also link directly to a primary source.
 const covered=new Set(pool.map(c=>c.url));
 for(const a of visible){
  if(covered.has(a.url))continue;
  const description=rankedPassages(a)[0]?.text;
  if(!description)continue;
  pool.push({url:a.url,title:a.title,clues:a.clues||{},evidence:[{url:a.url,description,context:[]}]});
  covered.add(a.url);
 }
 return pool.filter(c=>{
  const h=c.clues;
  return indexedLinks(c).length||h.links?.length||(h.finance||h.regulatory)&&h.entities?.length;
 }).sort((a,b)=>indexedLinks(b).length-indexedLinks(a).length||b.evidence.length-a.evidence.length);

}

export default async function refreshBriefs(){
 try{
  const store=getStore({name:'cerf-news',consistency:'strong'});
  const now=Date.now();
  const articles=(await screened(category=>store.get('desk-v2-'+category,{type:'json'}),now))
   .filter(a=>screenedLead(a,[],now)).sort((a,b)=>rank(b,now)-rank(a,now));
  await publish({store,articles,now,model:briefModel()});
  return new Response(null,{status:204});
 }catch(error){
  console.error('Cerf Brief refresh failed:',error?.message||error);
  return new Response(null,{status:500});
 }
}

export const config={schedule:'0 2,8,14,20 * * *'};
