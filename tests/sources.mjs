import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assess,serveNews as handler} from '../netlify/functions/cerf-news.mjs';

const doi='10.1371/journal.pmed.1000001';
const url='https://journals.plos.org/plosmedicine/article?id='+doi;
const section='<div class="section"><p>'+'study '.repeat(90)+'</p></div>';
const paper='<meta name="citation_journal_title" content="PLOS Medicine">'+
 '<meta name="citation_article_type" content="Research Article">'+
 '<meta name="citation_doi" content="'+doi+'"><p id="licenseShort">Open Access</p>'+
 '<div id="artText">'+section+section+'</div>';

test('only matching full-text open research passes journal checks',()=>{
 assert.equal(assess(paper,url),'screened');
 for(const html of [paper.replace('Open Access',''),paper.replace('Research Article','Editorial'),
   paper.replace(doi,'unrelated'),paper.replaceAll('class="section"','class="abstract"'),
   paper+'<div>Register to read</div>',paper+'<div class="paywall">Subscribers</div>']){
  assert.notEqual(assess(html,url),'screened');
 }
 assert.notEqual(assess(paper,url.replace('journals.plos.org','example.org')),'screened');
});
test('HBR metered destinations stay out even with otherwise positive metadata',()=>{
 const article='<script type="application/ld+json">{"@type":"Article","isAccessibleForFree":true}</script><article>'+section+section+'</article>';
 assert.equal(assess(article+'<script>{"paywallEligible":true}</script>','https://hbr.org/2026/12/example'),'restricted');
});
test('catalog groups desks, and individual journals remain selectable',async()=>{
 const names=JSON.parse((await handler({queryStringParameters:{category:'sources'}})).body);
 for(const name of ['PLOS Medicine','PLOS Digital Health','PLOS Global Public Health','Harvard Business Review','Harvard Gazette','Knowledge at Wharton','NPR'])assert.ok(names.includes(name));
 assert.equal(names.filter(s=>s.startsWith('NPR')).length,1);
});

test('new sources are individually selectable and access flags override public paths',async()=>{
 const names=JSON.parse((await handler({queryStringParameters:{category:'sources'}})).body);
 for(const name of ['BBC News','Deutsche Welle','The Guardian','ABC Australia','Roll Call','AGDAILY','CBC News','Quanta Magazine','Banking Dive','Farm Progress','Engadget'])assert.ok(names.includes(name),name);
 const link='https://www.agdaily.com/news/field-report/';
 const meta='<link rel="canonical" href="'+link+'"><meta property="og:type" content="article"><meta property="og:url" content="'+link+'"><meta property="article:published_time" content="2026-12-15T12:00:00Z">';
 const page=meta+'<main><h1>Field report</h1>'+section+section+'</main>';
 assert.equal(assess(page,link),'screened');
 for(const extra of ['<p>Sign in to read</p>','<div class="sponsored-header">Partner</div>','<meta property="article:content_tier" content="premium">','<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":"https://schema.org/False"}</script>'])
  assert.notEqual(assess(page+extra,link),'screened');
 assert.equal(assess(page,link+'unrelated/'),'unknown');
});

test('Techmeme discovers original stories without becoming a second reporting source',async t=>{
 const {collectFeeds,screen}=await import('../netlify/functions/cerf-news.mjs');
 const {menu,narrative,validBrief}=await import('../netlify/lib/narrative.mjs');
 const now=Date.now(),url='https://www.bbc.com/news/articles/example';
 const item=link=>'<item><link>https://www.techmeme.com/261218/p13</link><pubDate>'+new Date(now-1000).toUTCString()+
  '</pubDate><description><![CDATA[<b><a href="'+link+'">Aggregator headline about energy prices</a></b> Feed commentary]]></description></item>';
 const rss='<rss><channel>'+item(url)+item('https://unknown.example/story')+item('http://www.bbc.com/insecure')+'</channel></rss>';
 const title='Energy prices fall as new projects enter service';
 const text='Energy prices fell by ten percent last month after new projects started producing power.';
 const page='<html lang="en"><script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":true}</script>'+
  '<article><h1>'+title+'</h1>'+'<p>'+text+'</p><p>Lower energy prices will affect families who use electricity for heating.</p><p>The government announced a new plan to improve the supply of electricity in the city and officials said the changes will take effect next year. The first plants will open between the downtown station and the hospital, where workers have been asking for better service for several years. A public meeting will be held on Thursday to discuss how the new lines will connect with the railway. Residents who cannot attend can send their comments to the council by mail or through its website. The mayor said the budget would also cover repairs to the roads near the schools and the construction of two new shelters for passengers waiting in the rain.</p>'+'</article></html>';
 t.mock.method(globalThis,'fetch',async link=>new Response(String(link)===url?page:String(link)==='https://www.techmeme.com/feed.xml'?rss:'<rss><channel><title>Empty</title></channel></rss>'));
 const feed=(await collectFeeds('technology')).find(r=>r.source==='Techmeme');
 assert.equal(feed.items.length,1);
 const lead=await screen(feed.items[0]);
 assert.equal(lead.title,title);
 assert.equal(lead.url,url);
 assert.equal(lead.publication,'BBC News');
 assert.equal(lead.via,'Techmeme');
 const result=narrative(lead,menu(lead));
 assert.equal(result.brief.changed,text);
 assert.equal(result.brief.sources[0].name,'BBC News');
 assert.equal(validBrief(result,['Techmeme'],Date.now()),false);
 assert.equal(validBrief(result,['BBC News'],Date.now()),false);
 for(const exclude of ['Techmeme','BBC News']){
  const response=await handler({queryStringParameters:{category:'technology',exclude}},async()=>({time:now,checked:[lead],results:[feed]}));
  assert.equal(JSON.parse(response.body).articles.length,0);
 }
});
