import {getStore} from '@netlify/blobs';
import {research,demandResearchKey} from '../lib/records.mjs';
import {screened,demandCandidates} from './refresh-briefs.mjs';

// Check new primary records in bounded batches between desk refreshes. Reader requests only read
// these results and never initiate publisher lookups or model calls on load.
export default async function refreshEvidence(){
 const store=getStore({name:'cerf-news',consistency:'strong'}),now=Date.now();
 const articles=await screened(category=>store.get('desk-v2-'+category,{type:'json'}),now,['en','es','fr']);
 const pool=demandCandidates(articles,now,[]);
 if(pool.length)await research(pool,{store,now,cacheKey:demandResearchKey});
 return new Response(null,{status:204});
}
export const config={schedule:'*/5 * * * *'};
