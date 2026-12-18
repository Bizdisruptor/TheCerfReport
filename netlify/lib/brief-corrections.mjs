// Editorial corrections follow the cited story through the shared cache.
// Never apply a correction to a syndicated match, a new headline or a
// different source. The underlying article and Brief still expire normally.
const corrections=new Map([
 ['https://www.cbsnews.com/news/uss-george-hw-bushs-aircraft-carrier-deployment-extended-iran-war/',{
  title:"USS George H.W. Bush's deployment extended amid Iran war",
  text:'U.S. officials told CBS the carrier’s deployment had been extended three times. The ship had already spent more than eight months at sea.',
  context:{kind:'report',text:'A typical deployment lasts six to seven months. CBS reported that extensions have become common in recent years.'}
 }],
 ['https://www.cnbc.com/2026/12/17/micron-mu-q1-earnings-report-2027.html',{
  title:'Micron beats on earnings as revenue more than quadruples. Stock still drops',
  text:'Micron beat earnings expectations and more than quadrupled revenue, yet shares fell. CNBC linked the revenue surge to AI demand and higher memory prices.',
  context:{kind:'estimate',text:'Micron forecast about $68 billion in revenue and $43.15 per share in earnings for its fiscal second quarter.'}
 }]
]);

export function correctedBrief(item){
 const correction=corrections.get(item.url);
 if(item.brief.bodyBased||!correction||item.title!==correction.title||item.brief.format!=='reporting-v1'||item.brief.sources.length!==1)return item;
 const point={kind:'report',citation:1,text:correction.text,context:correction.context};
 return {...item,brief:{...item.brief,points:[point]}};
}
