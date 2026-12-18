import {storyDetail} from './story-detail.mjs';
import {hash,revision} from './article-revision.mjs';
export {revision};
import {fresh,originOf} from '../functions/cerf-news.mjs';

export function screenedLead(a,hidden,now){
 if(!fresh(a,now)||!a.title?.trim()||!(a.publication||a.source)||hidden.includes(a.publication||a.source)||hidden.includes(a.via))return false;
 try{const u=new URL(a.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port}catch{return false}
}

// One selection and validation path for scheduled, on-demand and cached items.
export function menu(a){
 return storyDetail(a.title,(a.story??a.context??[]).slice(0,48));
}

export function narrative(a,choices,index=0){
 const {url,title,date,category,language,via}=a;
 const source={name:a.publication||a.source,origin:originOf(a),url,title,date,category,...(via?{via}:{})};
 const brief={format:'narrative-v1',changed:choices.changed,why:choices.why[index],...(choices.uncertain?{uncertain:choices.uncertain}:{}),sources:[source]};
 const key=revision(a);
 return {url,title,date,category,language,revision:key,brief,proof:hash([key,brief])};
}

export function validBrief(item,hidden,now,article){
 const b=item?.brief,s=b?.sources?.[0];
 if(b?.format!=='narrative-v1'||b.sources?.length!==1||!s?.name||s.url!==item.url||s.title!==item.title||
    !screenedLead({...item,publication:s.name,via:s.via},hidden,now)||!item.revision||item.proof!==hash([item.revision,b]))return false;
 if(!article)return true;
 const choices=menu(article);
 return !!choices&&item.revision===revision(article)&&choices.changed===b.changed&&choices.why.includes(b.why)&&choices.uncertain===b.uncertain;
}
