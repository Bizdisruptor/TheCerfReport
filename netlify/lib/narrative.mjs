import {storyDetail} from './story-detail.mjs';
import {hash,revision} from './article-revision.mjs';
export {revision};
import {fresh,originOf} from '../functions/cerf-news.mjs';

const words=s=>new Set((s.toLowerCase().match(/[\p{L}\d]{3,}/gu)||[])
 .filter(w=>!/^(the|and|for|that|was|has|have|are|this|his|her|its|from|with|after|will|more|over|new|how|why|said|says|news|report|their|about|but|into|they|had|what|por|que|los|las|del|les|des|une|pour)$/.test(w))
 .map(w=>w.replace(/(\w{4})s$/,'$1')));
const overlap=(a,b)=>[...a].filter(w=>b.has(w)).length;
const effect=/\b(can sue|will be required|entitled to|funding|because of|attributed to|stemming from|resulted in|resulting in|compared with|requires?|forcing|must|affect\w*|means|allows?|prevent\w*|bars?|blocks?|protect\w*|costs?|pay|paid|lose|lost|gain\w*|saves?|because|deadline|eligible|benefits?|takes? effect|enacted|will (?:begin|receive|face|need|open|start|have)|due to|as a result|previously|traditionally|compared|forecast\w*|would|expected|risk\w*|delay\w*|cuts?|increase\w*|reduce\w*|decrease\w*|higher|lower|afecta\w*|obliga\w*|permit\w*|deberá\w*|porque|devra\w*|permet\w*|coûte\w*|pourrait)\b/i;
const event=/\b(voted|passed|approved|overrode|overturned|rejected|signed|announced|extended|closed|fell|rose|reported|affected|ended|won|issued|filed|ordered|launched|killed|agreed|confirmed|banned|arrested|ruled|cut|aprobó|votó|adopté)\b/i;
const gap=/\b(unclear|uncertain|unresolved|unknown|remains? open|has yet to|not yet (?:clear|known|decided|determined)|could not confirm|whether|legal challenges could|se desconoce|incierto|incertain|inconnu)\b/i;
const figure=/\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|million|billion|percent)\b/i;
export function screenedLead(a,hidden,now){
 if(!fresh(a,now)||!a.title?.trim()||!(a.publication||a.source)||hidden.includes(a.publication||a.source)||hidden.includes(a.via))return false;
 try{const u=new URL(a.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port}catch{return false}
}

// Only whole sentences tied to this headline can be selected. Keep model
// output out of the text path, including names, amounts and qualifications.
export function menu(a){
 const story=(a.story??a.context??[]).slice(0,48);
 const detail=storyDetail(a.title,story);
 if(detail)return detail;
 const title=words(a.title),rows=[];
 const anchors=new Set([...title].filter(w=>!/^([0-9]+|court|case|trial|file|vote|bill|house|senate|congres|president|judge|law|government|official|state|year|latest|live|update|today|week|day|first|last|world|people|american|federal|national|city)$/.test(w)));
 for(const text of new Set(story)){
  if(!/^[\p{Lu}\d].{28,379}[.!]$/u.test(text)||/[{}\[\]…]|\.\.\.|^((he|she|they|it(?! (?:remains|is|was) (?:unclear|unknown|uncertain|not yet clear))|this|that|these|also|meanwhile|elsewhere|in other news|read|watch|related|more on|sign up|subscribe)\b)|newsletter|advertisement|remains to be seen|raises questions|could have implications/i.test(text)||
     (text.match(/["“”]/g)||[]).length%2)continue;
  const tokens=words(text),shared=overlap(tokens,title);
  if(!shared||tokens.size-shared<3||anchors.size&&!overlap(tokens,anchors))continue;
  // A shared politician alone cannot tie another criminal case to a veto.
  if(/\bveto\b/i.test(a.title)&&!/\b(?:veto|overrid\w*|overturn\w*|bill|legislation|measure|enact\w*)\b/i.test(text)&&shared<2)continue;
  const number=figure.test(text),action=event.test(text),impact=effect.test(text);
  const open=gap.test(text);
  if(!open&&!number&&!action&&!impact)continue;
  const position=story.indexOf(text);
  const score=Math.min(shared,3)+Number(number)*3+Number(action)*4+(position<5?3:0);
  if(/^(But |And |Yet |Meanwhile, )/i.test(text)&&shared<3)continue;
  rows.push({text,tokens,open,impact,score,action,number,position});
 }
 const changed=rows.filter(r=>!r.open&&(r.action||r.number)&&!/^.*\b(forecast\w*|traditionally|previously|historically|(?:years?|months?|decades?) ago|used to|at the time|last (?:year|decade)|expected to|projected to|in the past)\b/i.test(r.text)).sort((a,b)=>b.score-a.score);
 for(const first of changed){
  // Follow two specific terms from the lead into a nearby explanation.
  // This admits e.g. a rate or eligibility rule that omits the subject's
  // name without following a single common word into another news item.
  const bridge=new Set([...first.tokens].filter(w=>w.length>=5&&!title.has(w)&&!event.test(w)&&!effect.test(w)));
  const context=[];
  for(const text of story.slice(first.position+1,first.position+6)){
   if(!/^[A-Z].{30,320}\.$/.test(text)||/^(?:He|She|They|It|This|That|In other news|Meanwhile|Elsewhere|Also|Read|Watch)\b|[“”"…]|subscribe|newsletter/i.test(text)||rows.some(r=>r.text===text))continue;
   const tokens=words(text);
   if(overlap(bridge,tokens)<2||!effect.test(text))continue;
   context.push({text,tokens,open:gap.test(text),impact:true,score:figure.test(text)?8:5});
  }
  const related=[...rows,...context].filter(r=>r!==first&&overlap(first.tokens,r.tokens)<.7*Math.min(first.tokens.size,r.tokens.size)&&
   (overlap(first.tokens,r.tokens)||overlap(title,r.tokens)>=2));
  const significance=r=>r.score+(/\b(enacted|must|requires?)\b/i.test(r.text)?4:0)+(/\b(requires?|forcing|enacted|must|takes? effect|means|will affect)\b/i.test(r.text)?6:0);
  const legislative=/\b(?:bill|veto|legislation|statute)\b/i.test(a.title);
  const why=related.filter(r=>{
   if(r.open||!r.impact)return false;
   if(!legislative)return true;
   // A reaction to a vote, or a delay already in the headline, is not
   // sufficient evidence of what a law does or who bears its costs.
   if(/\b(?:argued|complained|claimed|criticized|praised|welcomed|celebrated)\b/i.test(r.text))return false;
   return /\b(?:must|can sue|allows?|prevents?|requires?|required|funding|costs?|pays?|eligible|affect\w*|enacted|takes? effect|would (?:ban|require|allow|cut|raise|reduce)|forcing|entitled to|benefits?|prohibits?|exempts?|raises?|cuts?|extends?|authorizes?)\b/i.test(r.text);
  }).sort((a,b)=>significance(b)-significance(a));
  if(!why.length)continue;
  // A decision, its mechanism and the affected people often occupy
  // different sentences. Keep a second non-redundant consequence.
  const options=why.slice(0,3).map(primary=>{
   const more=why.find(r=>r!==primary&&overlap(primary.tokens,r.tokens)<.55*Math.min(primary.tokens.size,r.tokens.size)&&
    (overlap(primary.tokens,r.tokens)>=2||overlap(title,r.tokens)>=2)&&primary.text.length+r.text.length<490);
   return more?primary.text+' '+more.text:primary.text;
  });
  const process=related.find(r=>!r.open&&!r.impact&&r.number&&r.action&&
   /\b(?:voted|passed|approved|signed|filed|ordered|ruled|authorized|reported)\b/i.test(r.text)&&
   overlap(first.tokens,r.tokens)>=2&&r.text.length+first.text.length<420);
  const uncertain=related.find(r=>r.open)||rows.find(r=>r.open&&overlap(title,r.tokens)>=2);
  return {changed:process?first.text+" "+process.text:first.text,why:options,...(uncertain?{uncertain:uncertain.text}:{})};
 }
}

export function narrative(a,choices,index=0){
 const {url,title,date,category,language,via}=a;
 const source={name:a.publication||a.source,origin:originOf(a),url,title,date,category,...(via?{via}:{})};
 const brief={format:'narrative-v1',changed:choices.changed,why:choices.why[index],...(choices.uncertain?{uncertain:choices.uncertain}:{}),sources:[source]};
 const key=revision(a);
 return {url,title,date,category,language,revision:key,brief,proof:hash([key,brief])};
}

export function validBrief(item,hidden,now,article){
 const b=item?.brief,s=b?.sources?.[0];
 if(b?.format!=='narrative-v1'||b.sources?.length!==1||!s?.name||s.url!==item.url||s.title!==item.title||
    !screenedLead({...item,publication:s.name,via:s.via},hidden,now)||!item.revision||item.proof!==hash([item.revision,b]))return false;
 if(!article)return true;
 const choices=menu(article);
 return !!choices&&item.revision===revision(article)&&choices.changed===b.changed&&choices.why.includes(b.why)&&choices.uncertain===b.uncertain;
}
