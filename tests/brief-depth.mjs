import test from 'node:test';
import assert from 'node:assert/strict';
import {assess} from '../netlify/functions/cerf-news.mjs';
import {menu,narrative} from '../netlify/lib/narrative.mjs';
const make=a=>narrative(a,menu(a));
import {validBrief} from '../netlify/lib/brief-state.mjs';

const now=Date.now();
const article={title:'Pine earnings beat estimates but shares fall',date:now-1000,category:'finance',language:'en',
 url:'https://example.org/earnings',publication:'Example',source:'Example'};

test('a deployment comparison survives screening without splitting a name at initials',()=>{
 const first='The Navy extended the USS George H.W. Bush deployment for a third time after more than eight months at sea, officials said.';
 const comparison='Traditionally, a deployment lasts for six to seven months, but extensions have become common in recent years.';
 const evidence={};
 const meta='<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":true}</script>';
 assert.equal(assess(meta+'<article><p>'+first+' '+comparison+'</p><p>'+'Word '.repeat(120)+'</p></article>',article.url,200,'political',evidence),'screened');
 assert.deepEqual(evidence.context,[first,comparison]);
 const lead={...article,title:'USS George H.W. Bush deployment extended again',context:evidence.context};
 const point=make(lead).brief;
 assert.equal(point.changed,first);
 assert.equal(point.why,comparison);
});

test('reported earnings precede guidance, both tied to the same citation',()=>{
 const forecast='Pine forecast quarterly revenue of $20 billion and earnings of $3 per share.';
 const result='Pine shares fell 4% after the company reported earnings of $2 per share.';
 const lead={...article,context:[forecast,result,result]};
 const item=make(lead);
 assert.equal(item.brief.sources.length,1);
 assert.equal(item.brief.changed,result);
 assert.equal(item.brief.why,forecast);
 assert.ok(validBrief(item,[],now));
 assert.equal(validBrief(item,['Example'],now),false);
 item.brief.why=result;
 assert.equal(validBrief(item,[],now),false);
});

test('a single fact is not repeated to fill space',()=>{
 const text='Pine reported earnings of $2 per share in its fiscal first quarter.';
 const lead={...article,context:[text,text],summary:{text,kind:'publisher'}};
 assert.equal(menu(lead),undefined);
});

test('legacy excerpts never receive an unchecked editorial replacement',()=>{
 const item={...article,brief:{format:'reporting-v1',points:[{text:'Legacy'}]}};
 assert.equal(validBrief(item,[],now),false);
});

test('scheduled and on-demand evidence comes from the story, even when the preview scores higher',async()=>{
 const {buildCandidates}=await import('../netlify/functions/refresh-briefs.mjs');
 const detail='Pine closed its oldest factory in March and moved production to Ohio.';
 const preview='Pine reported $900 billion in revenue and expects to double its earnings.';
 const lead={...article,summary:{text:preview},context:[detail],screenedAt:now};
 const [candidate]=buildCandidates([lead],now);
 assert.equal(candidate.evidence[0].description,detail);
 assert.deepEqual(candidate.evidence[0].context,[]);
 assert.equal(menu(lead),undefined);
 assert.equal(menu({...lead,context:[],bodyPreview:preview}),undefined);
});

test('the article body wins over unrelated text in a larger page container',()=>{
 const sentence='Pine closed its oldest factory in March and moved production to Ohio.';
 const extra='Another company reported record revenue after firing its president last week.';
 const page='<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":true}</script>'+
  '<main><article>'+
  ('<p>'+sentence+'</p>').repeat(10)+'</article>'+('<p>'+extra+'</p>').repeat(20)+'</main>';
 const evidence={};
 assert.equal(assess(page,article.url,200,'finance',evidence),'screened');
 assert.ok(evidence.context.includes(sentence));
 assert.ok(!evidence.context.includes(extra));
});

test('current impact leads historical comparisons from the same story',()=>{
 const past='The watchdog previously fined retailers that failed to protect customer information.';
 const impact='Cyber attacks affected three retailers when customer records were accessed this week.';
 const lead={...article,title:'Retailers disclose cyber attacks on customer accounts',context:[past,impact]};
 const point=make(lead).brief;
 assert.equal(point.changed,impact);
 assert.equal(point.why,past);
});

test('Epstein veto stays separate from a Luigi Mangione roundup, related cards and other outlets',()=>{
 const vote='The House voted 415 to five to override Trump in a rare bipartisan rebuke of the president.';
 const law='The veto override means officials must publish additional Epstein files within 30 days.';
 const gap='It remains unclear whether the Epstein files will be released before the deadline.';
 const other='A judge ordered a hearing for Luigi Mangione after Trump commented on the case.';
 const html='<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":true}</script>'+
  '<article><p>'+vote+'</p><section class="related-links"><p>'+other+'</p></section><p>'+law+'</p><p>'+gap+'</p>'+
  '<h2>Other news</h2>'+('<p>'+other+'</p>').repeat(10)+'</article>';
 const e={};
 assert.equal(assess(html,article.url,200,'political',e),'screened');
 assert.deepEqual(e.story,[vote,law,gap]);
 const lead={...article,title:'Trump says he has nothing to hide after Congress overrides Epstein files veto',story:[other,...e.story]};
 const result=make(lead);
 assert.deepEqual(menu(lead),{changed:vote,why:[law],uncertain:gap});
 assert.equal(validBrief(result,[],now,lead),true);
 assert.doesNotMatch(JSON.stringify(result),/Mangione/);
 const mixed=narrative(lead,{changed:vote,why:[other]});
 assert.equal(validBrief(mixed,[],now,lead),false);
 assert.equal(menu({...lead,story:[vote,other]}),undefined);
});

test('current earnings and consensus survive list extraction while historical losses cannot lead',()=>{
 const meta='<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":true}</script>';
 const opening='Pine reported earnings and revenue that topped estimates amid rising demand for chips.';
 const past='Just three years ago, excess supply caused Pine revenue to fall 50% and the company cut 15% of its workforce.';
 const forecast='Pine forecast revenue of $12 billion and earnings per share of $4 next quarter.';
 const html=meta+'<article><p>'+opening+'</p><ul><li><strong>Revenue:</strong> $11 billion vs. $10 billion expected</li>'+
  '<li><strong>Earnings per share:</strong> $3.80 adjusted vs. $3.40 expected</li><li>Other stock rose 91%.</li></ul>'+
  '<p>'+forecast+'</p><p>'+past+'</p><p>'+'Words '.repeat(120)+'</p></article>';
 const lead={...article};
 assert.equal(assess(html,article.url,200,'finance',lead),'screened');
 const item=make(lead);
 assert.match(item.brief.changed,/11 billion.*10 billion.*3.80.*3.40/);
 assert.doesNotMatch(item.brief.changed,/years ago|91%/);
 assert.equal(item.brief.why,forecast);
 lead.story=lead.story.filter(s=>!s.startsWith('Revenue:'));
 assert.doesNotMatch(make(lead).brief.changed,/11 billion/);
 assert.equal(validBrief(item,[],now,lead),false);
 assert.equal(menu({...article,context:[past,forecast]}),undefined);
});

test('a related card cannot truncate the funding terms or supply the threshold',()=>{
 const title='Farm bill passes with SNAP delay';
 const meta='<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":true}</script>';
 const html=meta+'<article><p>The farm bill passed the Senate by a vote of 80 to 20 after clearing the House on Tuesday.</p>'+
  '<p>The debate concerned a change in SNAP’s funding model and federal spending. For the first time, states will be required to pay for a portion of food aid. Historically, those benefits have been covered in full by the federal government.</p>'+
  '<section class="bucketblock"><h3><a href="/other">Another story</a></h3><p>The other threshold is 95%.</p></section>'+
  '<p>But with the new farm bill, negotiators secured a two-year delay.</p><h3>A funding change</h3>'+
  '<p>Under the existing law, most states were required to start paying for food benefits next year if their error rate was 7% or higher.</p>'+
  '<p>Some state SNAP agencies warned that they may have to narrow eligibility if costs rise.</p><p>Officials will review the payment data annually and publish updated estimates for each state before the next budget cycle begins.</p></article>';
 const lead={...article,title};
 assert.equal(assess(html,article.url,200,'political',lead),'screened');
 const b=make(lead).brief;
 assert.match(b.changed,/80 to 20.*two-year delay/);
 assert.match(b.why,/states will be required to pay/);
 assert.match(b.changed+' '+b.why+' '+b.uncertain,/SNAP/);
 assert.match(b.why,/7%/);
 assert.match(b.uncertain,/eligibility/);
 assert.doesNotMatch(JSON.stringify(lead.story),/95%/);
 assert.doesNotMatch(menu({...lead,story:lead.story.filter(x=>!x.includes('7%'))}).why[0],/7%/);
});

test('a veto override explains enforcement, both votes and a potential challenge only when reported',()=>{
 const lead={...article,title:'Congress overrides files veto',story:[
  "Congress overrode the president's veto of a bill forcing the release of agency files.",
  'Both chambers overturned the veto and immediately enacted the bill into law.',
  'The House voted 410 to eight to override the veto on Friday.',
  'In the Senate, only one lawmaker, a Republican, voted against it, with the other 97 senators voting in favour of overturning the veto.',
  'Under the new law, states can sue the agency over records unlawfully withheld.',
  'He backed the vote, while his attorney general, Jane Doe, signalled that legal challenges could be mounted to block its implementation.'
 ]};
 const b=make(lead).brief;
 assert.match(b.changed,/410.*97/);
 assert.match(b.changed+' '+b.why,/release of agency files.*can sue/);
 assert.match(b.uncertain,/Jane Doe.*could/);
 lead.story.pop();
 assert.equal(make(lead).brief.uncertain,undefined);
});

test('specific terms connect a decision to its cost without relying on headline repetition',()=>{
 const decision='Pine approved a water treatment upgrade for 17 coastal districts.';
 const cost='Coastal districts must pay $7 million each for replacement pumps.';
 const lead={...article,title:'Pine approves water treatment upgrade',context:[decision,cost]};
 assert.equal(make(lead).brief.why,cost);
 assert.equal(menu({...lead,context:[decision,'Coastal resorts must pay $7 million each for replacement pumps.']}),undefined);
});

test('the vote and a politician’s reaction cannot substitute for the effect of a bill',()=>{
 const lead={...article,title:'Congress overrides presidential veto of disclosure bill',context:[
  'The House voted 420 to 15 to override the presidential veto of the disclosure bill.',
  'The president argued the disclosure bill would put officials at risk of a court battle.'
 ]};
 assert.equal(menu(lead),undefined);
 lead.context.push('The disclosure bill requires every agency to release its records by March 15.');
 assert.match(menu(lead).why[0],/March 15/);
 assert.doesNotMatch(menu(lead).why[0],/argued/);
});
