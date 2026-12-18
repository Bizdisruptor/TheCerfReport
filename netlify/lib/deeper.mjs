import {load} from 'cheerio';
import {createHash} from 'node:crypto';

// A reviewed source index supplements links embedded by publishers. Entries
// require a story-level entity match and are rechecked before use.
export const county='https://www.hennepinattorney.org/news/news/2026/December/ochoa-charges';
export const hearing='https://www.techpolicy.press/transcript-of-commerce-secretary-howard-lutnicks-testimony-to-the-senate-banking-committee/';
export const indictment='https://www.justice.gov/sites/default/files/2026-12/shao_indictment.pdf';
export const letter='https://www.blumenthal.senate.gov/newsroom/press/release/blumenthal-demands-answers-from-nvidia-ceo-jensen-huang-about-potential-pay-to-play-scheme-involving-white-house-ballroom-donation';
const courtDigest='b37f1cbdc3ec58c767f6163ccfa9693b0eaceb7101d607b6392216b90dca8d5f';
export function indexedLinks(c){
 const names=new Set((c.clues?.entities||[]).map(x=>x.toLowerCase()));
 if(/\bPretti\b/i.test(c.title)&&(/\bOchoa\b/i.test(c.title)||names.has('ochoa')||/charged|murder|warrant/i.test(c.title)))return [county];
 if(!names.has('nvidia')||!names.has('megaspeed')||!c.clues.exports)return [];
 return [hearing,indictment,letter];
}
const clean=t=>t.replace(/\s+/g,' ').trim();
export function extractRecord(url,data,topic){
 if(url===indictment){
  // This is an image-only filing. Reviewed against pages 2–4. A changed
  // document requires fresh verification, not reuse of the old description.
  if(!Buffer.isBuffer(data)||createHash('sha256').update(data).digest('hex')!==courtDigest)return;
  return {url,date:Date.parse('2026-12-08'),title:'United States v. Liaw et al. · S2 26 Cr. 100 (ER), pp. 2–4',name:'Southern District of New York',label:'Who was actually charged',text:'The superseding indictment names Liaw, Chang and Shao. Alice Huang is not charged in this filing. The roughly $2.5 billion figure describes an alleged diversion of servers containing Nvidia chips, not licensed H200 sales. These are allegations, not findings of guilt.'};
 }
 const $=load(data);
 const date=Date.parse($('meta[property="article:published_time"]').attr('content')||($('time').first().attr('datetime')||'').replace(/^(\d\d)\.(\d\d)\.(\d{4})$/,'$3-$1-$2'));
 const title=clean($('h1').first().text()||$('title').text()).slice(0,160);
 const ps=$('p').toArray().map(e=>({speaker:clean($(e).prev().text()).slice(0,95),text:clean($(e).text())}));
 if(url===county){
  const body=clean($('p').text());
  if(!['12/15/2026','27-CR-26-32816','charged Border Patrol agent Jesus Ochoa','fatal shooting of Alex Pretti','A nationwide warrant for his arrest has been issued.'].every(t=>body.includes(t))||/reward|bounty|\$/.test(body.toLowerCase()))return;
  return {name:'Hennepin County Attorney',title:'State v. Ochoa · 27-CR-26-32816',url,date:Date.parse('2026-12-15'),label:'Warrant issued',text:'On December 15, Hennepin County announced a nationwide warrant for Jesus Ochoa in Alex Pretti’s death. The warrant authorizes arrest. It does not establish custody or guilt.'};
 }
 if(url===hearing){
  const answers=ps.filter(p=>/Commerce Secretary Howard Lutnick:/.test(p.speaker)).map(p=>p.text);
  const count=answers.join(' ').match(/about ([\d,]+) chips were sold under the H200 license/i);
  if(!count||!answers.some(t=>/Most of them were blocked at the border/i.test(t))||!answers.some(t=>/not sure they've ever made it into China/i.test(t)))return;
  return {name:'Senate Banking hearing',title:'Howard Lutnick testimony · transcript via Tech Policy Press',url,date,label:'The oversight gap',text:'Lutnick testified that about '+count[1]+' H200 chips were sold under license. Asked about on-site checks, he said he thought China blocked most at the border. A sale establishes neither delivery nor the final user.'};
 }
 if(url===letter){
  const match=ps.map(p=>p.text).join(' ').match(/by ([A-Z][a-z]+ \d+, \d{4}), NVIDIA had contributed (\$[\d.]+ million) total/i);
  if(!match||!ps.some(p=>/White House Ballroom/i.test(p.text))||!ps.some(p=>/purely charitable/i.test(p.text)))return;
  return {name:'Sen. Blumenthal',title:'Oversight letter to Jensen Huang · donation records',date,url,label:'The financial relationship',text:'Sen. Blumenthal reported that Nvidia had contributed '+match[2]+' toward the White House ballroom by '+match[1]+'. Nvidia described its contribution as charitable. The letter raises questions about access but does not establish an exchange for export licenses.'};
 }
 // Only attributable testimony, court dispositions or documented transfers.
 const anchors=[...new Set(topic.match(/\b[A-Z][a-zA-Z]{4,}\b/g)||[])].filter(w=>!['States','United','Federal','Company','Court','Senate','House','Justice','President'].includes(w));
 const related=t=>anchors.filter(w=>t.includes(w)).length>=2;
 if(!title||!Number.isFinite(date))return;
 for(const {speaker,text} of ps){
  if(text.length<42||text.split(' ').length>25||!related(title+' '+text)||!/[.!?]$/.test(text))continue;
  if(/transcript/i.test(title)&&/hearing|senate|house committee/i.test(title)&&/^[A-Z][\w .,'’-]{4,80}:$/.test(speaker))
   return {name:new URL(url).hostname,url,date,title,label:'Congressional testimony',text:speaker+' “'+text+'”'};
  if(new URL(url).hostname.endsWith('.uscourts.gov')&&/court (?:ordered|granted|denied|dismissed)|judgment was entered/i.test(text))
   return {name:new URL(url).hostname,url,date,title,label:'Court action',text};
  if(/\$[\d,.]+/.test(text)&&/\b(?:paid|donated|contributed|received|invested)\b/i.test(text)&&!/alleged|may have|claimed|reportedly/i.test(text))
   return {name:new URL(url).hostname,url,date,title,label:'Disclosed financial relationship',text};
 }
}

export async function previousPeriod(f,i,cik,company,latest,get){
 const j=f.form.findIndex((form,k)=>k>i&&form===f.form[i]&&Date.parse(f.reportDate[k])<Date.parse(f.reportDate[i]));
 if(j<0||!/^\d{10}-\d\d-\d{6}$/.test(f.accessionNumber[j])||!/^[-\w.]+\.html?$/.test(f.primaryDocument[j]))return;
 const url='https://www.sec.gov/Archives/edgar/data/'+cik+'/'+f.accessionNumber[j].replaceAll('-','')+'/'+f.primaryDocument[j];
 const $=load(await get(url));$('script,style,ix\\:hidden').remove();
 const old=clean($('body').text());
 const earlier=old.match(/(\w+) licensing program\. Those shipments account for less than ([\d.]+%) of Data Center revenue in our most recent quarter/i);
 const stop=latest.match(/In ([A-Z][a-z]+ \d{4}), we announced that we are no longer shipping (\w+) into the (\w+) market/);
 if(!earlier||!stop||stop[2]!==earlier[1]||!latest.includes('unable to pass along any of the tariff'))return;
 return {name:company+' · prior quarter',url,date:Date.parse(f.filingDate[j]),title:f.form[j]+' · quarter ended '+f.reportDate[j],label:'What changed since the prior filing',text:'For the quarter ended '+f.reportDate[j]+', licensed '+earlier[1]+' shipments accounted for less than '+earlier[2]+' of '+company+'’s data-center revenue. The later filing uses a different measure, so those disclosures cannot establish a growth rate.'};
}
