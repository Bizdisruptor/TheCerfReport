import test from 'node:test';
import assert from 'node:assert/strict';
import {desks} from '../netlify/functions/cerf-news.mjs';
import {menu,narrative,validBrief} from '../netlify/lib/narrative.mjs';
import {publish} from '../netlify/lib/generate-narratives.mjs';

const now=Date.now();
const samples={
 political:['Harbor council approves rental inspections',
  'The Harbor council approved annual rental inspections by a vote of 8 to 3.',
  'Harbor landlords must repair exposed wiring within 14 days of inspection.',
  'It remains unclear whether Harbor inspectors will have access to vacant units.'],
 world:['Tremors shut Caldera airport',
  'Caldera airport suspended flights after inspectors found cracks along two runways.',
  'The airport closure forced Caldera airlines to divert 23 flights to regional terminals.'],
 business:['Orchard Foods recalls frozen berries',
  'Orchard Foods recalled 900 cartons of frozen berries after laboratory testing.',
  'Customers can claim a refund for Orchard berries marked with lot number 1389.'],
 finance:['River Bank reduces borrowing rates',
  'River Bank lowered its base lending rate from 5% to 4% on Tuesday.',
  'The River Bank rate change cuts monthly payments for 18,000 borrowers.'],
 mountain_biking:['Granite Ridge closes bike trails',
  'Rangers closed three Granite Ridge trails after erosion exposed the foundations of a footbridge.',
  'Granite Ridge riders must use a four-mile detour around the bridge.'],
 snowboarding:['Avalanche delays Alpine Cup final',
  'The Alpine Cup suspended competition after an avalanche blocked the north slope.',
  'The Alpine Cup delay means qualifiers will have to race twice on Sunday.'],
 farming:['Valley irrigation restrictions begin',
  'The Valley water district adopted irrigation restrictions across six counties.',
  'Valley growers must reduce water withdrawals by 30% through September.'],
 technology:['Pioneer issues battery update',
  'Pioneer released a battery update for 12 models of electric bicycles.',
  'The Pioneer update prevents charging when battery temperatures exceed 45 degrees.'],
 science:['Lantern trial measures recovery',
  'The Lantern study found recovery was four days faster in the treatment group.',
  'The Lantern trial randomly assigned 600 participants to two groups.',
  'The Lantern study did not establish whether the treatment reduces mortality.',
  'The Lantern findings could reduce recovery time because patients resumed movement sooner.'],
 sports:['Falcons win regional playoff',
  'The Falcons won the regional playoff in overtime by a score of 4 to 3.',
  'The victory means the Falcons will host the final for the first time in 15 years.'],
 health:['Lakeside clinics expand screening',
  'Lakeside clinics expanded screening to another 14 districts on Monday.',
  'Lakeside patients over 50 are eligible for free screening every two years.']
};
const example=(category,lines)=>({category,title:lines[0],url:'https://example.org/'+category,source:'Sample',date:now-1,language:'en',story:lines.slice(1)});
test('every configured desk has a depth fixture',()=>assert.deepEqual(Object.keys(samples).sort(),[...desks].sort()));
for(const [category,lines] of Object.entries(samples)){
 test(category+' retains current evidence, mechanism and only reported uncertainty',async()=>{
  const a=example(category,lines);
  a.story.push('A separate court ordered a $90 million settlement in a banking dispute.');
  const choices=menu(a);
  assert.ok(choices,category);
  for(const index of choices.why.keys()){
   const item=narrative(a,choices,index),b=item.brief;
   assert.ok(b.changed.includes(lines[1]));
   assert.ok([b.changed,b.why].some(text=>text.includes(lines[2])));
   if(lines[4])assert.ok(b.why.includes(lines[4]));
   assert.equal(b.uncertain,lines[3]);
   assert.ok(validBrief(item,[],now,a));
   assert.doesNotMatch(JSON.stringify(b),/banking dispute/);
   item.brief.why+=' Unsupported statement.';
   assert.equal(validBrief(item,[],now,a),false);
  }
  // Both entry points must make the same decisions with the same evidence.
  for(const url of [undefined,a.url]){
   let value;
   const store={getWithMetadata:async()=>value&&{data:structuredClone(value),etag:'x'},setJSON:async(k,v)=>{value=v;return {modified:true}}};
   const {item}=await publish({store,url,articles:[a],now,model:'openrouter/free',apiKey:''});
   assert.deepEqual(item.brief,narrative(a,choices).brief);
  }
 });
}
test('reactions, discarded proposals and vague commentary never supply the missing consequence',()=>{
 const a=example('political',samples.political);
 a.story=[a.story[0],'The Harbor council proposed a $9 million subsidy but abandoned the plan.',
  'The Harbor decision could affect many stakeholders for years to come.',
  'The Harbor mayor praised the new rule because it showed leadership.'];
 assert.equal(menu(a),undefined);
});
test('an unrelated follow-up sharing only an acronym cannot introduce a risk',()=>{
 const a=example('technology',['Regulators seek AI testing rules',
  'Regulators filed a petition for independent AI testing in three regions.',
  'The petition requires independent AI testing before every public launch.']);
 a.story.push(...Array.from({length:15},(_,i)=>'A separate regional bulletin numbered '+i+' covered local road repairs.'),
  'An unrelated diplomat warned that AI attacks could threaten bank customers.');
 assert.equal(menu(a).uncertain,undefined);
});

for(const [language,title,decision,effect] of [
 ['es','Valencia amplía el transporte público','Valencia aprobó seis rutas de transporte para los barrios del norte.','El servicio de Valencia permite viajar sin coste a los alumnos menores de 16 años.'],
 ['fr','Lyon ouvre un réseau de transport','Lyon a annoncé un réseau de transport de douze lignes en centre ville.','Le réseau de Lyon permet aux étudiants de voyager gratuitement le samedi.']
]){
 test(language+' explanations retain the original language and evidence',()=>{
  const a={...example('world',[title,decision,effect]),language};
  assert.deepEqual(menu(a),{changed:decision,why:[effect]});
 });
}

test('a new cost threshold outside politics follows its subject and excludes rejected terms',()=>{
 const a=example('business',['Cobalt freight launches evening service',
  'Cobalt launched evening freight service between the two ports on Monday.',
  'Cobalt freight customers must pay a surcharge for parcels above 40 pounds.',
  'Cobalt proposed an earlier threshold of 20 pounds but later abandoned the plan.',
  'Cobalt freight customers are eligible for a waiver if they ship 80 parcels per month.']);
 const m=menu(a);
 for(const text of m.why){
  assert.match(text,/40 pounds/);
  assert.match(text,/80 parcels/);
  assert.doesNotMatch(text,/20 pounds/);
 }
});
