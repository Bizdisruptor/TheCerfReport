import assert from 'node:assert/strict';import {assess,handler} from '../netlify/functions/cerf-news.mjs';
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
import {balancedCandidates,balancedPublish,creditedSource} from '../netlify/functions/cerf-news.mjs';
const rows=[...Array.from({length:8},(_,i)=>({url:'https://www.npr.org/'+i,title:'NPR '+i,date:100-i,source:'NPR'})),...Array.from({length:4},(_,i)=>({url:'https://www.cbsnews.com/'+i,title:'CBS '+i,date:70-i,source:'CBS'})),...Array.from({length:4},(_,i)=>({url:'https://abcnews.com/'+i,title:'ABC '+i,date:60-i,source:'ABC'}))];
assert.equal(new Set(balancedCandidates([{items:rows}],3).map(a=>a.source)).size,3);
assert.equal(new Set(balancedPublish(rows).slice(0,3).map(a=>a.source)).size,3);
assert.equal(balancedPublish(rows).filter(a=>a.source==='NPR').length,3);
assert.equal(creditedSource(good.replace('"@type":"NewsArticle"','"@type":"NewsArticle","author":[{"name":"Reporter Associated Press"}]'),'ABC News'),'AP via ABC News');
assert.equal(creditedSource(good,'ABC News'),'ABC News');
console.log('5 publisher diversity and attribution fixtures passed');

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
