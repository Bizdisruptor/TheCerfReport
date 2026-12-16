import { getStore } from '@netlify/blobs';

export default async function cerfBriefs(request) {
  if (request.method !== 'GET') return new Response('Method not allowed', {status: 405});
  try {
    const store = getStore('cerf-news');
    const data = await store.get('briefs-en', {type: 'json'});
    return Response.json(data && Array.isArray(data.items) ? data : {generatedAt: 0, items: []}, {
      headers: {
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=900',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch {
    return Response.json({generatedAt: 0, items: []}, {headers: {'Cache-Control': 'public, max-age=60'}});
  }
}
