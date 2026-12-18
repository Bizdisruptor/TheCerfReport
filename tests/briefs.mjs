import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCandidates,validateEditorial as validate} from '../netlify/functions/refresh-briefs.mjs';

const now=Date.now(),article=(title,url,publication,category,summary='')=>({title,url,publication,source:publication,category,date:now-60000,language:'en',score:60,context:[summary],summary:{kind:'publisher',text:summary}});

const record={name:'Federal Register',title:'Transit rule',url:'https://www.govinfo.gov/content/pkg/FR-2026-11-25/html/2026-23999.htm',date:now,checkedAt:now,label:'Rule',text:'This mock public record documents the effective date of a rule.'};
function validateEditorial(raw,candidates){
 return validate(raw,candidates.map(c=>({...c,records:[record]})),now);
}
test('brief candidates cluster corroborating coverage and retain linked evidence',()=>{
 const candidates=buildCandidates([
  article('Officer charged with murder in death of Alex Pretti','https://npr.org/a','NPR','political','An officer was charged following the shooting.'),
  article('US immigration agent charged with murder over Alex Pretti shooting','https://bbc.com/a','BBC News','political','The agent faces a murder charge.'),
  article('Micron revenue jumps 298% year over year','https://cnbc.com/a','CNBC','business','The company reported sharply higher revenue.')
 ],now);
 assert.equal(candidates.length,2);
 assert.equal(candidates.find(c=>/Pretti/.test(c.title)).corroboration,2);
 assert.equal(candidates.find(c=>/Pretti/.test(c.title)).evidence.length,2);
});

test('AI output is bounded, source-linked and rejects invented IDs',()=>{
 const candidates=buildCandidates([
  article('Micron revenue jumps 298% year over year','https://cnbc.com/a','CNBC','business','The company reported sharply higher revenue.'),
  article('Supreme Court rules in major case','https://npr.org/b','NPR','political','The court issued its decision.'),
  article('Ceasefire agreement takes effect','https://bbc.com/c','BBC News','world','The agreement took effect today.')
 ],now);
 candidates[0].evidence.push({...candidates[0].evidence[0],publisher:'Independent',origin:'Independent',url:'https://example.org/extra',description:'The company will pay higher taxes because of its sales growth.'});
 const raw={items:[{id:'missing',what_happened:'Invented',why_it_matters:'Invented'},{id:candidates[0].id,records:[0],details:[0],what_happened:'The company reported substantially higher annual revenue.',why_it_matters:'The result is consequential for the memory-chip market and AI supply chain.',uncertainty:'Future demand remains uncertain.',confidence:'high'}]};
 const output=validateEditorial(raw,candidates);
 assert.equal(output.length,1);
 assert.equal(validateEditorial({items:[{id:candidates[0].id}]},candidates).length,0);
 assert.equal(output[0].brief.sources[0].url,output[0].url);
 assert.equal(output[0].brief.points[0].text,candidates[0].evidence[0].description);
 assert.doesNotMatch(JSON.stringify(output),/supply chain|Future demand|Invented/);
});

test('repetition is rejected, independent reporting can supply a new detail',()=>{
 const a=article('City transit plan approved','https://npr.org/t','NPR','world','The city announced a transit plan for commuters.');
 a.context=[a.summary.text,'Several officials spoke at the gathering.','The city will begin overnight transit service for airport workers next month.'];
 const b={...a,context:['Transit officials confirmed six additional trains for downtown commuters.'],publication:'BBC',source:'BBC',url:'https://bbc.com/t',summary:{text:'Transit officials confirmed six additional trains for downtown commuters.'}};
 const select=rows=>validateEditorial({items:[{id:'c0',records:[0],details:[0]}]},buildCandidates(rows,now));
 assert.equal(select([a]).length,0);
 assert.equal(select([{...a,source:'AP via NPR'},{...b,source:'AP via BBC'}]).length,0);
 const [result]=select([a,b]);
 assert.equal(result.brief.sources.length,3);
 assert.equal(result.brief.points[1].text,b.summary.text);
});

test('broken academic citation fragments and made-up indexes cannot become context',()=>{
 const a=article('Transit expansion for riders','https://npr.org/a','NPR','world','Transit expansion will add downtown service.');
 a.context=['5,6] Transit expansion requires several thousand additional bus drivers.'];
 const c=buildCandidates([a,{...a,source:'Daily',publication:'Daily',url:'https://daily.example/t',summary:{text:a.context[0]}}],now);
 assert.equal(validateEditorial({items:[{id:'c0',records:[0],details:[0]}]},c).length,0);
 a.context=['Transit expansion will begin next month in several downtown neighborhoods.',a.summary.text];
 const supporting={...a,context:['Transit expansion will begin next month in several downtown neighborhoods.'],source:'Local News',publication:'Local News',url:'https://local.example/a',summary:{text:a.context[0]}};
 const updated=buildCandidates([a,supporting],now);
 assert.equal(validateEditorial({items:[{id:'c0',records:[0],details:[99]}]},updated).length,0);
 assert.match(validateEditorial({items:[{id:'c0',records:[0],details:[0]}]},updated)[0].brief.points[1].label,/What happens next/);
});

test('three distinct origins retain exact claim links in editorial order',()=>{
 const rows=['Transit expansion will serve the airport and central business district.',
  'Transit officials expect at least fifteen additional trains every morning.',
  'The transit authority will meet next week to finalize station locations.']
 .map((text,i)=>article('City approves transit expansion','https://news'+i+'.example/a','News '+i,'world',text));
 const candidates=buildCandidates([...rows,{...rows[1],publication:'Repeat'}, {...rows[2],url:'javascript:alert(1)'}],now);
 const [item]=validateEditorial({items:[{id:'c0',records:[0],details:[1,0,1],url:'https://fake.example',text:'fabricated'}]},candidates);
 assert.deepEqual(item.brief.points.map(p=>p.citation),[1,2,3,4]);
 for(const [i,j] of [0,2,1].entries()){
  assert.equal(item.brief.sources[i].url,rows[j].url);
  assert.equal(item.brief.points[i].text,rows[j].summary.text);
 }
 assert.doesNotMatch(JSON.stringify(item),/fake.example|fabricated/);
});

test('headline paraphrases and speculative filler cannot open a Brief',()=>{
 const a=article('City approves transit plan','https://npr.org/c','NPR','world','The city has approved the transit plan.');
 a.context=['The transit plan could have significant implications for residents.'];
 assert.equal(buildCandidates([a],now).length,0);
 a.context.push('City auditors found no evidence of a formal review of transit contracts.');
 const [candidate]=buildCandidates([a],now);
 assert.equal(candidate.evidence[0].description,a.context[1]);
});

test('documented checks and financial scope outrank routine background',()=>{
 const a=article('Union challenges new rail contract','https://npr.org/r','NPR','world','Union leaders discussed the rail contract with reporters at a meeting.');
 a.context=['Rail officials did not review the original estimates before approving the contract.'];
 const b=article(a.title,'https://bbc.com/r','BBC','world','A crowd gathered outside the rail station on Wednesday evening.');
 b.context=['The rail contract covers $38 million in maintenance work over five years.'];
 const [item]=validateEditorial({items:[{id:'c0',records:[0],details:[0]}]},buildCandidates([a,b],now));
 assert.match(item.brief.points[0].text,/did not review/);
 assert.match(item.brief.points[1].text,/\$38 million/);
 assert.equal(item.brief.sources[1].url,b.url);
});
test('custody status outranks a routine reaction in a criminal case',()=>{
 const a=article('Officer charged with murder in death of Alex Pretti','https://npr.org/a','NPR','political','Alex Pretti’s family issued a statement on Tuesday afternoon.');
 a.context=['The warrant application said the officer’s whereabouts were unknown.'];
 const [candidate]=buildCandidates([a],now);
 assert.equal(candidate.evidence[0].label,'Custody status');
});

test('different angles on a verified hearing corroborate without grouping unrelated events',()=>{
 const clues={entities:['Lutnick','Nvidia','Megaspeed'],links:[],exports:true};
 const a={...article('Lutnick defends chip exports at Senate Banking Committee hearing','https://npr.org/a','NPR','business','The license allowed Nvidia to sell advanced chips to several new buyers.'),clues};
 const b={...article('Lutnick testimony leaves senators frustrated','https://nbcnews.com/b','NBC','finance','Lutnick told the Senate Banking Committee that customs officials blocked several shipments.'),clues};
 assert.equal(buildCandidates([a,b],now,true).length,2);
 for(const other of [{...b,clues:{...clues,exports:false}},{...b,context:['Lutnick told the House Rules Committee that customs officials blocked several shipments.']},{...b,date:now-40*3600000}]){
  assert.equal(buildCandidates([a,other],now,true).length,0);
 }
});
