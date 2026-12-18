// Keep related facts together. These are closed transformations of clauses
// in the screened body. Missing operands never come from a headline or model.
const join=(...parts)=>parts.filter(Boolean).join(' ');
const complete=s=>/^[A-Z].{20,379}\.$/.test(s)&&!/[{}\[\]…]|\.\.\.|subscribe|read more/i.test(s);
const result=(changed,why,uncertain)=>({changed,why:[why],...(uncertain?{uncertain}:{})});

function override(lines){
 const house=lines.find(s=>/^The House voted [\d,]+ to (?:\d+|\w+) to override /.test(s));
 const enact=lines.find(s=>/overturned .*veto and immediately enacted the bill into law/i.test(s));
 const mandate=lines.find(s=>/Congress overrode .*veto of a bill forcing the release of /i.test(s));
 if(!house||!enact||!mandate)return;
 const release=mandate.match(/a bill forcing the release of ([^.!?]+)\.$/)?.[1];
 if(!release)return;
 const senate=lines.find(s=>/^In the Senate, only one lawmaker, .* voted against it, with the other \d+ senators voting in favour of overturning the veto\./.test(s))?.match(/other (\d+) senators/);
 const counts=house.match(/^The House voted (\d+) to (\w+) to override/);
 const tally=counts&&senate?'The House voted '+counts[1]+' to '+counts[2]+' and the Senate voted '+senate[1]+' to one.':house;
 const right=lines.find(s=>/^Under the new law, .+ can sue .+ (?:withheld|redacted)\./i.test(s));
 const suit=lines.find(s=>/^Within hours of it becoming law, .*filed lawsuits .*disclose/i.test(s));
 const challenge=lines.find(s=>/while his attorney general, .* signalled that legal challenges could be mounted to block its implementation\./.test(s));
 const uncertainty=challenge?.replace(/^.*while his attorney general, /,'Attorney General ').replace(', signalled',' signalled').replace('block its implementation','block the law’s implementation');
 const threshold=lines.find(s=>/^Overriding a presidential veto requires a two-thirds majority in both chambers,/.test(s))?.split(',')[0];
 if(!right&&!suit&&!threshold)return;
 return result(join('Congress overrode the veto, making the bill law immediately.',tally,threshold&&threshold+'.'),
  join('The law requires the release of '+release+'.',right||suit),uncertainty);
}

function funding(lines){
 const vote=lines.find(s=>/bill passed the Senate by a vote of .*after clearing the House/i.test(s));
 const payment=lines.find(s=>/states will be required to pay for a portion of food aid/i.test(s));
 const delay=lines.find(s=>/with the new farm bill, .* secured a [\w-]+ delay\./i.test(s))?.match(/secured a ([\w-]+) delay/);
 if(!vote||!payment||!lines.some(s=>/change in SNAP.s funding model/.test(s)))return;
 const prior=lines.find(s=>/benefits have been covered in full by the federal government/.test(s));
 const test=lines.find(s=>/most states were required to start paying for food benefits .*if their error rate was [\d.]+% or higher/.test(s))?.match(/error rate was ([\d.]+%)/);
 const definition=lines.find(s=>/payment error rate, which measures when states overpay or underpay recipients/.test(s));
 const risk=lines.find(s=>/^Some state SNAP agencies warned .*may have to narrow eligibility/.test(s));
 const pending=lines.some(s=>/farm bill is now heading to the president.s desk/.test(s));
 if(!delay){
  if(!pending||!prior)return;
  return result(join(vote,'The bill now goes to the president.'),join('The federal government has historically paid the full cost of SNAP benefits.',payment));
 }
 return result(join('The farm bill '+(pending?'headed to the president ':'')+'includes a '+delay[1]+' delay in requiring states to pay part of the cost of SNAP benefits.',vote),
  join(prior&&'The federal government has historically paid the full cost of those benefits.',
   test?'Under the previous timetable, most states with a payment error rate of '+test[1]+' or higher would have to start paying a share.':payment,
   definition&&'The rate measures both overpayments and underpayments to recipients.'),risk);
}

function earnings(lines,title){
 const reported=lines.find(s=>/reported (?:quarterly )?earnings and revenue that (?:topped|beat|exceeded) estimates/i.test(s));
 if(!reported||!reported.split(/ reported /i)[0].split(/\s+/).some(w=>w.length>=3&&title.toLowerCase().includes(w.toLowerCase())))return;
 const eps=lines.find(s=>/^Earnings per share:/i.test(s))?.match(/^Earnings per share:\s*(\$[\d,.]+) adjusted vs\.? (\$[\d,.]+) expected\.?$/i);
 const sales=lines.find(s=>/^Revenue:/i.test(s))?.match(/^Revenue:\s*(\$[\d,.]+ (?:million|billion)) vs\.? (\$[\d,.]+ (?:million|billion)) expected\.?$/i);
 const margin=lines.find(s=>/^Gross margin, .*jumped to [\d.]+% from [\d.]+%/.test(s));
 const earnings=lines.find(s=>/^Net income (?:rose|grew|soared|fell) to \$/.test(s));
 const forecast=lines.find(s=>/forecast revenue of .*earnings per share/i.test(s));
 const move=lines.find(s=>/shares were down after the report .*analyst .*attributed to/.test(s));
 const price=lines.find(s=>/^The stock, .*was trading down [\d.]+% in extended trading/.test(s));
 if(!sales&&!eps&&!earnings&&!margin)return;
 const actual=join(sales&&'Revenue was '+sales[1]+', against an expected '+sales[2]+'.',
  eps&&'Adjusted earnings were '+eps[1]+' per share, above the '+eps[2]+' expected.')||earnings||margin;
 const why=join(move||price||(margin!==actual&&margin),forecast);
 if(!why||why===actual)return;
 return result(join(reported,actual),why);
}

export function storyDetail(title,story){
 const lines=story.filter(complete);
 if(/\bveto\b/i.test(title))return override(lines);
 if(/\bSNAP\b/i.test(title))return funding(lines);
 if(/\b(?:earnings|revenue|profit)\b/i.test(title))return earnings(lines,title);
}
