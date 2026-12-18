import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {assess,serveNews as handler,balancedPublish} from '../netlify/functions/cerf-news.mjs';

const en='The government announced a new plan to improve public transportation in the city and officials said the changes will take effect next year. The first buses will run between the downtown station and the hospital, where workers have been asking for better service for several years. A public meeting will be held on Thursday to discuss how the new routes will connect with the railway. Residents who cannot attend can send their comments to the council by mail or through its website. The mayor said the budget would also cover repairs to the roads near the schools and the construction of two new shelters for passengers waiting in the rain. The project will be funded by the state.';
const es='El gobierno anunció un nuevo plan para mejorar el transporte público en la ciudad y las autoridades dijeron que los cambios comenzarán el próximo año. Los primeros autobuses circularán entre la estación del centro y el hospital, donde los trabajadores llevan varios años pidiendo un mejor servicio. El jueves se celebrará una reunión pública para explicar cómo se conectarán las nuevas rutas con el ferrocarril. Los vecinos que no puedan asistir podrán enviar sus comentarios al ayuntamiento por correo o a través de su página web. La alcaldesa dijo que el presupuesto también cubriría las reparaciones de las calles cercanas a las escuelas y la construcción de dos nuevas paradas para los pasajeros que esperan bajo la lluvia. El estado financiará las obras.';
function page(body,lang='',inLanguage){
 return '<html lang="'+lang+'"><script type="application/ld+json">'+JSON.stringify({'@type':'NewsArticle',inLanguage,isAccessibleForFree:true})+'</script><article><p>'+body+'</p></article></html>';
}
test('destination declarations, body fallback and uncertain or conflicting evidence',()=>{
 for(const [html,expected] of [[page(en),'en'],[page(en,'en-US','en_GB'),'en'],[page(es,'es-MX'),'es'],
  [page(es,'en'),'unknown'],[page(en,'en','es'),'unknown'],[page(en+es,'en'),'unknown'],[page('word '.repeat(180)),'unknown']]){
  const evidence={};
  assert.equal(assess(html,'https://www.npr.org/story',200,'political',evidence),'screened');
  assert.equal(evidence.language,expected);
 }
});
test('English feed with same-title Spanish and English destinations, independent cache and default',async t=>{
 const items=['spanish','english','unknown'].map(id=>'<item><title>City transportation plan</title><link>https://www.npr.org/'+id+'</link><pubDate>'+new Date().toUTCString()+'</pubDate></item>').join('');
 t.mock.method(globalThis,'fetch',async url=>{
  url=String(url);
  if(url.includes('feeds.npr.org'))return new Response('<rss><channel><language>en</language>'+items+'</channel></rss>');
  if(url.endsWith('/spanish'))return new Response(page(es,'es'));
  if(url.endsWith('/english'))return new Response(page(en,'en'));
  if(url.endsWith('/unknown'))return new Response(page('word '.repeat(180)));
  return new Response(null,{status:404});
 });
 const {collectFeeds,screen}=await import('../netlify/functions/cerf-news.mjs');
 const results=await collectFeeds('political');
 const checked=await Promise.all(results.flatMap(r=>r.items).map(screen));
 const read=async()=>({time:Date.now(),checked,results:[]});
 const serve=e=>handler(e,read);
 const before=fetch.mock.callCount();
 for(const language of [undefined,'es','en']){
  const result=await serve({queryStringParameters:{category:'political',language}});
  assert.match(result.headers['Netlify-Vary'],/language/);
  assert.deepEqual(JSON.parse(result.body).articles.map(a=>a.url),['https://www.npr.org/'+(language==='es'?'spanish':'english')]);
 }
 const hidden=await serve({queryStringParameters:{category:'political',language:'en',exclude:'NPR'}});
 assert.deepEqual(JSON.parse(hidden.body).articles,[]);
 assert.match(hidden.headers['Cache-Control'],/no-store/);
 const restored=await serve({queryStringParameters:{category:'political',language:'en'}});
 assert.equal(JSON.parse(restored.body).articles[0].publication,'NPR');assert.equal(fetch.mock.callCount(),before);
});
test('Markets puts consequential results ahead of routine newer updates',()=>{
 const rows=[1,3,2,4].map(date=>({date,category:'finance',title:date===1?'Record earnings surge':'Routine market update '+date,url:'https://'+(date===2?'abcnews.com':'npr.org')+'/'+date}));
 assert.deepEqual(balancedPublish(rows).map(a=>a.date),[1,4,3,2]);
});
test('existing guest settings remain readable but only signed-in readers can save',async()=>{
 const script=readFileSync(new URL('../news/index.html',import.meta.url),'utf8').split('<script>').at(-1).split('</script>')[0];
 const storage=new Map(),localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
 const context={localStorage,location:{pathname:'/news/'},document:{getElementById:()=>({})}};
 const boot=()=>vm.runInNewContext(script.slice(0,script.indexOf("$('preferences-toggle').onclick"))+
  ';({language})', {...context});
 assert.equal(boot().language,'en');
 const save=vm.runInNewContext(script.slice(0,script.indexOf("$('preferences-toggle').onclick"))+';applyTopics=()=>{};saveTopics',context);
 assert.equal(await save(['world'],'es'),false);
 assert.equal(storage.size,0);
 assert.match(readFileSync(new URL('../news/index.html',import.meta.url),'utf8'),/id="preferences-save" disabled/);
 storage.set('cerf-news-language-v1','es');
 assert.equal(boot().language,'es');

 storage.set('cerf-news-language-v1','bad');
 assert.equal(boot().language,'en');
});

test('settings start closed with separate collapsed sections',()=>{
 const html=readFileSync(new URL('../news/index.html',import.meta.url),'utf8');
 assert.match(html,/id="preferences-toggle"[^>]*>Settings<\/button>/);
 assert.match(html,/id="preferences" hidden/);
 for(const id of ['news-settings','source-settings','account-settings']){
  assert.match(html,new RegExp('<details id="'+id+'"[^>]*>'));
  assert.doesNotMatch(html,new RegExp('<details id="'+id+'"[^>]*\\sopen(?:=|[ >])'));
 }
 const reader=readFileSync(new URL('../reader.js',import.meta.url),'utf8');
 assert.doesNotMatch(reader,/source-settings'\)\.open\s*=\s*true/);
 assert.match(reader,/closeAllSettings\(\)/);
 assert.match(reader,/updateUser\(\{email:next\}\)/);
 assert.match(reader,/requestPasswordRecovery\(current\.email\)/);
});
