import {revision} from '../lib/article-revision.mjs';
import {clues} from '../lib/records.mjs';
import { francAll } from 'franc-min';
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
    ],
    [
      "ABC News",
      "https://abcnews.com/abcnews/politicsheadlines",
      [
        "abcnews.com",
        "abcnews.go.com"
      ]
    ],
    [
      "CBS News",
      "https://www.cbsnews.com/latest/rss/politics",
      [
        "cbsnews.com"
      ]
    ],
    [
      "NBC News",
      "https://feeds.nbcnews.com/nbcnews/public/politics",
      [
        "nbcnews.com"
      ]
    ],
    [
      "NewsNation",
      "https://www.newsnationnow.com/politics/feed/",
      [
        "newsnationnow.com"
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
    ],
    [
      "ABC News",
      "https://abcnews.com/abcnews/internationalheadlines",
      [
        "abcnews.com",
        "abcnews.go.com"
      ]
    ],
    [
      "CBS News",
      "https://www.cbsnews.com/latest/rss/world",
      [
        "cbsnews.com"
      ]
    ],
    [
      "NBC News",
      "https://feeds.nbcnews.com/nbcnews/public/world",
      [
        "nbcnews.com"
      ]
    ],
    [
      "NewsNation",
      "https://www.newsnationnow.com/world/feed/",
      [
        "newsnationnow.com"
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
    ],
    [
      "ABC News",
      "https://abcnews.com/abcnews/moneyheadlines",
      [
        "abcnews.com",
        "abcnews.go.com"
      ]
    ],
    [
      "CBS News",
      "https://www.cbsnews.com/latest/rss/moneywatch",
      [
        "cbsnews.com"
      ]
    ],
    [
      "NBC News",
      "https://feeds.nbcnews.com/nbcnews/public/business",
      [
        "nbcnews.com"
      ]
    ],
    [
      "CNBC",
      "https://www.cnbc.com/id/10000664/device/rss/rss.html",
      [
        "cnbc.com"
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
    ],
    [
      "ABC News",
      "https://abcnews.com/abcnews/moneyheadlines",
      [
        "abcnews.com",
        "abcnews.go.com"
      ]
    ],
    [
      "CBS News",
      "https://www.cbsnews.com/latest/rss/moneywatch",
      [
        "cbsnews.com"
      ]
    ],
    [
      "NBC News",
      "https://feeds.nbcnews.com/nbcnews/public/business",
      [
        "nbcnews.com"
      ]
    ],
    [
      "TechCrunch",
      "https://techcrunch.com/category/startups/feed/",
      [
        "techcrunch.com"
      ]
    ],
    [
      "CNBC",
      "https://www.cnbc.com/id/10001147/device/rss/rss.html",
      [
        "cnbc.com"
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
      "TechCrunch",
      "https://techcrunch.com/feed/",
      [
        "techcrunch.com"
      ]
    ],
    [
      "The Register",
      "https://api.theregister.com/api/v1/article?orderBy=published&site_id=2&remapper=rss&content=node",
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
    ],
    [
      "ABC News",
      "https://abcnews.com/abcnews/technologyheadlines",
      [
        "abcnews.com",
        "abcnews.go.com"
      ]
    ],
    [
      "CBS News",
      "https://www.cbsnews.com/latest/rss/technology",
      [
        "cbsnews.com"
      ]
    ],
    [
      "NBC News",
      "https://feeds.nbcnews.com/nbcnews/public/tech",
      [
        "nbcnews.com"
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
    ],
    [
      "CBS News",
      "https://www.cbsnews.com/latest/rss/science",
      [
        "cbsnews.com"
      ]
    ],
    [
      "NBC News",
      "https://feeds.nbcnews.com/nbcnews/public/science",
      [
        "nbcnews.com"
      ]
    ],
    [
      "Ars Technica",
      "https://feeds.arstechnica.com/arstechnica/science",
      [
        "arstechnica.com"
      ]
    ]
  ]
};
// Dedicated desks, not merely general news feeds.
const earnings = ["CNBC Earnings","https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839135",["cnbc.com"]];
feeds.finance.push(earnings,["CNBC Markets","https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20409666",["cnbc.com"]]);
feeds.business.push(earnings);
feeds.political.push(["CalMatters","https://calmatters.org/feed/",["calmatters.org"]]);
feeds.world.push(["ICIJ","https://www.icij.org/feed/",["icij.org"]]);
feeds.technology.push(["Rest of World","https://restofworld.org/feed/",["restofworld.org"]],["Semiconductor Engineering","https://semiengineering.com/feed/",["semiengineering.com"]]);
feeds.sports=[
 ["ABC Sports","https://abcnews.com/abcnews/sportsheadlines",["abcnews.com","abcnews.go.com"]],
 ["CBS Sports","https://www.cbsnews.com/latest/rss/sports",["cbsnews.com"]],
 ["ESPN","https://www.espn.com/espn/rss/news",["espn.com"]]
];
const journals = {
 plosmedicine:['PLOS Medicine','pmed'],
 digitalhealth:['PLOS Digital Health','pdig'],
 globalpublichealth:['PLOS Global Public Health','pgph']
};
const gazette=section=>['Harvard Gazette','https://news.harvard.edu/gazette/section/'+section+'/feed/',['news.harvard.edu']];
feeds.health=[
 ...Object.entries(journals).map(([slug,[name]])=>[name,'https://journals.plos.org/'+slug+'/feed/atom',['journals.plos.org']]),
 gazette('health')
];
feeds.science.push(gazette('science-technology'));
feeds.business.push(
 ['Harvard Business Review','https://feeds.feedburner.com/harvardbusiness',['hbr.org']],
 ['Knowledge at Wharton','https://knowledge.wharton.upenn.edu/feed/',['knowledge.wharton.upenn.edu']],
 gazette('business-economy')
);
// Keep publisher choices stable across desks, categories and wire service credits.
function publication(name){
 return /^(NPR|PBS|CNBC|ProPublica)\b/.exec(name)?.[1] ||
   ({'ABC Sports':'ABC News','CBS Sports':'CBS News'})[name] || name;
}
feeds.finance.push(["CNBC Top News","https://www.cnbc.com/id/100003114/device/rss/rss.html",["cnbc.com"]]);
feeds.political.push(["BBC News", "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml", ["bbc.com", "bbc.co.uk"]]);
feeds.political.push(["BBC News", "https://feeds.bbci.co.uk/news/rss.xml", ["bbc.com", "bbc.co.uk"]]);
feeds.political.push(
 ["Roll Call", "https://rollcall.com/feed/", ["rollcall.com"]]
);
feeds.world.push(
 ["BBC News", "https://feeds.bbci.co.uk/news/rss.xml", ["bbc.com", "bbc.co.uk"]],
 ["BBC News", "https://feeds.bbci.co.uk/news/world/rss.xml", ["bbc.com", "bbc.co.uk"]],
 ["The Guardian", "https://www.theguardian.com/world/rss", ["theguardian.com"]],
 ["Deutsche Welle", "https://rss.dw.com/xml/rss-en-world", ["dw.com"]],
 ["CBC News", "https://www.cbc.ca/webfeed/rss/rss-world", ["cbc.ca"]],
 ["ABC Australia", "https://www.abc.net.au/news/feed/45910/rss.xml", ["abc.net.au"]],
 ["Euronews", "https://www.euronews.com/rss", ["euronews.com"]],
 ["RTÉ News", "https://www.rte.ie/feeds/rss/?index=/news/", ["rte.ie"]]
);
feeds.business.push(
 ["BBC News", "https://feeds.bbci.co.uk/news/business/rss.xml", ["bbc.com", "bbc.co.uk"]],
 ["Supply Chain Dive", "https://www.supplychaindive.com/feeds/news/", ["supplychaindive.com"]],
 ["Retail Dive", "https://www.retaildive.com/feeds/news/", ["retaildive.com"]],
 ["Banking Dive", "https://www.bankingdive.com/feeds/news/", ["bankingdive.com"]]
);
feeds.technology.push(
 ["BBC News", "https://feeds.bbci.co.uk/news/technology/rss.xml", ["bbc.com", "bbc.co.uk"]],
 ["BleepingComputer", "https://www.bleepingcomputer.com/feed/", ["bleepingcomputer.com"]],
 ["Engadget", "https://www.engadget.com/rss.xml", ["engadget.com"]],
 ["9to5Mac", "https://9to5mac.com/feed/", ["9to5mac.com"]]
);
feeds.science.push(
 ["BBC News", "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", ["bbc.com", "bbc.co.uk"]],
 ["Quanta Magazine", "https://www.quantamagazine.org/feed/", ["quantamagazine.org"]],
 ["Smithsonian Magazine", "https://www.smithsonianmag.com/rss/science-nature/", ["smithsonianmag.com"]],
 ["Mongabay", "https://news.mongabay.com/feed/", ["news.mongabay.com"]]
);
feeds.health.push(
 ["BBC News", "https://feeds.bbci.co.uk/news/health/rss.xml", ["bbc.com", "bbc.co.uk"]],
 ["NPR Health", "https://feeds.npr.org/1128/rss.xml", ["npr.org"]],
 ["KFF Health News", "https://kffhealthnews.org/feed/", ["kffhealthnews.org"]]
);
feeds.snowboarding.push(
 ["Snowboard Canada", "https://www.snowboardcanada.com/feed/", ["snowboardcanada.com"]]
);
feeds.farming.push(
 ["AGDAILY", "https://www.agdaily.com/feed/", ["agdaily.com"]],
 ["Farm Progress", "https://www.farmprogress.com/rss.xml", ["farmprogress.com"]]
);
// Techmeme curates links. Its RSS permalink and commentary are not reporting
// evidence. Follow only the attributed story on a known publisher domain.
const techmemeOutlets=[
 ...Object.values(feeds).flat().map(([name,,domains])=>[publication(name),domains]),
 ['The Verge',['theverge.com']],['Reuters',['reuters.com']],['Bloomberg',['bloomberg.com']],
 ['WIRED',['wired.com']],['The Information',['theinformation.com']],['The SF Standard',['sfstandard.com']],
 ['Search Engine Roundtable',['seroundtable.com']],['DealStreetAsia',['dealstreetasia.com']]
];
feeds.technology.push(['Techmeme','https://www.techmeme.com/feed.xml',['techmeme.com']]);
function techmemeLink(item){
 const $=load(String(item.description||''),null,false);
 const link=$('b a[href]').first();
 const u=new URL(link.attr('href'));
 const outlet=techmemeOutlets.find(([,domains])=>allowed(u,domains));
 if(!outlet||u.pathname==='/')return;
 return {url:u,title:link.text().replace(/\s+/g,' ').trim(),name:outlet[0],domains:outlet[1]};
}
const catalog=[...new Set(['Techmeme',...techmemeOutlets.map(([name])=>name)])].sort();
const sportCategories=new Set(["sports","mountain_biking","snowboarding"]);
const parser = new XMLParser({ignoreAttributes:false,processEntities:false,parseTagValue:false,removeNSPrefix:true});
export const desks=Object.keys(feeds);
export function fresh(a,now=Date.now()){
 return Number.isFinite(a?.date)&&a.date<=now&&now-a.date<articleMaxAge(a.category);
}
export function originOf(a){
 return /^(AP|Reuters) via /.exec(a.source)?.[1]||a.publication||publisher(a);
}
const OPEN = new Set(['npr.org','pbs.org','propublica.org','aljazeera.com','france24.com','icij.org','calmatters.org','restofworld.org','kffhealthnews.org','semiengineering.com','bbc.com','bbc.co.uk']);
// Open-article routes verified against anonymous article requests and ordinary reader access.
// Only specific editorial paths with a matching canonical article are
// eligible without a publisher-provided free flag. Gates always take priority.
const editorialPaths=new Map([
 ['www.cbc.ca',/^\/news\/[\w-]+\/[^/]+-\d+\.\d+$/],
 ['www.rte.ie',/^\/news\/(?:[\w-]+\/)?20\d\d\/\d{4}\//],
 ...['supplychaindive','retaildive','bankingdive'].map(d=>['www.'+d+'.com',/^\/news\/[\w-]+\/\d+\/$/]),
 ['9to5mac.com',/^\/20\d\d\/\d\d\/\d\d\/[\w-]+\/$/],
 ['www.smithsonianmag.com',/^\/science-nature\/[\w-]+-\d+\/$/],
 ['news.mongabay.com',/^\/(?:short-article\/)?20\d\d\/\d\d\/[\w-]+\/$/],
 ['snowboardcanada.com',/^\/[\w-]+\/$/],
 ['www.quantamagazine.org',/^\/[\w-]+-20\d{6}\/$/],
 ['www.agdaily.com',/^\/(?:news|crops|livestock|technology|weather|markets)\/[\w-]+\/$/]
]);
function editorialPage($,u){
 if(!editorialPaths.get(u.hostname)?.test(u.pathname))return false;
 const canonical=$('link[rel="canonical"]').attr('href');
 return canonical===u.origin+u.pathname && $('meta[property="og:type"]').attr('content')==='article' &&
   !!$('main h1,article h1').first().text().trim() && !badLabel.test($('meta[property="article:section"]').attr('content')||'') &&
   !$('.sponsored-header').text().trim();
}
function approvedOpenRoute(u){
 const h=u.hostname,p=u.pathname;
 return (h==='news.harvard.edu'&&/^\/gazette\/story\/20\d{2}\/\d{2}\//.test(p)) ||
 (h==='knowledge.wharton.upenn.edu'&&/^\/article\/[^/]+\/?$/.test(p)) ||
 [...OPEN].some(d=>domainMatch(h,d)) ||
 (domainMatch(h,'techcrunch.com')&&/^\/20\d{2}\/\d{2}\/\d{2}\/[^/]+\/?$/i.test(p)) ||
 (domainMatch(h,'arstechnica.com')&&/^\/(?:security|tech-policy|information-technology|ai|science|space|gadgets|cars|health|tech|google|apple)\/20\d{2}\/\d{2}\/[^/]+\/?$/i.test(p)) || ((domainMatch(h,'abcnews.com')||domainMatch(h,'abcnews.go.com'))&&/^\/[^/]+\/(story|wireStory)\//i.test(p)) || (domainMatch(h,'cbsnews.com')&&p.startsWith('/news/')) || (domainMatch(h,'newsnationnow.com')&&/^\/(politics|world|us-news)\//.test(p));
}
const blockedTypes = /OpinionNewsArticle|ReviewNewsArticle|AdvertiserContentArticle|SponsoredContentArticle/i;
const articleTypes = /^(NewsArticle|ReportageNewsArticle|Article|AnalysisNewsArticle)$/i;
const badLabel = /(?:^|[/\s-])(opinion|editorial|sponsored|advertorial|press-release|shopping|deals|reviews?)(?:$|[/\s-])/i;
const softHeadline=/\b(?:celebrity|royal family|red carpet|dating|sex (?:life|with)|horoscope|gift guide|recipe|travel tips?|style trends?|best (?:shows?|movies?|products?)|what to watch|how to watch|stocks? to buy|price target)\b/i;
// Publishers can put sports wire stories in unrelated sections. Check independent
// topic tags and sports-desk bylines, not just the feed's declared section.
const sportsTopic = /^(?:deportes?|fútbol|baloncesto|béisbol|sports?|athletics|(?:professional |college |high school )?(?:american )?football|(?:nfl|nba|wnba|mlb|nhl|mls)(?: football| basketball| baseball| hockey| soccer)?|basketball|baseball|ice hockey|soccer|tennis|golf|athlete injuries|sports news)$/i;
function sportsTags(v){
 return [v].flat(Infinity).filter(Boolean).some(x=>{
  if(typeof x==='object')return sportsTags(x.name??x['#text']??x['@_term']??'');
  return String(x).split(/[,;|/]/).some(t=>sportsTopic.test(t.trim()));
 });
}
function sportsArticle($,news,url){
 if(/(?:^|\/)(?:sports?|scores|nfl|nba|wnba|mlb|nhl|mls)(?:\/|$)/i.test(new URL(url).pathname))return true;
 if(news.some(o=>sportsTags([o.articleSection,o.keywords,o.about,o.genre])||[o.author].flat().filter(Boolean).some(a=>/\bsports? (?:writer|reporter|correspondent|editor)\b/i.test(typeof a==='string'?a:String(a.name||'')))))return true;
 return $('meta[name="keywords"],meta[property="article:section"],meta[property="article:tag"],meta[name="news_keywords"],meta[name="section"]').toArray().some(e=>sportsTags($(e).attr('content')));
}
const gateText = /subscribe to (?:continue|read|unlock|access)|sign (?:in|up) to (?:continue|read|unlock|access)|register to (?:continue|read|unlock|access)|for subscribers only|members[- ]only (?:article|content|story)|you have reached your (?:free|article) limit|this (?:article|story) is (?:only )?(?:available|exclusive) (?:to|for) (?:our )?(?:members|subscribers)/i;
const domainMatch=(host,d)=>host===d||host.endsWith('.'+d);
const allowed=(u,domains)=>u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&domains.some(d=>domainMatch(u.hostname,d));
function jsonRecords($) {
 const out=[];const visit=v=>{if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object'){out.push(v); if(v['@graph'])visit(v['@graph']); if(v.mainEntity)visit(v.mainEntity);}};
 $('script[type="application/ld+json"]').each((_,e)=>{try{visit(JSON.parse($(e).text()))}catch{}});
 return out;
}
// CNBC's publisher-rendered page state contains a premium flag for the
// specific news article. Generic page/recommendation flags cannot establish access.
function cnbcAccess($,url){
 if(!domainMatch(new URL(url).hostname,'cnbc.com'))return null;
 const target=new URL(url).pathname;
 const states=[];
 $('script').each((_,e)=>{
  const script=$(e).text().trim();
  const prefix='window.__s_data=';
  if(!script.startsWith(prefix))return;
  // Parse only the first JSON assignment, never execute publisher JavaScript.
  let depth=0,inString=false,escape=false,end=-1;
  const value=script.slice(prefix.length);
  for(let i=0;i<value.length;i++){
   const c=value[i];
   if(inString){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')inString=false;}
   else if(c==='"')inString=true;
   else if(c==='{'||c==='[')depth++;
   else if(c==='}'||c===']'){if(--depth===0){end=i+1;break;}}
  }
  if(end<0)return;
  try{
   const pending=[JSON.parse(value.slice(0,end))];
   while(pending.length){
    const item=pending.pop();if(!item||typeof item!=='object')continue;
    if(item.brand==='cnbc'&&item.type==='cnbcnewsstory'&&typeof item.url==='string'){
     try{const u=new URL(item.url);if(domainMatch(u.hostname,'cnbc.com')&&u.pathname===target&&typeof item.premium==='boolean')states.push(item.premium);}catch{}
    }
    for(const v of Object.values(item))if(v&&typeof v==='object')pending.push(v);
   }
  }catch{}
 });
 return states.includes(true)?'restricted':states.includes(false)?'free':null;
}
const codes = {eng:'en', spa:'es', fra:'fr'};
function detectText(text, margin) {
 const [[code], runner] = francAll(text);
 if (!codes[code] || (runner && !(1-runner[1] >= margin))) return 'unknown';
 return codes[code];
}

// Require agreement across the visible reporting, even on English site templates.
export function destinationLanguage($, news, body) {
 const declared = new Set();
 for (const raw of [$('html').attr('lang'), $('article[lang]').first().attr('lang'),
      $('meta[property="og:locale"]').attr('content'), ...news.flatMap(n=>[n.inLanguage].flat())]) {
  const tag = String(raw?.alternateName ?? raw?.name ?? raw ?? '').trim().toLowerCase().split(/[-_]/)[0];
  if (!tag || tag==='und') continue;
  declared.add(({english:'en',spanish:'es',french:'fr',...codes})[tag] || tag);
 }
 if (declared.size>1 || body.length<250) return 'unknown';
 const parts = Math.max(1,Math.ceil(body.length/480));
 let language = [...declared][0];
 for(let i=0;i<parts;i++){
  const sample=body.slice(i*body.length/parts,(i+1)*body.length/parts);
  const detected=detectText(sample,declared.size ? .025 : .06);
  if(detected==='unknown'||(language && language!==detected))return 'unknown';
  language=detected;
 }
 return language;
}

// PLOS uses citation metadata instead of NewsArticle JSON-LD. Require an
// exact DOI, an open licence and substantial full text outside the abstract.
function openResearch($,url){
 const u=new URL(url),slug=u.pathname.split('/')[1];
 if(u.hostname!=='journals.plos.org'||!Object.hasOwn(journals,slug)||u.pathname!=='/'+slug+'/article')return false;
 const [journal,prefix]=journals[slug],doi=u.searchParams.get('id');
 const meta=name=>$('meta[name="citation_'+name+'"]').attr('content');
 return meta('journal_title')===journal && meta('article_type')==='Research Article' &&
  doi?.startsWith('10.1371/journal.'+prefix+'.') && meta('doi')===doi &&
  $('#licenseShort').text().trim()==='Open Access' && $('#artText > .section').length>=2;
}

export function assess(html,url,status=200,category='political',evidence) {
 if(status!==200) return 'unavailable';
 const $=load(html); const hostname=new URL(url).hostname;
 const records=jsonRecords($), types=o=>[o['@type']].flat().filter(Boolean).map(String);
 const news=records.filter(o=>types(o).some(t=>articleTypes.test(t)));
 const cnbc=cnbcAccess($,url);if(cnbc==='restricted')return 'restricted';
 if(records.some(o=>types(o).some(t=>blockedTypes.test(t))))return 'not-news';
 const flag=(v,expected)=>String(v).toLowerCase().replace(/^https?:\/\/schema\.org\//,'')===expected;
 const restricted=o=>flag(o.isAccessibleForFree,'false')||flag(o.requiresSubscription,'true');
 const tier=$('meta[property="article:content_tier"]').attr('content');
 if(tier && /^(premium|paid|metered|locked|subscription|registration)/i.test(tier))return 'restricted';
 if(records.some(restricted)||news.some(o=>[o.hasPart].flat().filter(Boolean).some(restricted)))return 'restricted';
 if(news.some(o=>badLabel.test(String(o.articleSection||'')))||(!sportCategories.has(category)&&sportsArticle($,news,url)))return 'not-news';
 if(/(?:^|\/)(?:opinion|editorial|reviews?|shopping|deals|sponsored|advertorial|press-releases?|video|podcasts?|insider)(?:\/|$)/i.test(new URL(url).pathname))return 'not-news';
 const plos=hostname==='journals.plos.org';
 const editorial=editorialPage($,new URL(url));
 // These two newsrooms publish Open Graph metadata instead of article JSON-LD.
 const ogReport=editorial&&['www.quantamagazine.org','www.agdaily.com'].includes(hostname)&&
   Number.isFinite(Date.parse($('meta[property="article:published_time"]').attr('content'))) &&
   $('meta[property="og:url"]').attr('content')===url;
 if(plos ? !openResearch($,url) : !news.length&&!ogReport)return 'unknown';
 if(domainMatch(hostname,'hbr.org')&&/"paywallEligible"\s*:\s*true/.test(html))return 'restricted';
 if(domainMatch(hostname,'cnbc.com')&&/(?:^|\/)(?:pro|investingclub|select|make-it)(?:\/|$)/i.test(new URL(url).pathname))return 'not-news';
 $('script,style,noscript,template,iframe,nav,footer,aside,header,[hidden],[aria-hidden="true"]').remove();
 const body=$('body').text().replace(/\s+/g,' ');
 if(gateText.test(body))return 'restricted';
 const wall=$('[class*="paywall"],[id*="paywall"],[class*="registration-wall"],[class*="subscription-wall"],[id*="registration-wall"]');
 // The Register labels unrelated sidebar teasers with a hide-paywall-label
 // CSS class even on articles explicitly marked free. Ignore only those teasers.
 const registerFree=domainMatch(hostname,'theregister.com')&&news.some(o=>o.isAccessibleForFree===true||o.isAccessibleForFree==='true');
 const registerTeaser=e=>registerFree&&$(e).closest('.toplist-results').length>0&&($(e).hasClass('paywall-position-hidePaywallLabel')||($(e).hasClass('kicker-paywall-container')&&$(e).closest('.paywall-position-hidePaywallLabel').length>0));
 if(wall.toArray().some(e=>$(e).text().trim().length>0 && !registerTeaser(e) && !/no[-_ ]paywall|paywall[-_ ]free/i.test($(e).attr('class')||'')))return 'restricted';
 // Use visible paragraphs rather than counting hidden data or the navigation chrome.
 const containers=plos?$('#artText > .section').parent():$(domainMatch(hostname,'cnbc.com')?'article, [itemprop="articleBody"], main, #storytext, .ArticleBody-articleBody':'article, [itemprop="articleBody"], main, #storytext');
 if(plos)containers.children(':not(.section)').remove();
 // Prefer a dedicated story container over a larger main column with
 // recommendations or unrelated stories. Keep the substantial-text check.
 const blocks=containers.toArray().map(c=>{
  const root=$(c).clone();
  root.find('article,figure,nav,aside,.bucketblock,.imagewrap,.caption,[class*="related" i],[class*="recommend" i],[class*="more-stories" i],[data-component*="related" i]').remove();
  const paragraphs=root.find('p').map((_,p)=>$(p).text().replace(/\s+/g,' ').trim()).get();
  const body=paragraphs.filter(t=>t.split(/\s+/).length>=12).join(' ');
  const priority=$(c).is('[itemprop="articleBody"],#storytext,.ArticleBody-articleBody')?2:$(c).is('article')?1:0;
  const main=[];
  const topic=new Set();
  const terms=text=>text.toLowerCase().match(/[\p{L}]{5,}/gu)||[];
  for(const el of root.find('p,h2,h3,hr,li').toArray()){
   const text=$(el).text().replace(/\s+/g,' ').trim();
   if(el.name==='hr'&&main.length)break;
   if(!text||$(el).closest('a').length||$(el).find('a').text().length>=text.length*.8)continue;
   if(main.length&&/^(?:related|also read|read more|in other news|other news|elsewhere|more stories|meanwhile)\b/i.test(text))break;
   if(el.name==='li'){
    // Preserve labeled earnings comparisons, never arbitrary sidebar bullets.
    if(/^(?:Earnings per share|Revenue):\s*\$[\d,.]+.*\bvs\.?\s*\$[\d,.]+.*expected\.?$/i.test(text))main.push(text.replace(/\bvs\./i,'vs').replace(/\.?$/,'.'));
    continue;
   }
   if(el.name!=='p'){
    if(main.length&&!terms(text).some(t=>topic.has(t)))break;
    continue;
   }
   if(main.length<16)for(const t of terms(text))topic.add(t);
   main.push(text);
  }
  return {body,priority,paragraphs,main};
 }).filter(b=>b.body.split(/\s+/).length>=110).sort((a,b)=>b.priority-a.priority||b.body.length-a.body.length);
 const long=blocks[0]?.body||'';
 if(long.split(/\s+/).length<110)return 'unknown';
 const explicit=cnbc==='free'||news.some(o=>flag(o.isAccessibleForFree,'true'))||
   (hostname==='www.bleepingcomputer.com'&&tier==='free'&&new URL(url).pathname.startsWith('/news/'));
 // For approved open-web newsrooms, substantial visible reporting is affirmative evidence;
 // mixed-access publishers must also explicitly mark the article free.
 if(!plos&&!explicit&&!editorial&&!approvedOpenRoute(new URL(url)))return 'unknown';
 if(evidence){
  evidence.language=destinationLanguage($,news,long);
  evidence.clues=clues($,long);
  // Short, complete sentences only. Keep excerpts out of public news responses.
  // ICU sometimes splits names at initials ("George H.W. Bush").
  // Merge before applying the word limit so neither fragment can be ranked.
  const sentences=[];
  const story=blocks[0].main.filter(t=>t.split(/\s+/).length>=6||/^(Revenue|Earnings per share):/i.test(t)).join('\n');
  for(const {segment} of new Intl.Segmenter(evidence.language||'en',{granularity:'sentence'}).segment(story.slice(0,40000))){
   if(/(?:\b[ap]\.m\.|\b[A-Z]\.|\b(?:Dr|Mr|Mrs|Ms|Prof|Sen|Rep|Gen|Adm|Lt|Col|Capt)\.)\s*$/.test(sentences.at(-1)||'')){
    sentences[sentences.length-1]+=segment;
   }else sentences.push(segment);
  }
  // An article with only long sentences can still supply an explicitly
  // shortened passage. Never use this excerpt as a complete claim.
  const lead=sentences.map(s=>s.trim()).find(t=>t.split(/\s+/).length>25&&!/subscribe|newsletter|sign up|click here|read more|advertisement/i.test(t));
  const preview=lead||blocks[0].paragraphs.find(t=>t.split(/\s+/).length>=12&&!summaryBoilerplate.test(t));
  if(preview){
   const short=preview.split(/\s+/).slice(0,25).join(' ').slice(0,290);
   evidence.bodyPreview=short+(short.length<preview.length?'…':'');
  }
  evidence.story=sentences.map(s=>s.trim()).filter(s=>s.length<=380&&s.split(/\s+/).length<=55).slice(0,48);
  evidence.context=sentences
   .map(x=>x.trim()).filter(t=>/^[\p{Lu}0-9¿¡].*[.!?]$/u.test(t)&&!/[\[\]{}]/.test(t)&&t.length>=30&&t.split(/\s+/).length<=25&&!/subscribe|newsletter|sign up|click here|read more|advertisement/i.test(t)).slice(0,80);
 }
 return 'screened';
}
export function creditedSource(html,source){
 const records=jsonRecords(load(html));
 const authors=records.filter(o=>[o['@type']].flat().some(t=>articleTypes.test(String(t)))).flatMap(o=>[o.author].flat().filter(Boolean).map(a=>typeof a==='string'?a:String(a.name||'')));
 if(authors.some(a=>/\bAssociated Press\b/i.test(a)))return 'AP via '+source;
 if(authors.some(a=>/\bReuters\b/i.test(a)))return 'Reuters via '+source;
 return source;
}
function clean(s){
 const raw=typeof s==='object'?s?.['#text']??'':s??'';
 return load(String(raw),null,false).text().replace(/\s+/g,' ').trim();
}
const financeSignal=/\b(?:stocks?|shares?|markets?|wall street|dow|s&p|nasdaq|bond|yield|fed(?:eral reserve)?|interest rates?|inflation|consumer prices?|gdp|economy|economic|recession|unemployment|jobs report|payrolls|earnings|revenue|profit|sales|trade|tariffs?|currency|dollar|bitcoin|crypto|401\(k\)|student loans?)\b/i;
const healthSignal=/\b(?:fda|cancer|vaccine|disease|hospital|patient|medical|medicine|drug|clinical trial|health|brain tumou?r|weight-loss|contraceptive)\b/i;
const policySignal=/\b(?:congress|senate|house|administration|government|law|bill|regulation|policy|funding|budget|court|campaign|election|president|governor)\b/i;
export function categoryMismatch(title,category){
 if(category==='finance'&&!financeSignal.test(title))return true;
 if(category==='political'&&healthSignal.test(title)&&!policySignal.test(title))return true;
 return false;
}
// A brief link preview, not a reproduction of the story. Never use articleBody,
// paywalled text, or full RSS content. Public sharing metadata is preferred.
const summaryBoilerplate=/\b(?:appeared first on|subscribe (?:now|today|to read)|sign up for (?:our |the )?newsletter|read more at|all rights reserved|click here to read|advertiser content|sponsored content)\b/i;
const wordCount=s=>s.trim().split(/\s+/).filter(Boolean).length;
const summaryKey=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function briefExcerpt(value,title,maxWords=25){
 if(typeof value!=='string'||!value.trim())return '';
 // Strip markup and whitespace; reject feed boilerplate and repeated headlines.
 const $=load(value.slice(0,2400),null,false);$('script,style,noscript,template,iframe').remove();
 const plain=$.root().text().replace(/\s+/g,' ').trim();
 if(!plain||summaryBoilerplate.test(plain)||gateText.test(plain))return '';
 const key=summaryKey(plain),headline=summaryKey(title);
 if(!key||key===headline||(headline&&key.startsWith(headline)&&wordCount(key.slice(headline.length))<8)||wordCount(plain)<7)return '';
 const words=plain.split(/\s+/);
 if(words.length<=maxWords)return plain;
 const prefix=words.slice(0,maxWords).join(' ');
 // Always signal truncation; abbreviations can look like sentence endings.
 return prefix.replace(/[,;:]+$/,'')+'…';
}
export function articleSummary(html,url,title,feedDescription=''){
 const u=new URL(url),$=load(html);
 // This editorial summary is an original paraphrase of the three reporting
 // highlights David supplied for this exact story. It is not publisher text.
 if(domainMatch(u.hostname,'propublica.org')&&u.pathname.replace(/\/$/,'')==='/article/alaska-schools-internet-gci'){
  return {kind:'editorial',items:[
   'Some Alaska districts face unusually high internet bills, financed mainly through a nationwide telephone surcharge.',
   'Subsidy rules favor GCI over less expensive satellite service, even when that service is faster.',
   'GCI’s longstanding political relationships have helped shape the subsidy system.'
  ]};
 }
 // ProPublica exposes reporter-written highlights in a dedicated article block.
 // Use short topical labels with a brief public description, not the whole block.
 let topics=[];
 if(domainMatch(u.hostname,'propublica.org')){
  const block=$('.wp-block-propublica-reporting-highlights').first();
  if(block.find('h3').text().trim()==='Reporting Highlights'){
   topics=block.find('li > strong:first-child').map((_,e)=>$(e).text().trim().replace(/:$/,'')).get().filter(t=>t&&wordCount(t)<=4).slice(0,3);
   while(topics.reduce((n,t)=>n+wordCount(t),0)>8)topics.pop();
  }
 }
 const records=jsonRecords($).filter(o=>[o['@type']].flat().some(t=>articleTypes.test(String(t))));
 const descriptions=[
  ...records.map(o=>o.description),
  $('meta[property="og:description"]').first().attr('content'),
  $('meta[name="description"]').first().attr('content'),
  feedDescription
 ];
 const budget=25-topics.reduce((n,t)=>n+wordCount(t),0);
 for(const d of descriptions){
  const excerpt=briefExcerpt(d,title,budget);
  if(excerpt)return {kind:'publisher',text:excerpt,...(topics.length?{topics}:{})};
 }
 // If a dedicated highlights block has no description, use only a brief
 // highlight excerpt and no labels so the total quotation stays within budget.
 if(topics.length){
  const excerpt=briefExcerpt($('.wp-block-propublica-reporting-highlights li').first().text(),title,25);
  if(excerpt)return {kind:'highlight-excerpt',text:excerpt};
 }
 return undefined;
}
export async function fetchText(url,domains,limit=2500000){
 let u=new URL(url);const signal=AbortSignal.timeout(4000);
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
async function sourceFeed([source,url,domains],category,requests){
 try{
  if(!requests.has(url))requests.set(url,fetchText(url,[new URL(url).hostname,...domains]));
  const {html}=await requests.get(url);
  if(/<!DOCTYPE|<!ENTITY/i.test(html))throw Error('untrusted XML');
  const d=parser.parse(html),items=d.rss?.channel?.item??d.feed?.entry??d.RDF?.item??[];
  if(!d.rss?.channel&&!d.feed&&!d.RDF)throw Error('Invalid feed');
  const rows=[items].flat().slice(0,40).flatMap(item=>{
   try{
    const link=[item.link].flat().find(x=>typeof x==='string'||x?.['@_rel']==='alternate'||(!x?.['@_rel']&&x?.['@_href']));
    const href=typeof link==='string'?link:link?.['@_href']??link?.['#text'];
    const u=new URL(href,source==='Harvard Business Review'?'https://hbr.org':undefined);
    const via=source==='Techmeme';
    const original=via&&allowed(u,domains)?techmemeLink(item):null;
    if(via&&!original)return [];
    const title=original?original.title:clean(item.title);
    const target=original?original.url:u,hosts=original?original.domains:domains;
    const date=Date.parse(item.pubDate??item.published??item.updated??item.date);
    const labels=[item.category].flat().filter(Boolean).map(x=>typeof x==='object'?x['@_term']??x['#text']:x).join(' ');
    if(/(?:^|\/)(?:pro|premium|sponsored-content|partner-content|press-releases?|opinion|deals|reviews?)(?:\/|$)/i.test(target.pathname))return [];
    if(!title||!allowed(target,hosts)||!Number.isFinite(date)||date>Date.now()||Date.now()-date>articleMaxAge(category)||badLabel.test(target.pathname+' '+labels)||(!sportCategories.has(category)&&sportsTags(item.category))||/\b(sponsored|advertorial|gear deals|press release)\b/i.test(title)||softHeadline.test(title)||categoryMismatch(title,category))return [];
    return [{title,url:normalize(target),source:original?.name||source,date,category,domains:hosts,...(via?{via:source}:{}),feedDescription:via?'':clean(item.description??item.summary??'').slice(0,2400)}];
   }catch{return []}
  });
  return {source,items:rows,failed:false};
 }catch{return {source,items:[],failed:true}}
}
export function articleMaxAge(category){return ['science','health'].includes(category)?72*3600000:48*3600000;}
// Give each publisher a fair chance to be screened, irrespective of feed volume.
function publisher(a){if(a.source?.startsWith('PLOS '))return a.source;const host=new URL(a.url).hostname.replace(/^www\./,'');return host==='abcnews.go.com'?'abcnews.com':host.split('.').slice(-2).join('.');}
const sourceTier=/^(?:AP via|Reuters via|BBC News|CBC News|NPR|PBS|ProPublica|ABC News|CBS News|NBC News|CNBC|The Guardian|ICIJ|KFF Health News)/i;
// Editorial signals are conservative headline rules, not predictions or political scores.
export function importance(a){
 const title=String(a.title||'');
 let p=0;
 const percent=Math.max(0,...[...title.matchAll(/(?:^|\s)(\d{2,4}(?:\.\d+)?)%/g)].map(m=>Number(m[1])));
 if(/\b(?:earnings|quarterly results|quarterly revenue|net income|profit|revenue|sales)\b/i.test(title)&&/\b(?:reports?|beats?|misses?|surges?|jumps?|falls?|drops?|plunges?|soars?|record|doubl(?:es|ed)|tripl(?:es|ed)|growth|forecast|guidance)\b|\d+%/i.test(title))p=3;
 if(percent>=20||/\b(?:doubl(?:es|ed)|tripl(?:es|ed)|record (?:profit|revenue|loss)|billions? (?:in|of) (?:losses|revenue|profit))\b/i.test(title))p=Math.max(p,4);
 if(p&&/\b(?:preview|expected|expectations|ahead of|could|may|analysts? expect|forecast)\b/i.test(title))p=Math.min(p,2);
 if(/\b(?:war|invasion|military strike|airstrike|nuclear threat|ceasefire|peace agreement|troops? (?:sent|deploy|deployed)|state of emergency|mass shooting|earthquake|hurricane|wildfire|death toll|hostages? released)\b/i.test(title))p=Math.max(p,4);
 if(/\b(?:supreme court (?:rules|blocks|allows|hears|reviews)|arrest warrant|indict(?:s|ed|ment)|charged with|ousted|impeach(?:ed|ment)|veto|government shutdown|sanctions|trade war)\b/i.test(title))p=Math.max(p,4);
 if(/\b(?:president|prime minister|chancellor|governor|cabinet minister|zelenskyy?|putin|trump)\b.{0,55}\b(?:resigns?|steps? down)|\b(?:resigns?|steps? down)\b.{0,55}\b(?:president|prime minister|chancellor|governor|cabinet minister)\b/i.test(title))p=Math.max(p,4);
 if(/\b(?:nvidia|micron|oracle|apple|microsoft|amazon|alphabet|meta)\b.{0,55}\b(?:shares?|stock|value|market cap)\b.{0,45}\b(?:falls?|drops?|plunges?|slides?|loses?|surges?|jumps?)\b/i.test(title))p=Math.max(p,4);
 if(/\b(?:bear market|market correction|wall street (?:falls|slides|plunges|rallies)|dow (?:falls|drops|plunges|surges)|s&p 500|nasdaq|recession|jobs report|unemployment rate|interest rate cut|rate hike|rate decision|inflation report|declares bankruptcy|files for bankruptcy|merger|antitrust ruling|major data breach)\b/i.test(title))p=Math.max(p,3);
 if(/\b(?:investigation finds|investigation reveals|audit finds|whistleblower|lawsuit|sues?|tariffs?|recalls?|clinical trial|fda approves?|semiconductor|chipmaker|memory chips?|earnings|guidance|acquisition|rate cut|inflation|cyberattack|data breach|layoffs?)\b/i.test(title))p=Math.max(p,2);
 if(softHeadline.test(title))p=Math.min(p,1);
 return p;
}
function editorialScore(a,now=Date.now()){
 const age=Math.max(0,now-a.date)/3600000;
 const freshness=age<=2?12:age<=6?9:age<=12?6:age<=24?3:0;
 const trust=sourceTier.test(String(a.source||a.publication||''))?6:2;
 return importance(a)*20+freshness+trust+Math.min(3,a.corroboration||1)*5-(softHeadline.test(String(a.title||''))?25:0);
}
function compare(a,b){return editorialScore(b)-editorialScore(a)||b.date-a.date;}
export function balancedCandidates(results,max=24){
 // Bound destination requests while giving every publisher a chance. Within a
 // publisher, screen consequential and recent headlines before softer items.
 const buckets=new Map();
 const direct=new Set(results.flatMap(r=>r.items.filter(a=>!a.via).map(a=>a.url)));
 const rows=results.flatMap(r=>r.items.filter(a=>!a.via||!direct.has(a.url)).map((item,index)=>({item,index})));
 for(const {item:a} of rows.sort((a,b)=>a.index-b.index)){
  const pub=publisher(a);
  if(!buckets.has(pub))buckets.set(pub,[]);
  buckets.get(pub).push(a);
 }
 for(const bucket of buckets.values())bucket.sort(compare);
 const out=[];
 for(let i=0;i<6;i++)for(const bucket of buckets.values()){
  if(bucket[i] && out.length<max)out.push(bucket[i]);
 }
 return out;
}
const stopWords=new Set('a an and are as at be by for from has have how in into is it its of on or that the this to was were what when where which who why will with after amid latest live new report reports says update'.split(' '));
const tokenAlias=new Map([['pow','prisoner'],['prisoners','prisoner'],['exchange','swap'],['exchanges','swap'],['swaps','swap'],['shoot','shooting'],['shoots','shooting'],['sued','sue'],['sues','sue'],['charges','charged']]);
function headlineTokens(title){return new Set((String(title).toLowerCase().match(/[a-z0-9]+/g)||[]).map(w=>tokenAlias.get(w)||w).filter(w=>(w.length>2||/^\d+$/.test(w))&&!stopWords.has(w)));}
const genericProperPairs=new Set(['supreme court','white house','united states','new york','federal reserve','wall street']);
function properPairs(title){const words=String(title).match(/\b(?:[A-Z]{2,}|[A-Z][a-z]{2,})\b/g)||[],pairs=new Set();for(let i=0;i<words.length-1;i++){const pair=(words[i]+' '+words[i+1]).toLowerCase();if(!genericProperPairs.has(pair))pairs.add(pair)}return pairs;}
const genericProperWords=new Set('supreme court white house united states new york federal reserve wall street president'.split(' '));
function properWords(title){return new Set((String(title).match(/\b(?:[A-Z]{2,}|[A-Z][a-z]{2,})\b/g)||[]).map(w=>w.toLowerCase()).filter(w=>!genericProperWords.has(w)));}
function normalizedHeadline(title){return String(title).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
export function sameStory(a,b){
 if(a.url&&b.url&&a.url===b.url)return true;
 if(normalizedHeadline(a.title)===normalizedHeadline(b.title))return true;
 if(Number.isFinite(a.date)&&Number.isFinite(b.date)&&Math.abs(a.date-b.date)>72*3600000)return false;
 const x=headlineTokens(a.title),y=headlineTokens(b.title);if(x.size<3||y.size<3)return false;
 const xn=[...x].filter(v=>/^\d+$/.test(v)),yn=[...y].filter(v=>/^\d+$/.test(v));
 if(xn.length&&yn.length&&!xn.some(v=>yn.includes(v)))return false;
 const shared=[...x].filter(v=>y.has(v)).length,overlap=shared/Math.min(x.size,y.size),jaccard=shared/(x.size+y.size-shared);
 const xp=properPairs(a.title),yp=properPairs(b.title),sharedName=[...xp].some(v=>yp.has(v));
 const xw=properWords(a.title),yw=properWords(b.title),sharedNames=[...xw].filter(v=>yw.has(v)).length;
 const sharedNumber=xn.some(v=>yn.includes(v));
 return ((sharedName||sharedNames>=2)&&shared>=3)||(sharedNumber&&shared>=3&&overlap>=.5&&jaccard>=.3)||(shared>=3&&overlap>=.7&&jaccard>=.48)||(shared>=5&&overlap>=.55&&jaccard>=.35)||(shared>=4&&overlap>=.6&&jaccard>=.4);
}
export function deduplicateStories(articles){
 const clusters=[];
 for(const article of [...articles].sort((a,b)=>editorialScore(b)-editorialScore(a)||b.date-a.date)){
  const cluster=clusters.find(c=>sameStory(article,c[0]));
  if(cluster)cluster.push(article);else clusters.push([article]);
 }
 return clusters.map(cluster=>{
  const best=[...cluster].sort((a,b)=>editorialScore(b)-editorialScore(a)||b.date-a.date)[0];
  const outlets=[...new Set(cluster.map(originOf))];
  const item={...best,priority:importance(best),corroboration:outlets.length};
  if(outlets.length>1)item.relatedSources=outlets.filter(source=>source!==originOf(best)).slice(0,4);
  return {...item,score:editorialScore(item)};
 });
}
export function balancedPublish(articles){
 const signaled=deduplicateStories(articles).sort((a,b)=>b.score-a.score||b.date-a.date);
 const counts=new Map(),out=[];
 for(const a of signaled){
  const pub=a.publication||publisher(a),count=counts.get(pub)||0;
  if(count>=3)continue;
  counts.set(pub,count+1);out.push(a);
 }
 return out.slice(0,15);
}
export async function collectFeeds(cat,requests=new Map()){
 const sources=feeds[cat].flatMap(f=>f[1]==='https://www.france24.com/en/rss'
   ? ['en','es','fr'].map(lang=>[f[0],'https://www.france24.com/'+lang+'/rss',f[2]]) : [f]);
 return Promise.all(sources.map(f=>sourceFeed(f,cat,requests)));
}
// Recheck a current Brief's lead only against the desk's trusted publisher list.
export function briefCandidate(source,category){
 if(!source||source.primary||source.category!==category||!fresh(source))return;
 const feed=feeds[category]?.find(([name])=>publication(name)===source.name);
 if(source.via==='Techmeme'){
  if(category!=='technology'||!URL.canParse(source.url))return;
  const outlet=techmemeOutlets.find(([name,domains])=>name===source.name&&allowed(new URL(source.url),domains));
  if(outlet)return {url:source.url,title:source.title,source:source.name,date:source.date,category,domains:outlet[1],via:source.via};
  return;
 }
 if(!feed||feed[0]==='Techmeme')return;
 try{
  if(allowed(new URL(source.url),feed[2]))return {url:source.url,title:source.title,source:feed[0],date:source.date,category,domains:feed[2]};
 }catch{}
}
export async function screen(a){

  try{
   const p=await fetchText(a.url,a.domains),url=normalize(new URL(p.url)),evidence={};
   if(assess(p.html,url,200,a.category,evidence)!=='screened'||!['en','es','fr'].includes(evidence.language))return null;
   // Every new desk entry needs usable story text for the reader Brief.
   if(!evidence.bodyPreview&&!evidence.context.length)return null;
   const language=evidence.language;let summary;
   let {title,date}=a;
   if(a.via==='Techmeme'){
    const $=load(p.html);
    const original=clean($('meta[property="og:title"]').attr('content')||$('article h1, main h1, h1').first().text());
    const published=Date.parse($('meta[property="article:published_time"]').attr('content')||jsonRecords($).find(r=>r.datePublished)?.datePublished);
    if(!original||badLabel.test(original)||softHeadline.test(original)||categoryMismatch(original,a.category))return null;
    if(Number.isFinite(published))date=published;
    if(!fresh({date,category:a.category}))return null;
    title=original;
   }
   try{
    const preview=articleSummary(p.html,url,title,a.feedDescription);
    if(preview?.kind==='editorial' ? language==='en' :
       preview?.text && detectText(preview.text,.035)===language)summary=preview;
   }catch{}
   return {story:evidence.story,clues:evidence.clues,context:evidence.context,bodyPreview:evidence.bodyPreview,screenedAt:Date.now(),inputUrl:a.url,title,url,...(a.via?{via:a.via}:{}),publication:publication(a.source),source:creditedSource(p.html,a.source),date,category:a.category,language,...(summary?{summary}:{})};
  }catch{return null}
 };

export const serveNews=async (event,read=readDesk)=>{

 if(event.httpMethod&&event.httpMethod!=='GET')return {statusCode:405,body:'Method not allowed'};
 if(event.queryStringParameters?.category==='sources')return {statusCode:200,headers:{'Content-Type':'application/json'},body:JSON.stringify(catalog)};
 const cat=event.queryStringParameters?.category??'political';
 if(!Object.hasOwn(feeds,cat))return {statusCode:400,body:'Invalid category'};
 const language=event.queryStringParameters?.language??'en';
 if(!['en','es','fr'].includes(language))return {statusCode:400,body:'Invalid language'};

 const hidden=new Set((event.queryStringParameters?.exclude||'').split(',').filter(x=>catalog.includes(x)));
 try{
  const batch=await read(cat);
  if(batch&&batch.time<=Date.now()&&Date.now()-batch.time<3600000){
   return publish({...batch,language},hidden);
  }
 }catch{}
 return {statusCode:503,headers:{'Cache-Control':'no-store','Retry-After':'60'},body:'News refresh unavailable'};
};
async function readDesk(cat){
 const {getStore}=await import('@netlify/blobs');
 return getStore('cerf-news').get('desk-v2-'+cat,{type:'json'});
}
export default async function news(request){
 const r=await serveNews({httpMethod:request.method,queryStringParameters:Object.fromEntries(new URL(request.url).searchParams)});
 return new Response(r.body,{status:r.statusCode,headers:r.headers});
}
function publish({time,language,checked,results},hidden){
 checked=checked.filter(a=>a&&fresh(a)&&a.language===language);

 const articles=balancedPublish(checked.filter(a=>!hidden.has(a.publication)&&!hidden.has(a.via)).sort(compare).map(row=>{
  const {inputUrl,screenedAt,story,context,bodyPreview,clues,...a}=row;
  return {...a,revision:revision(row)};
 }));
 const ttl=Math.max(0,Math.min(120,Math.floor((time+3600000-Date.now())/1000),...articles.map(a=>Math.floor((a.date+articleMaxAge(a.category)-Date.now())/1000))));
 const response={statusCode:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public,max-age='+Math.min(60,ttl),'Netlify-CDN-Cache-Control':'public,max-age='+ttl+',durable','Netlify-Vary':'query=category|language|exclude','X-Content-Type-Options':'nosniff'},body:JSON.stringify({language,articles,checked:time,excluded:checked.length-articles.length,sources:results.filter(r=>!hidden.has(publication(r.source)))})};
 if(hidden.size)response.headers['Cache-Control']=response.headers['Netlify-CDN-Cache-Control']='private,no-store';
 else if(!articles.length)response.headers['Netlify-CDN-Cache-Control']='public,max-age=120';
 return response;
};

