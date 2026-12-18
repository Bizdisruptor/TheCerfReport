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
