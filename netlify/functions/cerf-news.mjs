import { XMLParser } from 'fast-xml-parser';
import { load } from 'cheerio';
const feeds = {
  "political": [
    [
      "NPR Politics",
      "https://feeds.npr.org/1014/rss.xml",
      [
        "npr.org"
      ]
    ],
    [
      "PBS Politics",
      "https://www.pbs.org/newshour/feeds/rss/politics",
      [
        "pbs.org"
      ]
    ],
    [
      "ProPublica",
      "https://www.propublica.org/feeds/propublica/main",
      [
        "propublica.org"
      ]
    ]
  ],
  "world": [
    [
      "NPR International",
      "https://feeds.npr.org/1004/rss.xml",
      [
        "npr.org"
      ]
    ],
    [
      "PBS NewsHour",
      "https://www.pbs.org/newshour/feeds/rss/world",
      [
        "pbs.org"
      ]
    ],
    [
      "Al Jazeera",
      "https://www.aljazeera.com/xml/rss/all.xml",
      [
        "aljazeera.com"
      ]
    ],
    [
      "France 24",
      "https://www.france24.com/en/rss",
      [
        "france24.com"
      ]
    ]
  ],
  "finance": [
    [
      "NPR Economy",
      "https://feeds.npr.org/1017/rss.xml",
      [
        "npr.org"
      ]
    ],
    [
      "PBS NewsHour",
      "https://www.pbs.org/newshour/feeds/rss/economy",
      [
        "pbs.org"
      ]
    ]
  ],
  "business": [
    [
      "NPR Business",
      "https://feeds.npr.org/1006/rss.xml",
      [
        "npr.org"
      ]
    ],
    [
      "PBS NewsHour",
      "https://www.pbs.org/newshour/feeds/rss/economy",
      [
        "pbs.org"
      ]
    ]
  ],
  "mountain_biking": [
    [
      "Singletracks",
      "https://www.singletracks.com/feed/",
      [
        "singletracks.com"
      ]
    ],
    [
      "The Radavist",
      "https://theradavist.com/feed/",
      [
        "theradavist.com"
      ]
    ]
  ],
  "snowboarding": [
    [
      "Whitelines",
      "https://whitelines.com/feed",
      [
        "whitelines.com"
      ]
    ],
    [
      "Snowboard Magazine",
      "https://snowboardmag.com/feed",
      [
        "snowboardmag.com"
      ]
    ]
  ],
  "farming": [
    [
      "Cornell Small Farms",
      "https://smallfarms.cornell.edu/feed/",
      [
        "cornell.edu"
      ]
    ],
    [
      "Civil Eats",
      "https://civileats.com/feed/",
      [
        "civileats.com"
      ]
    ],
    [
      "ProPublica Environment",
      "https://www.propublica.org/feeds/propublica/topics/environment",
      [
        "propublica.org"
      ]
    ]
  ],
  "technology": [
    [
      "The Register",
      "https://www.theregister.com/headlines.atom",
      [
        "theregister.com"
      ]
    ],
    [
      "Ars Technica",
      "https://feeds.arstechnica.com/arstechnica/index",
      [
        "arstechnica.com"
      ]
    ],
    [
      "NPR Technology",
      "https://feeds.npr.org/1019/rss.xml",
      [
        "npr.org"
      ]
    ]
  ],
  "science": [
    [
      "NPR Science",
      "https://feeds.npr.org/1007/rss.xml",
      [
        "npr.org"
      ]
    ],
    [
      "PBS NewsHour",
      "https://www.pbs.org/newshour/feeds/rss/science",
      [
        "pbs.org"
      ]
    ]
  ]
};
const parser = new XMLParser({ignoreAttributes:false,processEntities:false,parseTagValue:false,removeNSPrefix:true});
const cache = new Map();
const OPEN = new Set(['npr.org','pbs.org','propublica.org','aljazeera.com','france24.com']);
const blockedTypes = /OpinionNewsArticle|ReviewNewsArticle|AdvertiserContentArticle|SponsoredContentArticle/i;
const articleTypes = /^(NewsArticle|ReportageNewsArticle|Article|AnalysisNewsArticle)$/i;
const badLabel = /(?:^|[/\s-])(opinion|editorial|sponsored|advertorial|press-release|shopping|deals|reviews?)(?:$|[/\s-])/i;
const gateText = /subscribe to (?:continue|read|unlock|access)|sign (?:in|up) to (?:continue|read|unlock|access)|register to (?:continue|read|unlock|access)|for subscribers only|members[- ]only (?:article|content|story)|you have reached your (?:free|article) limit|this (?:article|story) is (?:only )?(?:available|exclusive) (?:to|for) (?:our )?(?:members|subscribers)/i;
const domainMatch=(host,d)=>host===d||host.endsWith('.'+d);
const allowed=(u,domains)=>u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&domains.some(d=>domainMatch(u.hostname,d));
function jsonRecords($) {
 const out=[];const visit=v=>{if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object'){out.push(v); if(v['@graph'])visit(v['@graph']); if(v.mainEntity)visit(v.mainEntity);}};
 $('script[type="application/ld+json"]').each((_,e)=>{try{visit(JSON.parse($(e).text()))}catch{}});
 return out;
}
export function assess(html,url,status=200) {
 if(status!==200) return 'unavailable';
 const $=load(html); const hostname=new URL(url).hostname;
 const records=jsonRecords($), types=o=>[o['@type']].flat().filter(Boolean).map(String);
 const news=records.filter(o=>types(o).some(t=>articleTypes.test(t)));
 if(records.some(o=>types(o).some(t=>blockedTypes.test(t))))return 'not-news';
 const restricted=o=>o.isAccessibleForFree===false||o.isAccessibleForFree==='false'||o.requiresSubscription===true||o.requiresSubscription==='true';
 if(records.some(restricted)||news.some(o=>[o.hasPart].flat().filter(Boolean).some(restricted)))return 'restricted';
 if(news.some(o=>badLabel.test(String(o.articleSection||''))))return 'not-news';
 if(/(?:^|\/)(?:opinion|editorial|reviews?|shopping|deals|sponsored|advertorial|press-releases?)(?:\/|$)/i.test(new URL(url).pathname))return 'not-news';
 if(!news.length)return 'unknown';
 $('script,style,noscript,template,iframe,nav,footer,aside,header,[hidden],[aria-hidden="true"]').remove();
 const body=$('body').text().replace(/\s+/g,' ');
 if(gateText.test(body))return 'restricted';
 const wall=$('[class*="paywall"],[id*="paywall"],[class*="registration-wall"],[class*="subscription-wall"],[id*="registration-wall"]');
 if(wall.toArray().some(e=>$(e).text().trim().length>0 && !/no[-_ ]paywall|paywall[-_ ]free/i.test($(e).attr('class')||'')))return 'restricted';
 // Use visible paragraphs rather than counting hidden data or the navigation chrome.
 const containers=$('article, [itemprop="articleBody"], main, #storytext');
 const long=containers.toArray().map(c=>$(c).find('p').map((_,p)=>$(p).text().trim()).get().filter(t=>t.split(/\s+/).length>=12).join(' ')).sort((a,b)=>b.length-a.length)[0]||'';
 if(long.split(/\s+/).length<110)return 'unknown';
 const explicit=news.some(o=>o.isAccessibleForFree===true||o.isAccessibleForFree==='true');
 // For approved open-web newsrooms, substantial visible reporting is affirmative evidence;
 // mixed-access publishers must also explicitly mark the article free.
 if(!explicit&&![...OPEN].some(d=>domainMatch(hostname,d)))return 'unknown';
 return 'screened';
}
function clean(s){
 const raw=typeof s==='object'?s?.['#text']??'':s??'';
 return load(String(raw),null,false).text().replace(/\s+/g,' ').trim();
}
async function fetchText(url,domains,limit=2500000){
 let u=new URL(url);const signal=AbortSignal.timeout(8000);
 for(let i=0;i<4;i++){
  if(!allowed(u,domains))throw Error('domain');
  const r=await fetch(u,{redirect:'manual',signal,headers:{'User-Agent':'CerfReportNews/1.0 (news link accessibility checker)','Accept':'text/html,application/rss+xml,application/atom+xml,application/xml,text/xml,*/*;q=0.1'}});
  if(r.status>=300&&r.status<400){const next=r.headers.get('location');if(!next)throw Error('redirect');u=new URL(next,u);continue}
  if(!r.ok)throw Error('HTTP '+r.status);
  const reader=r.body.getReader();let bytes=0,parts=[];
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>limit){await reader.cancel();throw Error('size')}parts.push(value)}
  return {url:u.href,html:Buffer.concat(parts).toString()};
 }
 throw Error('redirect');
}
function normalize(u){u.hash='';for(const k of [...u.searchParams.keys()])if(/^(utm_|at_|fbclid$|gclid$)/i.test(k))u.searchParams.delete(k);return u.href;}
async function sourceFeed([source,url,domains],category){
 try{
  const {html}=await fetchText(url,[new URL(url).hostname,...domains]);
  if(/<!DOCTYPE|<!ENTITY/i.test(html))throw Error('untrusted XML');
  const d=parser.parse(html),items=d.rss?.channel?.item??d.feed?.entry??d.RDF?.item??[];
  const rows=[items].flat().slice(0,12).flatMap(item=>{
   try{
    const title=clean(item.title), link=[item.link].flat().find(x=>typeof x==='string'||x?.['@_rel']==='alternate'||(!x?.['@_rel']&&x?.['@_href']));
    const u=new URL(typeof link==='string'?link:link?.['@_href']??link?.['#text']);
    const date=Date.parse(item.pubDate??item.published??item.updated??item.date);
    const labels=[item.category].flat().filter(Boolean).map(x=>typeof x==='object'?x['@_term']??x['#text']:x).join(' ');
    if(!title||!allowed(u,domains)||!Number.isFinite(date)||date>Date.now()+3600000||Date.now()-date>7*86400000||badLabel.test(u.pathname+' '+labels)||/\b(sponsored|advertorial|gear deals|press release)\b/i.test(title))return [];
    return [{title,url:normalize(u),source,date,category,domains}];
   }catch{return []}
  });
  return {source,items:rows,failed:false};
 }catch{return {source,items:[],failed:true}}
}
export const handler=async event=>{
 if(event.httpMethod&&event.httpMethod!=='GET')return {statusCode:405,body:'Method not allowed'};
 const cat=event.queryStringParameters?.category??'political';
 if(!Object.hasOwn(feeds,cat))return {statusCode:400,body:'Invalid category'};
 const old=cache.get(cat);if(old&&Date.now()-old.time<900000)return old.response;
 const results=await Promise.all(feeds[cat].map(f=>sourceFeed(f,cat)));
 const seen=new Set(), perSource=new Map();
 const candidates=results.flatMap(r=>r.items).sort((a,b)=>b.date-a.date).filter(a=>{
  const k=a.title.toLowerCase().replace(/\W/g,''),n=perSource.get(a.source)||0;
  if(seen.has(k)||seen.has(a.url)||n>=6)return false;
  seen.add(k);seen.add(a.url);perSource.set(a.source,n+1);return true;
 }).slice(0,14);
 const checked=await Promise.all(candidates.map(async a=>{
  try{const p=await fetchText(a.url,a.domains);const url=normalize(new URL(p.url));const state=assess(p.html,url);return {state,article:{title:a.title,url,source:a.source,date:a.date,category:a.category}}}catch{return {state:'unavailable'}}
 }));
 const unique=new Set();
 const articles=checked.filter(x=>x.state==='screened'&&!unique.has(x.article.url)&&unique.add(x.article.url)).map(x=>x.article);
 const response={statusCode:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public,max-age=60','Netlify-CDN-Cache-Control':'public,max-age=900,durable','Netlify-Vary':'query=category','X-Content-Type-Options':'nosniff'},body:JSON.stringify({articles,checked:Date.now(),excluded:checked.length-articles.length,sources:results.map(r=>({source:r.source,state:r.failed?'unavailable':'retrieved'}))})};
 if(articles.length)cache.set(cat,{time:Date.now(),response});else response.headers['Netlify-CDN-Cache-Control']='public,max-age=120';
 return response;
};
