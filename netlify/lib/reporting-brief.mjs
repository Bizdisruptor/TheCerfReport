import {fresh,originOf,sameStory} from '../functions/cerf-news.mjs';
import {rankedPassages} from '../functions/refresh-briefs.mjs';
import {validRecord} from './records.mjs';
import {validBrief} from './brief-state.mjs';

export function screenedLead(a,hidden,now){
 if(!fresh(a,now)||!a.title?.trim()||!(a.publication||a.source)||hidden.includes(a.publication||a.source))return false;
 try{
  const u=new URL(a.url);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;
 }catch{return false}
}

function kind(text){
 if(/\b(alleg\w*|accus\w*|claims?|charges?|charged|indict\w*|lawsuit|suspect\w*|acusa\w*|alega\w*|accusé\w*|allègue\w*)\b/iu.test(text))return 'claim';
 if(/\b(unclear|unconfirmed|uncertain|unknown|unproven|unresolved|no evidence|could not confirm|se desconoce|incierto|incertain|inconnu)\b/i.test(text))return 'uncertain';
 if(/\b(estimate\w*|forecasts?|predict\w*|projected|expects?|could|may|might|prevé|podría|pourrait|prévoit)\b/i.test(text))return 'estimate';
 return 'report';
}

// Use only short excerpts already screened by the newsroom. Prefer a
// concrete detail beyond the Summary. Never complete a truncated quote.
function excerpt(a){
 const summary=a.summary?.text;
 const passages=rankedPassages(a);
 const detail=passages.find(p=>p.text!==summary&&p.text!==a.title);
 const text=detail?.text||passages[0]?.text||a.summary?.items?.find(t=>t&&t.length<=280)||
  (summary&&!/…$|\.\.\.$/.test(summary)&&summary.split(/\s+/).length<=25?summary:null)||
  a.context?.find(t=>t.length<=300&&t.split(/\s+/).length<=25&&/[.!?]$/.test(t)&&
   !/^(?:it|they|this|he|she|we)\b|\.\.\.|…|subscribe|read more/i.test(t));
 if(!text||text===a.title)return {kind:'headline',text:a.title};
 return {kind:kind(text),text};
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
  if(a!==lead&&point.kind==='headline')continue;
  add({name:a.publication||a.source,origin:originOf(a),url:a.url,title:a.title,date:a.date,category:a.category},point);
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
 const item={url,title,date,category,language,brief:{format:'reporting-v1',points,sources}};
 if(!validBrief(item,[],now))throw Error('Invalid reporting Brief');
 return item;
}

// A reader hiding a supporting outlet can still read the lead's reporting.
// Never expose hidden citations or change the shared entry for other readers.
export function readerItem(item,hidden,now){
 if(!item||!validBrief(item,[],now))return;
 const {sources,points}=item.brief;
 if(hidden.includes(sources[0].name))return;
 if(!sources.some(s=>hidden.includes(s.name)))return item;
 const lead={...sources[0],title:item.title};
 return {...item,brief:{format:'reporting-v1',sources:[lead],points:[{
  text:points[0].text,kind:points[0].kind||kind(points[0].text),citation:1
 }]}};
}
