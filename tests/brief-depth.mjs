import test from 'node:test';
import assert from 'node:assert/strict';
import {assess} from '../netlify/functions/cerf-news.mjs';
import {reportingBrief,readerItem} from '../netlify/lib/reporting-brief.mjs';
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
 const point=reportingBrief(lead,[lead],[],now).brief.points[0];
 assert.equal(point.text,first);
 assert.equal(point.context.text,comparison);
});

test('reported earnings precede guidance, both tied to the same citation',()=>{
 const forecast='Pine forecast quarterly revenue of $20 billion and earnings of $3 per share.';
 const result='Pine shares fell 4% after the company reported earnings of $2 per share.';
 const lead={...article,context:[forecast,result,result]};
 const item=reportingBrief(lead,[lead],[],now);
 assert.equal(item.brief.sources.length,1);
 assert.deepEqual(item.brief.points,[{kind:'report',text:result,citation:1,context:{kind:'estimate',text:forecast}}]);
 assert.ok(validBrief(item,[],now));
 assert.equal(readerItem(item,['Example'],now),undefined);
 item.brief.points[0].context.text=result;
 assert.equal(validBrief(item,[],now),false);
});

test('a single fact is not repeated to fill space',()=>{
 const text='Pine reported earnings of $2 per share in its fiscal first quarter.';
 const lead={...article,context:[text,text],summary:{text,kind:'publisher'}};
 assert.equal(reportingBrief(lead,[lead],[],now).brief.points[0].context,undefined);
});

test('an editorial correction can be read from cache without changing source identity or original data',()=>{
 const lead={...article,url:'https://www.cbsnews.com/news/uss-george-hw-bushs-aircraft-carrier-deployment-extended-iran-war/',
  title:"USS George H.W. Bush's deployment extended amid Iran war",publication:'CBS News',
  context:["Bush aircraft carrier's deployment again, after already spending more than eight months at sea, multiple U.S. officials told CBS News."]};
 const item=reportingBrief(lead,[lead],[],now);
 assert.equal(readerItem(item,[],now).brief.points[0].text,lead.context[0]);
 // A legacy entry from before story-only extraction still receives its correction.
 delete item.brief.bodyBased;
 const corrected=readerItem(item,[],now);
 assert.match(corrected.brief.points[0].text,/three times/);
 assert.match(corrected.brief.points[0].context.text,/six to seven months/);
 assert.equal(corrected.brief.sources[0].url,lead.url);
 assert.ok(validBrief(corrected,[],now));
 assert.equal(item.brief.points[0].text,lead.context[0]);
 assert.equal(readerItem(item,['CBS News'],now),undefined);
});

test('scheduled and on-demand evidence comes from the story, even when the preview scores higher',async()=>{
 const {buildCandidates}=await import('../netlify/functions/refresh-briefs.mjs');
 const detail='Pine closed its oldest factory in March and moved production to Ohio.';
 const preview='Pine reported $900 billion in revenue and expects to double its earnings.';
 const lead={...article,summary:{text:preview},context:[detail],screenedAt:now};
 const [candidate]=buildCandidates([lead],now);
 assert.equal(candidate.evidence[0].description,detail);
 assert.deepEqual(candidate.evidence[0].context,[]);
 const result=reportingBrief(lead,[lead],[],now);
 assert.equal(result.brief.points[0].text,detail);
 assert.ok(!JSON.stringify(result).includes(preview));
 const limited={...lead,context:[],bodyPreview:'Pine moved its production line to Ohio after negotiations with local officials…'};
 const [point]=reportingBrief(limited,[limited],[],now).brief.points;
 assert.equal(point.kind,'excerpt');
 assert.equal(point.text,limited.bodyPreview);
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
 const [point]=reportingBrief(lead,[lead],[],now).brief.points;
 assert.equal(point.text,impact);
 assert.equal(point.context.text,past);
});
