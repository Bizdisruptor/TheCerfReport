import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCandidates,validateEditorial} from '../netlify/functions/refresh-briefs.mjs';

const now=Date.now(),article=(title,url,publication,category,summary='')=>({title,url,publication,source:publication,category,date:now-60000,language:'en',score:60,summary:{kind:'publisher',text:summary}});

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
 const raw={items:[{id:'missing',what_happened:'Invented',why_it_matters:'Invented'},{id:candidates[0].id,what_happened:'The company reported substantially higher annual revenue.',why_it_matters:'The result is consequential for the memory-chip market and AI supply chain.',uncertainty:'Future demand remains uncertain.',confidence:'high'}]};
 const output=validateEditorial(raw,candidates);
 assert.equal(output.length,1);
 assert.equal(output[0].brief.sources[0].url,output[0].url);
 assert.equal(output[0].brief.confidence,'high');
});
