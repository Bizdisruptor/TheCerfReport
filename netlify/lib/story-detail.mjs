// Score the role of a sentence independently of desk, publisher and story.
// The selector never receives summaries, other articles or generated prose.
const ignored=new Set('major large several small many other the and for that was has have are this his her its from with after will more over new how why said says news report their about but into they had what were which also when would could than before during under year first last today week time por que los las del les des une pour'.split(' '));
const generic=new Set('court case trial judge president state official government people american federal national city latest world day update live company'.split(' '));
const words=s=>new Set((s.match(/[\p{L}]{3,}|[A-Z]{2}\b/gu)||[]).map(w=>w.toLowerCase()).filter(w=>!ignored.has(w))
 .map(w=>w.replace(/(\w{3})s$/,'$1').replace(/(\w{3}e)d$/,'$1')));
const overlap=(a,b)=>[...a].filter(w=>b.has(w)).length;
const action=/\b(?:revealed|died|shown|stole|exposed|disrupted|damaged|destroyed|outpaced|published|recorded|displaced|evacuated|shut|resumed|paused|completed|rescued|approved|voted|passed|authori[sz]ed|overrode|overturned|released|rejected|signed|announced|extended|closed|opened|fell|rose|reported|affected|ended|won|lost|issued|filed|ordered|launched|killed|agreed|confirmed|banned|arrested|ruled|cut|found|discovered|detected|measured|reached|adopted|secured|halted|suspended|recalled|expanded|lifted|raised|lowered|grew|dropped|jumped|declined|increased|reduced|aprobó|votó|adopté|annoncé|confirmó|aumentó|augmenté)(?!\p{L})/iu;
const process=/\b(?:voted|vote of|voting|majority|passed|approved|authorized|signed|ordered|ratified|enacted|secured|implemented|tested|randomized|participants|trial of|sample of|studied|compared with|compared to)\b/i;
const measured=/\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|million|billion|percent|double[ds]?|half|thirds)\b/i;
const history=/\b(?:traditionally|previously|historically|(?:years?|months?|decades?) ago|used to|at the time|in the past|earlier law|former rules)\b|^(?:Back in|Last year|In (?:19|20)\d\d[, ])/i;
const reaction=/\b(?:argue[ds]?|disagreed|complained|condolences|devastating|advocates? say|criticized|praised|welcomed|celebrated|applauded|hailed|slammed|condemned|called it|expressed concern)\b/i;
const outlook=/\b(?:forecast\w*|guidance|projected|expects?|expected to|estimated to|predicts?)\b/i;
const unresolved=/\b(?:unclear|uncertain|unresolved|unknown|remains? open|has yet to|not yet (?:clear|known|decided|determined)|could not (?:confirm|determine|verify)|remains? to be determined|cannot rule out|did not establish|does not establish|still needs? approval|challenges? could|warned .* (?:may|might|could)|pending (?:review|approval)|se desconoce|incierto|incertain|inconnu)\b/i;
const roles=[
 ['definition',/\b(?:which measures|measured by|calculated by|determined by|defined as|based on the number)\b/i,12],
 ['scope',/\b(?:information includes|data include|covers? (?:about|nearly|only)|applies to|limited to|includes? (?:only|all)|excludes?|are now|now taking place|have resumed)\b/i,10],
 ['remedy',/\b(?:asking (?:a|the) court|asked (?:a|the) court|seeking (?:an|a|to)|ordered to|must stop|forced (?:\w+ )?to)\b/i,10],
 ['outcome',/\b(?:disrupted|disrupting|destroyed|suspended|caused|left .* (?:dead|injured|without)|ban from|banned from|stranded|evacuated|forced|shortage|disqualified|qualified for|eliminated from|miss (?:the|at least))\b/i,9],
 ['threshold',/\b(?:if|threshold|or higher|or lower|or less|exceed\w*|depends? on|limit of)\b/i,11],
 ['right',/\b(?:can (?:sue|claim|apply|appeal|receive)|entitled to|eligible|eligibility|prohibits?|bans?|grants? access|bars? from|exempts?)\b/i,11],
 ['rule',/\b(?:must|required|requires?|forcing|obliges?|mandates?|allows?|authorizes?|prevents?|would (?:ban|require|allow|cut|raise|reduce)|obliga\w*|permit\w*|devra\w*|permet\w*)\b/i,9],
 ['cause',/\b(?:because|due to|attributed to|stemming from|resulted (?:in|from)|resulting in|driven by|led to|caused by|linked to|as a result|grâce à|porque)\b/i,8],
 ['impact',/\b(?:affect\w*|means|exposes?|displaces?|displaced|leaves|leaving|blocks?|protects?|reduces?|cuts?|increases?|avoids?|prevents?|doubles?|extends?|will (?:lose|gain|receive|need|face|have to|be able to)|afecta\w*|entraîne|pourrait)\b/i,7],
 ['cost',/\b(?:costs?|pay|paid|lose|lost|gain\w*|saves?|funding|benefits?|reimburs\w*|subsid\w*|coûte\w*)\b/i,6],
 ['timing',/\b(?:deadline|takes? effect|effective (?:from|on)|will (?:begin|open|start|end)|scheduled to|expires?|set to begin)\b/i,6],
 ['comparison',/\b(?:previously|traditionally|historically|compared (?:to|with)|higher|lower|versus|in contrast|up from|down from)\b/i,4],
 ['outlook',outlook,5]
];
const standalone=/^(?:He|She|They|This|That|These|It(?! (?:remains|is|was) (?:unclear|unknown|uncertain|not yet clear))|Meanwhile|Elsewhere|In other news|Read|Watch|Related|More on|Sign up|Subscribe)\b/i;
function row(text,index,title,anchors){
 if(typeof text!=='string'||!/^[\p{Lu}\d].{23,379}[.!]$/u.test(text)||/[{}\[\]…]|\.\.\.|newsletter|advertisement|remains to be seen|raises questions|could have implications/i.test(text)||(text.match(/["“”]/g)||[]).length%2)return;
 if(/\b(?:far.reaching|major|significant|serious|important|broad) (?:effects?|impact|consequences|implications)|could (?:change everything|affect many)|stakeholders|only time will tell|for years to come|hard to overstate|a game changer/i.test(text)&&!measured.test(text))return;
 const gap=unresolved.test(text);
 // Keep the complete decision clause when a quoted reaction precedes it.
 const decision=text.match(/^[^.!?]+ (?:said|says) [^.!?]*["”] after (.+)$/);
 if(decision&&/^(?:the |[A-Z])/.test(decision[1])&&action.test(decision[1])&&overlap(words(decision[1]),anchors)>=2){
  text=decision[1][0].toUpperCase()+decision[1].slice(1);
 }
 // A qualified second clause can stand alone when its speaker is named.
 const tokens=words(text);
 if(standalone.test(text)){
  const clause=gap&&text.match(/, while (?:his |her |their )?([^,]+, [A-Z][^,]+, .+)$/)?.[1];
  if(!clause)return;
  text=(clause[0].toUpperCase()+clause.slice(1)).replace(/^([\p{L} ]+), ([\p{Lu}][\p{L} ]+), /u,'$1 $2 ');
 }
 const shared=overlap(title,tokens),specific=overlap(anchors,tokens);
 const number=measured.test(text),event=action.test(text),past=history.test(text),future=outlook.test(text);
 const relevant=shared>0&&(!anchors.size||specific>0);
 const role=roles.find(([name,re])=>re.test(text)&&(name!=='threshold'||number));
 return {text,index,tokens,shared,specific,relevant,number,event,past,future,gap,
  process:process.test(text),reaction:reaction.test(text),role:past&&/^(?:Traditionally|Historically)|\bpreviously\b/i.test(text)?'comparison':role?.[0],weight:past?4:role?.[2]||0};
}
const distinct=(a,b)=>overlap(a.tokens,b.tokens)<.7*Math.min(a.tokens.size,b.tokens.size);
const join=rows=>rows.map(r=>r.text).join(' ');
const unique=(rows,r)=>rows.every(a=>a!==r&&distinct(a,r));
const rank=r=>Math.min(r.specific,3)*2+3*Number(r.number)+5*Number(r.event)+
 Math.max(0,6-r.index)+Number(r.index===0)*3+Number(r.process)*2;
const informative=r=>r.tokens.size-r.shared>=3||r.number&&r.event&&r.tokens.size-r.shared>=2;
const comparison=/^[\p{L} ]{2,40}:\s*[$€£]?[\d,.]+.*\bvs\.?\s*[$€£]?[\d,.]+.*expected\.$/iu;

// Build a bounded evidence neighborhood, never a transitive chain across
// the article. A single generic word or a shared number isn't a bridge.
function relatedRows(lead,rows,title){
 const bridge=new Set([...lead.tokens].filter(w=>w.length>=5&&!title.has(w)&&!generic.has(w)&&!action.test(w)));
 const direct=rows.filter(r=>r.relevant&&informative(r)&&!r.reaction);
 const context=direct.filter(r=>r.shared>=2||r===lead||r.specific&&r.index<12);
 // An explicit obligation adjacent to a directly named subject can
 // anchor a later threshold even if that sentence omits the subject.
 const obligations=rows.filter(r=>r.role==='rule'&&context.some(c=>c.specific&&c.role==='cost'&&Math.abs(c.index-r.index)===1));
 const repeated=new Set();
 for(const r of context)for(const w of r.tokens){
  if(w.length>=4&&!generic.has(w)&&!ignored.has(w)&&context.some(x=>x!==r&&x.tokens.has(w)))repeated.add(w);
 }
 return rows.filter(r=>{
  if(r===lead||r.reaction||!informative(r)||!distinct(lead,r))return false;
  const distance=Math.abs(r.index-lead.index);
  if(distance>10&&overlap(lead.tokens,r.tokens)<2&&!['threshold','definition','right','remedy'].includes(r.role))return false;
  if(r.relevant&&(r.shared>=2||overlap(lead.tokens,r.tokens)||r.specific&&distance<=5&&r.role!=='cause'))return true;
  if(r.index===lead.index+1&&r.role==='remedy'&&lead.role==='remedy'&&lead.event)return true;
  if(r.gap&&context.some(c=>Math.abs(c.index-r.index)<=4&&overlap(c.tokens,r.tokens)>=1&&c.process))return true;
  if(r.role==='right'&&context.some(c=>Math.abs(c.index-r.index)<=5&&overlap(c.tokens,r.tokens)>=1&&c.event)&&
     context.some(c=>overlap(c.tokens,r.tokens)>=1&&c.role==='rule'))return true;
  if(obligations.includes(r)&&direct.some(c=>overlap(c.tokens,r.tokens)>=1&&c!==r))return true;
  if(r.role==='definition'&&rows.some(t=>t.role==='threshold'&&overlap(t.tokens,r.tokens)>=2&&(t.relevant||obligations.some(o=>overlap(o.tokens,t.tokens)>=2))))return true;
  if(r.role==='threshold'&&obligations.some(o=>overlap(o.tokens,r.tokens)>=2))return true;
  if(Math.abs(lead.index-r.index)<=5&&overlap(bridge,r.tokens)>=2)return true;
  if(overlap(repeated,r.tokens)>=2)return true;
  return context.some(c=>Math.abs(c.index-r.index)<=3&&overlap(c.tokens,r.tokens)>=2&&overlap(repeated,r.tokens)>=1);
 });
}

function explanations(rows){
 const quality=r=>r.weight+Number(r.number)*3+Math.min(2,r.specific)-Number(r.past)*2;
 const incidental=/\b(?:offered|proposed|considered|last year.s|turned down|refused|abandoned|typically|reportedly considering|several other|since .*inception|in (?:[a-z]+ )?(?:19|20)\d\d,?|left the impression)\b/i;
 const effects=rows.filter(r=>r.role&&!r.gap&&!r.reaction&&(!r.past||r.role==='comparison')&&
  !incidental.test(r.text)&&(!r.process||r.weight>=7||r.role==='comparison'))
  .sort((a,b)=>quality(b)-quality(a)||a.index-b.index);
 if(!effects.length)return [];
 const chosen=[];
 for(const r of effects){
  if(!unique(chosen,r)||chosen.some(c=>c.role===r.role)||join(chosen).length+r.text.length>590)continue;
  chosen.push(r);
  if(chosen.length===3)break;
 }
 // All options contain the strongest evidence. The model can prioritize
 // the explanation but cannot select a reaction or omit the main effect.
 chosen.sort((a,b)=>a.index-b.index);
 const variants=[chosen];
 if(chosen.length>1&&chosen.every(r=>r.specific&&!r.past))variants.push([...chosen.slice(1),chosen[0]]);
 return variants.map(join);
}

export function storyDetail(headline,story){
 const title=words(headline),anchors=new Set([...title].filter(t=>!generic.has(t)));
 const rows=[...new Set(story)].map((s,i)=>row(s,i,title,anchors)).filter(Boolean);
 const candidates=rows.filter(r=>r.index<12&&r.relevant&&informative(r)&&!r.gap&&!r.past&&!r.future&&!r.reaction&&
  (r.event||r.number&&!r.role&&r.index<6)&&!comparison.test(r.text)&&!/^This |^But |^And /i.test(r.text))
  .sort((a,b)=>rank(b)-rank(a));
 for(const lead of candidates){
  const related=relatedRows(lead,rows,title);
  const facts=[lead];
  const measures=rows.filter(r=>comparison.test(r.text)&&overlap(lead.tokens,r.tokens)>0&&r.index>lead.index&&r.index-lead.index<=4);
  const steps=related.filter(r=>!r.gap&&!r.past&&!r.future&&r.number&&r.process&&!r.role)
   .sort((a,b)=>rank(b)-rank(a));
  for(const extra of [...measures,...steps]){
   if(facts.length>=3||join(facts).length+extra.text.length>520||!unique(facts,extra))continue;
   facts.push(extra);
  }
  const why=explanations(related.filter(r=>unique(facts,r)));
  if(!why.length)continue;
  const uncertainty=related.filter(r=>r.gap).sort((a,b)=>b.specific-a.specific||a.index-b.index)[0];
  return {changed:join(facts),why,...(uncertainty?{uncertain:uncertainty.text}:{})};
 }
}
