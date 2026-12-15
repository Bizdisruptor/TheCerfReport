// Only Identity's admin-controlled app_metadata can grant an entitlement.
// A future verified Stripe webhook can write this record. Never trust profile data.
export function membership(user, now = Date.now()) {
  const grant = user.app_metadata?.cerf_membership;
  return grant?.plan === 'intelligence' && grant.status === 'active' &&
    Date.parse(grant.expires_at) > now ? 'intelligence' : 'free';
}

export default async function reader(request) {
  const reply = (data, status = 200) => Response.json(data, {
    status, headers: {'Cache-Control':'private, no-store', 'Vary':'Cookie'}
  });
  if (request.method !== 'GET') return reply({}, 405);
  const token = request.headers.get('cookie')?.match(/(?:^|;\s*)nf_jwt=([\w.-]+)(?:;|$)/)?.[1];
  if (!token) return reply({}, 401);
  try {
    // Ask the project's Identity service for current data on every read.
    const response = await fetch('https://thecerfreport.com/.netlify/identity/user', {
      headers: {Authorization:'Bearer ' + token}, redirect:'error',
      signal: AbortSignal.timeout(6000), cache:'no-store'
    });
    if (!response.ok) return reply({}, response.status >= 500 ? 503 : 401);
    const user = await response.json();
    if (!user.id || !user.confirmed_at) return reply({}, 401);
    const topics = user.user_metadata?.cerf_topics;
    const language = user.user_metadata?.cerf_language;
    const hidden = user.user_metadata?.cerf_hidden_sources;
    const hiddenSources = Array.isArray(hidden) ? hidden.filter(v=>typeof v==='string' && v.length<=80 && !v.includes(',')).slice(0,100) : [];
    return reply({id:user.id, hiddenSources, language:['en','es','fr'].includes(language) ? language : 'en', topics:Array.isArray(topics) ? topics : null, plan:membership(user)});
  } catch {
    return reply({}, 503);
  }
}
