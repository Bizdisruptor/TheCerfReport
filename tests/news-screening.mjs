import assert from 'node:assert/strict';import {assess,serveNews as handler} from '../netlify/functions/cerf-news.mjs';
const url='https://www.example.com/a',npr='https://www.npr.org/a';
const good='<script type="application/ld+json">'+JSON.stringify({'@type':'NewsArticle',isAccessibleForFree:true})+'</script><article><p>'+'word '.repeat(180)+'</p></article>';
assert.equal(assess(good,url),'screened');
assert.equal(assess(good.replace('true','false'),url),'restricted');
assert.equal(assess(good.replace('true','null'),url),'unknown');
assert.equal(assess(good.replace('true','null'),npr),'screened');
assert.equal(assess(good+'<div class="paywall">Subscribe to read</div>',url),'restricted');
assert.equal(assess(good,url,403),'unavailable');
assert.equal(assess(good.replace('word '.repeat(180),'short'),url),'unknown');
assert.equal(assess(good.replace('NewsArticle','OpinionNewsArticle'),url),'not-news');
assert.equal((await handler({queryStringParameters:{category:'invalid'}})).statusCode,400);
console.log('9 screening/API fixtures passed');
import {articleMaxAge,balancedCandidates,balancedPublish,categoryMismatch,creditedSource,deduplicateStories,importance,sameStory} from '../netlify/functions/cerf-news.mjs';
const rows=[...Array.from({length:8},(_,i)=>({url:'https://www.npr.org/'+i,title:'NPR '+i,date:100-i,source:'NPR'})),...Array.from({length:4},(_,i)=>({url:'https://www.cbsnews.com/'+i,title:'CBS '+i,date:70-i,source:'CBS'})),...Array.from({length:4},(_,i)=>({url:'https://abcnews.com/'+i,title:'ABC '+i,date:60-i,source:'ABC'}))];
assert.equal(new Set(balancedCandidates([{items:rows}],3).map(a=>a.source)).size,3);
assert.equal(balancedPublish(rows).filter(a=>a.source==='NPR').length,3);
const broadRows=Array.from({length:8},(_,source)=>Array.from({length:8},(_,i)=>({url:'https://source'+source+'.com/'+i,title:'Story '+source+' '+i,date:100-i,source:'Source '+source}))).flat();
assert.equal(balancedCandidates([{items:broadRows}],48).length,48);
assert.equal(new Set(balancedCandidates([{items:broadRows}],48).map(a=>a.source)).size,8);
assert.equal(creditedSource(good.replace('"@type":"NewsArticle"','"@type":"NewsArticle","author":[{"name":"Reporter Associated Press"}]'),'ABC News'),'AP via ABC News');
assert.equal(creditedSource(good,'ABC News'),'ABC News');
console.log('5 publisher diversity and attribution fixtures passed');

assert.ok(importance({title:'Micron revenue jumps 298% year over year'})>=4);
assert.ok(importance({title:'Nationwide arrest warrant issued for federal agent'})>=4);
assert.ok(importance({title:'Markets enter bear market as Wall Street plunges'})>=3);
assert.ok(importance({title:'Zelensky offers to step down to secure peace'})>=4);
assert.ok(importance({title:'Nvidia loses half its value as shares plunge'})>=4);
assert.ok(importance({title:'Head of UK coastguard resigns'})<4);
assert.ok(importance({title:'How to watch the celebrity holiday special'})<=1);
assert.equal(categoryMismatch('FDA approves blood test for cancer','finance'),true);
assert.equal(categoryMismatch('Oracle earnings jump as cloud revenue rises','finance'),false);
const ranked=balancedPublish([
 {url:'https://npr.org/soft',title:'How to watch a holiday special',date:200,source:'NPR',category:'business'},
 {url:'https://bbc.com/hard',title:'Supreme Court rules on landmark case',date:100,source:'BBC News',category:'political'}
]);
assert.equal(ranked[0].source,'BBC News');
assert.ok(ranked[0].score>ranked[1].score);
console.log('6 significance-ranking fixtures passed');

const now=Date.now(),duplicateCoverage=[
 {url:'https://bbc.com/micron',title:'Micron revenue jumps 298% year over year',date:now,publication:'BBC News',source:'BBC News',category:'business'},
 {url:'https://cnbc.com/micron',title:'Micron posts 298% annual revenue increase',date:now-60000,publication:'CNBC',source:'CNBC',category:'finance'}
];
assert.equal(sameStory(duplicateCoverage[0],duplicateCoverage[1]),true);
assert.equal(deduplicateStories(duplicateCoverage).length,1);
assert.equal(deduplicateStories(duplicateCoverage)[0].corroboration,2);
assert.equal(balancedPublish(duplicateCoverage).length,1);
assert.equal(sameStory(
 {title:'Supreme Court rules on abortion case',date:now},
 {title:'Supreme Court hears voting rights case',date:now}
),false);
assert.equal(sameStory(
 {title:'Company cuts 200 jobs after merger',date:now},
 {title:'Company cuts 500 jobs after merger',date:now}
),false);
assert.equal(sameStory(
 {title:'Officer charged with murder in death of Alex Pretti. And, takeaways from G20',date:now},
 {title:'US immigration agent charged with murder over Alex Pretti shooting',date:now}
),true);
assert.equal(sameStory(
 {title:'Trump envoys oversee war’s largest prisoner swap even as U.S. warmth with Russia dismays Ukraine',date:now},
 {title:'Russia, Ukraine begin what is expected to be largest POW exchange of the war',date:now}
),true);
assert.equal(sameStory(
 {title:'US states sue OpenAI, Anthropic and Google to stop ultrahazardous AI',date:now},
 {title:'States sue OpenAI, Meta, Anthropic and Chinese AI giants over catastrophic risks',date:now}
),true);
console.log('9 duplicate-story fixtures passed');
assert.equal(articleMaxAge('finance'),48*3600000);
assert.equal(articleMaxAge('political'),48*3600000);
assert.equal(articleMaxAge('science'),72*3600000);
assert.equal(articleMaxAge('health'),72*3600000);
console.log('4 freshness-window fixtures passed');

// A politics section is not sufficient evidence that its AP wire story is political.
const misfiledSports=good.replace('"@type":"NewsArticle"','"@type":"NewsArticle","articleSection":"Politics","keywords":"Sports, Athlete injuries, NFL football, Football","author":[{"name":"GREG BEACHAM AP sports writer"}]');
assert.equal(assess(misfiledSports,'https://abcnews.com/Politics/wireStory/rams-lose-key-starter-injury-season-teetering-failure-138925538'),'not-news');
assert.equal(assess(good.replace('"@type":"NewsArticle"','"@type":"NewsArticle","articleSection":"Politics","keywords":"Head injuries, Sports, NFL football, Football"'),'https://abcnews.com/Politics/wireStory/browns-opt-backfield-committee-approach-after-success-falcons-138925721'),'not-news');
assert.equal(assess(good+'<meta name="keywords" content="Sports, Football">',url),'not-news');
assert.equal(assess(good,'https://www.example.com/sports/a'),'not-news');
assert.equal(assess(good.replace('"@type":"NewsArticle"','"@type":"NewsArticle","author":[{"name":"AP sports writer"}]'),url),'not-news');
assert.equal(assess(good.replace('"@type":"NewsArticle"','"@type":"NewsArticle","articleSection":"Politics","keywords":"Congress, Public policy, Sports medicine"'),url),'screened');
console.log('6 sports-topic screening fixtures passed');

// New open-web sources preserve the original visible-body and gate tests.
const noFlag=good.replace('"isAccessibleForFree":true','"isAccessibleForFree":null');
assert.equal(assess(noFlag,'https://techcrunch.com/2026/12/14/example/'),'screened');
assert.equal(assess(noFlag+'<div>Subscribe to read</div>','https://techcrunch.com/2026/12/14/example/'),'restricted');
assert.equal(assess(noFlag,'https://arstechnica.com/security/2026/12/example/'),'screened');
assert.equal(assess(noFlag,'https://arstechnica.com/subscribe/'),'unknown');
const reg='https://www.theregister.com/systems/2026/12/14/example/1';
const regTeaser='<div class="toplist-results"><div class="text paywall-position-hidePaywallLabel"><div class="kicker-paywall-container">Updated</div>Other story</div></div>';
assert.equal(assess(good+regTeaser,reg),'screened');
assert.equal(assess(good+regTeaser+'<div class="paywall">Subscriber content</div>',reg),'restricted');
assert.equal(assess(noFlag+regTeaser,reg),'restricted');
const cnbcUrl='https://www.cnbc.com/2026/12/14/example.html';
const pageData=(premium,url=cnbcUrl)=>'<script>window.__s_data='+JSON.stringify({page:{data:{brand:'cnbc',type:'cnbcnewsstory',url,premium}}})+';window.other={};</script>';
assert.equal(assess(noFlag+pageData(false),cnbcUrl),'screened');
assert.equal(assess(noFlag+pageData(true),cnbcUrl),'restricted');
assert.equal(assess(noFlag+pageData(false,'https://www.cnbc.com/other.html'),cnbcUrl),'unknown');
assert.equal(assess(noFlag+pageData(false)+'<div>Subscribe to read</div>',cnbcUrl),'restricted');
assert.equal(assess(noFlag+pageData(false)+pageData(true),cnbcUrl),'restricted');
console.log('12 added publisher screening fixtures passed');

assert.equal(assess(noFlag.replace('<article>','<div class="ArticleBody-articleBody">').replace('</article>','</div>')+pageData(false),cnbcUrl),'screened');
console.log('CNBC visible page-body fixture passed');

import {articleSummary} from '../netlify/functions/cerf-news.mjs';
const headline='Markets react to the news';
const description='A report from economists explains how the latest market movements reflect changes in inflation expectations.';
const meta=desc=>'<meta name="description" content="'+desc+'">';
assert.deepEqual(articleSummary(good+meta(description),url,headline),{kind:'publisher',text:description});
assert.equal(articleSummary(good+meta(headline),url,headline),undefined);
assert.equal(articleSummary(good,url,headline,'The post Markets react to the news appeared first on Example.'),undefined);
assert.equal(articleSummary(good,url,headline),undefined);
assert.equal(articleSummary(good,url,headline,description).text,description);
assert.equal(articleSummary(good+meta('Subscribe to read this report about changing economic conditions today.'),url,headline),undefined);
const huge=Array.from({length:60},(_,i)=>'word'+i).join(' ');
assert.equal(articleSummary(good+meta(huge),url,headline).text.trim().split(/\s+/).length,25);
assert.equal(articleSummary(good+'<meta name="description" content="&lt;script&gt;bad()&lt;/script&gt;'+description+'">',url,headline).text,description);
const pp='https://www.propublica.org/article/test';
const highlights='<div class="wp-block-propublica-reporting-highlights"><h3>Reporting Highlights</h3><ul><li><strong>Costly Internet:</strong> The story details the public subsidy system.</li><li><strong>Lost Competition:</strong> The rules affect market incentives.</li></ul></div>';
const preview=articleSummary(good+meta(huge)+highlights,pp,headline);
assert.deepEqual(preview.topics,['Costly Internet','Lost Competition']);
assert.ok(preview.text.split(/\s+/).length+preview.topics.join(' ').split(/\s+/).length<=25);
assert.equal(articleSummary(good+highlights,pp,headline).kind,'highlight-excerpt');
assert.equal(articleSummary(good,'https://www.propublica.org/article/alaska-schools-internet-gci','Alaska school internet').items.length,3);
console.log('12 summary extraction, attribution and length fixtures passed');
