import {correctedBrief} from './brief-corrections.mjs';
import {fresh,originOf,sameStory} from '../functions/cerf-news.mjs';
import {rankedPassages} from '../functions/refresh-briefs.mjs';
import {validRecord} from './records.mjs';
import {validBrief} from './brief-state.mjs';

export function screenedLead(a,hidden,now){
 if(!fresh(a,now)||!a.title?.trim()||!(a.publication||a.source)||hidden.includes(a.publication||a.source)||hidden.includes(a.via))return false;
 try{
  const u=new URL(a.url);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;
 }catch{return false}
}

function kind(text){
 if(/\b(alleg\w*|accus\w*|claims?|charges?|charged|indict\w*|lawsuit|suspect\w*|acusa\w*|alega\w*|accusé\w*|allègue\w*)\b/iu.test(text))return 'claim';
 if(/\b(unclear|unconfirmed|uncertain|unknown|unproven|unresolved|no evidence|could not confirm|se desconoce|incierto|incertain|inconnu)\b/i.test(text))return 'uncertain';
 if(/\b(estimate\w*|forecast(?:s|ed)?|outlook|guidance|predict\w*|projected|expects?|could|may|might|prevé|podría|pourrait|prévoit)\b/i.test(text))return 'estimate';
 return 'report';
}

// Use only short excerpts already screened by the newsroom. Prefer a
// concrete detail beyond the Summary. Never complete a truncated quote.
function excerpt(a){
 const text=rankedPassages(a)[0]?.text||
  a.context?.find(t=>t!==a.title&&t.length<=300&&t.split(/\s+/).length<=25&&/[.!?]$/.test(t)&&
   !/^(?:it|they|this|he|she|we)\b|\.\.\.|…|subscribe|read more/i.test(t));
 if(!text&&a.bodyPreview)return {kind:'excerpt',text:a.bodyPreview};
 if(!text||text===a.title)return {kind:'headline',text:a.title};
 return {kind:kind(text),text};
}

// Prefer a concrete outcome to guidance. A useful second excerpt should
// explain the change, compare it with a baseline, or give a distinct outlook.
function role(text){
 if(kind(text)==='estimate')return 'outlook';
 if(/\b(affected|affecting|impacted|displaced|evacuated|lost access|were exposed|were accessed|were injured|were killed|laid off|forced to)\b/i.test(text))return 'impact';
 if(/\b(traditionally|normally|typically|historically|compared (?:with|to)|previously|on average)\b/i.test(text))return 'comparison';
 if(/\b(because|driven by|due to|as a result|led to|prompted|triggered)\b/i.test(text))return 'cause';
 if(/\b(rose|fell|grew|jumped|dropped|beat|missed|increased|declined|reported|earned|recorded|voted|approved|rejected|extended)\b/i.test(text))return 'outcome';
 return 'detail';
}
function distinct(left,right){
 const terms=text=>new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[]);
 const a=terms(left),b=terms(right);
 const overlap=[...a].filter(t=>b.has(t)).length;
 return Math.min(a.size,b.size)-overlap>=2&&overlap<.7*Math.min(a.size,b.size);
}
function singleReport(a,first){
 if(a.language!=='en'||first.kind==='headline')return first;
 const options=rankedPassages(a).filter(({text})=>!/(?:,|”) (?:he|she|they) (?:said|added|told|explained)\b/i.test(text)
  &&(text.match(/"/g)||[]).length%2===0).map(({text,score})=>{
  const type=role(text);
  const weight={impact:7,outcome:6,comparison:4,cause:4,detail:0,outlook:-6}[type];
  const measured=/\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:times|hours?|days?|weeks?|months?|years?)\b/i.test(text);
  return {text,type,rank:score+weight+(measured?3:0)};
 })
 .sort((l,r)=>r.rank-l.rank);
 if(!options.length)return first;
 const lead=options[0];
 const second=options.slice(1).find(p=>p.type!==lead.type&&p.type!=='detail'&&distinct(p.text,lead.text));
 const point={text:lead.text,kind:kind(lead.text),citation:1};
 if(second)point.context={kind:kind(second.text),text:second.text};
 return point;
}

export function reportingBrief(lead,articles,records,now){
 const {url,title,date,category,language}=lead;
 const sources=[],points=[];
 function add(source,point){
  if(sources.length>=8||sources.some(s=>s.url===source.url||s.origin===source.origin||s.name===source.name)||
     points.some(p=>p.text===point.text))return;
  sources.push(source);
  points.push({...point,citation:sources.length});
 }
 for(const a of [lead,...articles]){
  if(sources.length>=4)break;
  if(a!==lead&&(a.url===url||a.language!==language||!sameStory(lead,a)))continue;
  const point=excerpt(a);
  if(a!==lead&&['excerpt','headline'].includes(point.kind))continue;
  add({...(a.via?{via:a.via}:{}),name:a.publication||a.source,origin:originOf(a),url:a.url,title:a.title,date:a.date,category:a.category},point);
 }
 // A comparison needs both filings. Never publish half of a pair.
 for(const r of records){
  if(!validRecord(r,now)||sources.some(s=>s.url===r.url))continue;
  const group=[r];
  if(r.pairedUrl){
   const pair=records.find(other=>other.url===r.pairedUrl&&other.pairedUrl===r.url);
   if(!validRecord(pair,now))continue;
   group.push(pair);
  }
  const start=sources.length;
  for(const record of group){
   add({name:record.name,origin:record.name,title:record.title,url:record.url,date:record.date,checkedAt:record.checkedAt,primary:true},
    {kind:'record',label:record.label,text:record.text});
  }
  if(sources.length-start!==group.length){sources.length=start;points.length=start}
 }
 if(sources.length===1)points[0]=singleReport(lead,points[0]);
 const item={url,title,date,category,language,brief:{format:'reporting-v1',bodyBased:points[0].kind!=='headline',points,sources}};
 if(!validBrief(item,[],now))throw Error('Invalid reporting Brief');
 return item;
}

// A reader hiding a supporting outlet can still read the lead's reporting.
// Never expose hidden citations or change the shared entry for other readers.
export function readerItem(item,hidden,now){
 if(!item||!validBrief(item,[],now))return;
 const {sources,points}=item.brief;
 if(hidden.includes(sources[0].name)||hidden.includes(sources[0].via))return;
 if(!sources.some(s=>hidden.includes(s.name)||hidden.includes(s.via)))return correctedBrief(item);
 const lead={...sources[0],title:item.title};
 return {...item,brief:{format:'reporting-v1',sources:[lead],points:[{
  text:points[0].text,kind:points[0].kind||kind(points[0].text),citation:1
 }]}};
}
