import {indexedLinks,extractRecord,previousPeriod,indictment,county} from './deeper.mjs';
import {load} from 'cheerio';
import {createHash} from 'node:crypto';

const DAY=86400000;
const SEC='https://www.sec.gov';
const directory=SEC+'/files/company_tickers.json';
const clean=v=>String(v||'').replace(/\s+/g,' ').trim();
const ageOK=(date,now)=>Number.isFinite(date)&&date<=now&&now-date<120*DAY;
const unique=a=>[...new Set(a)];
const agency={
 'www.techpolicy.press':/^\/transcript-of-[a-z0-9-]+\/$/,
 'www.congress.gov':/^\/event\//,
 'www.banking.senate.gov':/^\/(hearings|news)\//,
 'www.finance.senate.gov':/^\/(hearings|chairmans-news|ranking-members-news)\//,
 'www.blumenthal.senate.gov':/^\/newsroom\/press\/release\//,
 'www.warren.senate.gov':/^\/newsroom\//,
 'www.nysd.uscourts.gov':/^\/(cases|news|notices)\//,
 'www.cand.uscourts.gov':/^\/(cases|news|notices)\//,
 'www.federalreserve.gov':/^\/(newsevents\/pressreleases|monetarypolicy|publications)\//,
 'www.bls.gov':/^\/news.release\//,
 'www.fda.gov':/^\/(safety|news-events|drugs)\//,
 'www.justice.gov':/^\/(opa|usao-[\w-]+)\/pr\//,
 'www.ftc.gov':/^\/(news-events\/news\/press-releases|legal-library\/browse\/cases-proceedings)\//,
 'www.cdc.gov':/^\/(media|mmwr|outbreaks)\//,
 'www.usda.gov':/^\/about-usda\/news\//,
 'www.bis.gov':/^\/(press-release|regulations)\//,
 'www.sec.gov':/^\/(Archives\/edgar\/data\/\d+\/\d+\/|newsroom\/press-releases\/)/,
 'www.govinfo.gov':/^\/content\/pkg\/FR-\d{4}-\d\d-\d\d\/html\/\d{4}-\d+\.htm$/
};
export function official(link){
 try{
  if(link===indictment||link===county)return link;
  const u=new URL(link);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||!agency[u.hostname]?.test(u.pathname)||/\.pdf$/i.test(u.pathname))return '';
  return u.origin+u.pathname;
 }catch{return ''}
}
export function clues($,body){
 const text=clean(body).slice(0,18000);
 const names=text.match(/\b[A-Z][A-Za-z0-9-]{4,}\b/g)||[];
 const entities=unique(names).filter(n=>! /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|June|July|August|September|October|November|December|President|United|States|Justice|Department|Senate|House|Congress|Secretary|Federal|China|Chinese|American|Administration|Commerce|Security|Industry|General|Executive|Company|National|Board|Foreign|According|Washington|Government|Court|Bureau|Judge|Chief|Trump|Entity|Attorney|Former|White|Banking|Committee|Other|After|Before|There|Their|These|Those|About|While|During|Singapore)$/.test(n))
  .map(name=>({name,n:names.filter(w=>w===name).length})).filter(x=>x.n>=2).sort((a,b)=>b.n-a.n).slice(0,10).map(x=>x.name);
 // Link a reported objection to a named entity only within adjacent sentences.
 // Keep the attribution in the article rather than inferring a speaker from a pronoun.
 const sentences=[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(text)].map(x=>x.segment.trim());
 const disputes=[];
 for(const [i,line] of sentences.entries()){
  if(!/\b(?:argued|contended|maintained|insisted|said) that\b/i.test(line)||!/redundant|unnecessary|duplicative/i.test(line))continue;
  const claim=line.split(/\b(?:argued|contended|maintained|insisted|said) that /i).at(-1);
  const nearby=(sentences[i-1]||'')+' '+line;
  if(!/entity list/i.test(nearby)||!/no.sell|block list|internal blacklist/i.test(line)||claim.split(/\s+/).length>25)continue;
  disputes.push({claim,entities:entities.filter(n=>nearby.includes(n))});
 }
 const links=unique($('article a[href], [itemprop="articleBody"] a[href], main p a[href]').map((_,a)=>official($(a).attr('href'))).get().filter(Boolean)).slice(0,4);
 return {entities,links,disputes:disputes.slice(0,2),regulatory:/entity list|export controls|federal register|final rule|regulatory action|rulemaking/i.test(text),
  finance:/\b(?:company|CEO|shares|earnings|revenue|securities|board of directors|quarterly|shareholders|export controls)\b/i.test(text),
  privateBlock:/no.sell|block list|internal blacklist/i.test(text),
  exports:/\b(?:exports?|exporting|chips?|tariffs?)\b/i.test(text)};
}
export function validRecord(r,now){
 return !!r&&!!official(r.url)&&ageOK(r.date,now)&&r.checkedAt<=now&&now-r.checkedAt<DAY&&
  typeof r.text==='string'&&r.text.length>=30&&r.text.length<=550&&!!r.title&&!!r.name;
}
const terms=t=>unique((t.toLowerCase().match(/[a-z0-9-]{5,}/g)||[]).filter(w=>! /^(?:reports|recalled|recalls|following|claims|about|after|could|would|their|there|before|during|other|these|which|those|first|under|president|secretary|officials|company|report|government|administration|department|federal|united|states|through)$/.test(w)));
function passage(paragraphs,topic){
 const keywords=terms(topic);
 return paragraphs.flatMap(p=>p.split(/(?<=[.!?])\s+(?=[A-Z0-9])/)).filter(t=>t.length>=55&&t.length<300&&t.split(/\s+/).length<=25&&/[.!?]$/.test(t)&&
   !/^(?:it |we |they |this |these |he |she )|forward.looking|risk factors|privacy policy|subscribe|click here/i.test(t))
  .map(text=>({text,hits:terms(text).filter(w=>keywords.includes(w)).length}))
  .filter(x=>x.hits>=2&&/\d|denied|prohibit|approved|ordered|require|confirmed|charges|investigat|effective|voted/i.test(x.text))
  .sort((a,b)=>b.hits-a.hits)[0]?.text;
}
function paragraphs($){
 $('script,style,nav,footer,aside,header,[hidden],ix\\:hidden').remove();
 return $('p,li,div,pre').filter((_,el)=>!$(el).find('div,p,li,pre').length).map((_,e)=>clean($(e).text())).get();
}
async function direct(url,topic,get){
 if(!official(url))return;
 const body=await get(url);
 const deeper=extractRecord(url,body,topic);
 if(deeper)return deeper;
 if(/uscourts\.gov|techpolicy\.press|senate\.gov|congress\.gov/.test(new URL(url).hostname))return;
 const $=load(body);
 const date=Date.parse($('meta[property="article:published_time"],meta[name="date"],meta[name="DCTERMS.issued"]').first().attr('content')||$('time[datetime]').first().attr('datetime'));
 const title=clean($('h1').first().text()||$('title').text()).slice(0,160);
 const text=passage(paragraphs($),topic);
 if(text&&title)return {name:new URL(url).hostname.replace(/^www\./,''),url,title,date,text,label:'What the agency reported'};
}
function issuers(json){
 const map=new Map();
 for(const entry of Object.values(json)){
  const key=entry.title.toLowerCase().replace(/[, .]+(?:incorporated|corporation|corp|inc|ltd|plc|co)\.?$/,'').trim();
  if(!/^[a-z0-9-]{5,}$/.test(key)||!Number.isInteger(entry.cik_str))continue;
  if(map.has(key)&&map.get(key)!==entry.cik_str)map.set(key,null);else map.set(key,entry.cik_str);
 }
 return map;
}
async function filing(company,cik,topic,hints,get,now){
 const json=JSON.parse(await get('https://data.sec.gov/submissions/CIK'+String(cik).padStart(10,'0')+'.json'));
 if(Number(json.cik)!==cik||!json.name.toLowerCase().includes(company.toLowerCase()))return;
 const f=json.filings.recent;
 const i=f.form.findIndex((v,k)=>['10-Q','10-K','20-F'].includes(v)&&ageOK(Date.parse(f.filingDate[k]),now));
 if(i<0||!/^\d{10}-\d\d-\d{6}$/.test(f.accessionNumber[i])||!/^[-\w.]+\.html?$/.test(f.primaryDocument[i]))return;
 const url=SEC+'/Archives/edgar/data/'+cik+'/'+f.accessionNumber[i].replaceAll('-','')+'/'+f.primaryDocument[i];
 const ps=paragraphs(load(await get(url)));
 const meta={name:company+' · SEC',url,date:Date.parse(f.filingDate[i]),title:json.name+' · '+f.form[i]+' filed '+f.filingDate[i]};
 // Preserve the revenue denominator and tariff basis. Never multiply unrelated figures.
 if(hints.exports){
  for(const p of ps){
   const revenue=p.match(/([A-Z][A-Za-z0-9 -]{3,50}) products revenue to ([A-Z][a-z]+) during the quarter was (\$[\d,.]+ (?:million|billion))\./);
   const tariff=p.match(/any (\w+) shipped under the licensing program were subject to a (\d+(?:\.\d+)?%) tariff upon importation into the United States/i);
   if(revenue&&tariff&&p.includes('fraction of the allowed shipments')&&p.includes('licensing program')&&/^\d{4}-\d\d-\d\d$/.test(f.reportDate[i])){
    const earlier=await previousPeriod(f,i,cik,company,p,get).catch(()=>null);
    const record={...meta,label:'Who bore the tariff',text:company+' reported '+revenue[3]+' in '+revenue[1]+' sales to '+revenue[2]+' for the quarter ended '+f.reportDate[i]+'. The '+tariff[2]+' tariff applied when licensed '+tariff[1]+' entered the U.S. The revenue figure does not establish the customs value of those imports or how much Treasury collected.'};
    if(earlier){
     const end=p.match(/In ([A-Z][a-z]+ \d{4}), we announced that we are no longer shipping (\w+) into the (\w+) market/);
     record.text=company+' said it could not pass the '+tariff[2]+' tariff on to customers and announced in '+end[1]+' that it had stopped shipping '+end[2]+' to '+end[3]+'. Its '+revenue[3]+' quarterly '+revenue[1]+' sales figure covers a broader product line and cannot establish Treasury receipts.';
    }
    if(earlier&&ageOK(earlier.date,now)){
     record.pairedUrl=earlier.url;
     earlier.pairedUrl=record.url;
     return [record,earlier];
    }
    return record;
   }
  }
 }
 const text=passage(ps,topic);
 if(text)return {...meta,text,label:'From the company filing'};
}
async function rule(entity,topic,hints,get,now){
 const result=JSON.parse(await get('https://www.federalregister.gov/api/v1/documents.json?conditions%5Bterm%5D='+encodeURIComponent(entity)+'&per_page=3'));
 const r=result.results.find(x=>x.type==='Rule'&&ageOK(Date.parse(x.publication_date),now)&&/^\d{4}-\d+$/.test(x.document_number));
 if(!r)return;
 const url='https://www.govinfo.gov/content/pkg/FR-'+r.publication_date+'/html/'+r.document_number+'.htm';
 if(!official(url))return;
 const body=clean(load(await get(url))('pre').text());
 if(!body.includes(entity)||!body.includes(r.document_number))return;
 const meta={name:'Federal Register',date:Date.parse(r.publication_date),title:r.title+' · '+r.publication_date,url};
 const effective=body.match(/This rule is effective ([A-Z][a-z]+ \d{1,2}, \d{4})\./)?.[1];
 if(effective&&/Additions to the Entity List/i.test(r.title)&&body.includes('End-User Review Committee')&&
    body.includes('license requirement for all items subject to the EAR')&&body.includes('presumption of denial')&&
    body.match(/ERC determined to add.{0,1400}?These additions are being/)?.[0].includes(entity)){
  return {...meta,entity,label:'What changed for other suppliers',text:(hints.privateBlock?'A private sales block leaves other suppliers free to sell unless another restriction applies. ':'')+'Starting '+effective+', Commerce required licenses for covered transactions with the listed '+entity+' entities and directed reviewers to presume denial.'};
 }
 const text=passage([body],topic+' '+entity);
 if(text)return {...meta,label:'What the rule requires',text};
}
async function download(url,signal){
 const r=await fetch(url,{redirect:'error',signal,headers:{'User-Agent':'The Cerf Report news research https://thecerfreport.com/about/'}});
 if(!r.ok||!r.body)throw Error('record unavailable');
 const chunks=[];let bytes=0;
 for await(const chunk of r.body){bytes+=chunk.length;if(bytes>3500000)throw Error('record too large');chunks.push(chunk)}
 return url===indictment?Buffer.concat(chunks):Buffer.concat(chunks).toString();
}
// Shared schedule only. No arbitrary search URLs, redirects, model queries or per-reader lookups.
export const demandResearchKey='brief-research-v2';
export async function research(candidates,{store,cacheKey='primary-research-v2',cacheOnly=false,now=Date.now(),read=download,limit=10,ms=8500}={}){
 const deadline=Date.now()+ms,requests=new Map();
 let last=0,index;
 async function get(url){
  if(requests.has(url))return requests.get(url);
  if(requests.size>=limit||Date.now()>=deadline)throw Error('research limit');
  const delay=Math.max(0,last+160-Date.now());last=Date.now()+delay;
  const task=(async()=>{
   if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
   const left=deadline-Date.now();if(left<=0)throw Error('deadline');
   return read(url,AbortSignal.timeout(Math.min(left,3000)));
  })();
  requests.set(url,task);return task;
 }
 const cache=await store?.get(cacheKey,{type:'json'})||{};
 // Only indexed exhibits have a reviewed, article-independent extraction.
 // Other records (including SEC passages) stay tied to the original topic.
 const exhibits=new Map();
 if(cacheOnly)for(const entry of Object.values(cache)){
  if(entry.until<=now)continue;
  for(const record of entry.records){
   if(validRecord(record,now)&&(!exhibits.has(record.url)||record.checkedAt>exhibits.get(record.url).checkedAt))
    exhibits.set(record.url,record);
  }
 }
 const next={};
 for(const c of candidates){
  const hints=c.clues||{},entities=hints.entities||[],links=hints.links||[];
  const key=createHash('sha256').update(JSON.stringify([c.title,c.url,hints])).digest('hex');
  const hit=cache[key]?.until>now;
  if(hit||cacheOnly){
   if(hit)next[key]=cache[key];
   c.records=hit?cache[key].records.filter(r=>validRecord(r,now)):[];
   if(cacheOnly)for(const url of indexedLinks(c)){
    const record=exhibits.get(url);
    if(record&&c.records.length<6&&!c.records.some(r=>r.url===url||r.name===record.name))c.records.push(record);
   }
   continue;
  }
  if(requests.size>=limit||Date.now()>=deadline)continue;
  const topic=[c.title,...c.evidence.map(e=>e.description)].join(' ');
  const indexed=indexedLinks(c);
  // Long pages and roundups often mention unrelated businesses elsewhere.
  // Restrict entity lookups to the story's own reporting or reviewed index.
  const subjects=new Set(topic.toLowerCase().match(/[a-z0-9-]+/g)||[]);
  const relevant=entities.filter(name=>indexed.length||subjects.has(name.toLowerCase()));
  const tasks=indexed.map(url=>async()=>extractRecord(url,await get(url),topic));
  if(hints.regulatory){
   const possible=relevant.filter(n=>n.length>=7&&/^[A-Za-z0-9-]+$/.test(n));
   possible.sort((a,b)=>Number(subjects.has(b.toLowerCase()))-Number(subjects.has(a.toLowerCase())));
   if(possible.length)tasks.push(()=>rule(possible[0],topic,hints,get,now));
  }
  if(hints.finance&&relevant.length)tasks.push(async()=>{
   index??=issuers(JSON.parse(await get(directory)));
   const company=relevant.find(n=>index.get(n.toLowerCase()));
   if(company)return filing(company,index.get(company.toLowerCase()),topic,hints,get,now);
  });
  tasks.push(...links.filter(u=>official(u)&&!indexed.includes(u)).slice(0,2).map(url=>()=>direct(url,topic,get)));
  const records=[];
  for(const task of tasks){
   if(records.length>=6||Date.now()>=deadline)break;
   try{
    for(const value of [await task()].flat()){
    const r={...value,checkedAt:now};
    if(validRecord(r,now)&&!records.some(x=>x.url===r.url||x.name===r.name))records.push(r);
    }
   }catch{/* A missing record cannot be used as evidence. */}
  }
  c.records=records;
  next[key]={records,until:now+(records.length?12:2)*3600000};
 }
 if(store&&!cacheOnly)await store.setJSON(cacheKey,next);
 return {requests:requests.size,matched:candidates.filter(c=>c.records?.length).length};
}
