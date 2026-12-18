// Run in the Netlify build directory. Only changes to the news UI or
// reader bundle should interrupt an open news tab.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
const path='news/index.html';
const page=readFileSync(path,'utf8').replace(/const newsBuild='[a-f0-9]*';/,"const newsBuild='';");
const build=createHash('sha256').update(page).update(readFileSync('reader.bundle.js')).digest('hex').slice(0,24);
if(!page.includes("const newsBuild='';"))throw Error('Missing news build marker');
writeFileSync(path,page.replace("const newsBuild='';",`const newsBuild='${build}';`));
writeFileSync('news-version.json',JSON.stringify({build}));
