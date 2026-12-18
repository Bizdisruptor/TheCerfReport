import test from 'node:test';
import assert from 'node:assert/strict';
import {extractRecord,indexedLinks,hearing,letter,indictment,previousPeriod} from '../netlify/lib/deeper.mjs';
import {validateEditorial} from '../netlify/functions/refresh-briefs.mjs';

test('reviewed documents require the export story and matching PDF',()=>{
 const clues={entities:['Nvidia','Megaspeed'],exports:true};
 assert.deepEqual(indexedLinks({clues}),[hearing,indictment,letter]);
 assert.deepEqual(indexedLinks({clues:{...clues,exports:false}}),[]);
 assert.equal(extractRecord(indictment,Buffer.from('changed scan')),undefined);
});
test('testimony requires attribution and delivery uncertainty',()=>{
 const html="<b>Commerce Secretary Howard Lutnick:</b><p>About 127,000 chips were sold under the H200 license. Most of them were blocked at the border. I am not sure they've ever made it into China.</p>";
 assert.match(extractRecord(hearing,html).text,/127,000/);
 assert.equal(extractRecord(hearing,html.replace('Lutnick','Smith')),undefined);
 assert.equal(extractRecord(hearing,html.replace('not sure','certain')),undefined);
});
test('donations keep the response and avoid inferring a deal',()=>{
 const html='<time datetime="2026-12-01"></time><p>By November 1, 2025, NVIDIA had contributed $25 million total to the White House Ballroom. It was purely charitable.</p>';
 assert.match(extractRecord(letter,html).text,/does not establish/);
 assert.equal(extractRecord(letter,html.replace('purely charitable','unknown')),undefined);
});
test('court disposition needs a related story',()=>{
 const url='https://www.nysd.uscourts.gov/news/example';
 const html='<time datetime="2026-12-01"></time><h1>AcmeCo v Sampletech</h1><p>The court denied AcmeCo’s motion for an extension on Monday.</p>';
 assert.equal(extractRecord(url,html,'AcmeCo Sampletech').label,'Court action');
 assert.equal(extractRecord(url,html,'AcmeCo Unrelated'),undefined);
});
test('compare the same product and flag incompatible denominators',async()=>{
 const f={form:['10-Q','10-Q'],reportDate:['2026-10-25','2026-07-26'],filingDate:['2026-11-01','2026-08-26'],accessionNumber:['','0000000001-26-000012'],primaryDocument:['','old.htm']};
 const prior=product=>previousPeriod(f,0,1,'Example','In November 2026, we announced that we are no longer shipping H200 into the China market and were unable to pass along any of the tariff',async()=>product+' licensing program. Those shipments account for less than 1% of Data Center revenue in our most recent quarter.');
 assert.match((await prior('H200')).text,/cannot establish a growth rate/);
 assert.equal(await prior('H100'),undefined);
});
test('keep the matched rule and both sides of a financial comparison',()=>{
 const now=Date.now();
 const records=[letter,hearing,indictment].map((url,i)=>({name:'Source '+i,url,title:'Sample document',text:'The record documents a change in the rules governing exports.',checkedAt:now,date:now}));
 records[1].pairedUrl=indictment;
 const c={id:'c0',records,requiredRule:0,evidence:[{title:'Trade news',description:'Officials questioned export restrictions.',origin:'A',url:'a'},{origin:'B',url:'b',description:'The export licenses were suspended on Monday after a formal investigation into the company.',context:[]}]};
 const raw={items:[{id:'c0',details:[0],records:[1]}]};
 assert.equal(validateEditorial(raw,[c],now)[0].brief.sources.length,5);
 records.pop();
 assert.deepEqual(validateEditorial(raw,[c],now),[]);
});

import {county} from '../netlify/lib/deeper.mjs';
import {classify,completeAnswers,selections} from '../netlify/lib/questions.mjs';
test('a nationwide warrant requires separate custody reporting and cannot imply a reward',()=>{
 const title='Agent charged in Alex Pretti shooting';
 assert.deepEqual(indexedLinks({title}),[county]);
 const html='<p>12/15/2026</p><p>Hennepin charged Border Patrol agent Jesus Ochoa for the fatal shooting of Alex Pretti. A nationwide warrant for his arrest has been issued.</p><p>27-CR-26-32816</p>';
 const r=extractRecord(county,html);
 assert.equal(extractRecord(county,html+'<p>New reward notice</p>'),undefined);
 const points=[{section:0,text:'The state filed charges.'},{section:2,text:r.text,label:r.label},{section:3,text:'The charge is not a conviction.'}];
 assert.equal(completeAnswers(points,[{},r,{}]),false);
 points[2].text='The application said his whereabouts were unknown.';
 assert.equal(completeAnswers(points,[{},r,{}]),true);
 assert.equal(completeAnswers(points,[{},{},{}]),false);
});
test('recover a single named response and preserve omitted high-value records',()=>{
 const c={id:'c0',evidence:[{url:'lead'},{url:'response'}],records:['The oversight gap','Who was actually charged','The financial relationship','What changed for other suppliers','Who bore the tariff','What changed since the prior filing'].map((label,i)=>({label,url:'record'+i}))};
 const raw={underlying_mechanism_beyond_the_headline:[0],who_benefits_or_pays_and_how_much:[4],historical_or_documentary_context:[3],what_remains_unproven:[5]};
 assert.deepEqual(selections(raw,[c,c]),[]);
 const [item]=selections(raw,[c]);
 const selected=classify(item,c,[{index:1,label:'Limits of the evidence'}]);
 assert.equal(selected.sections.size,8);
 assert.equal(selected.sections.get('record3'),0);
 assert.equal(selected.sections.get('response'),3);
 assert.equal(classify({answers:[[0],[99],[],[]]},c,[]),undefined);
 assert.equal(completeAnswers([{text:'A single claim',section:0}]),false);
});
