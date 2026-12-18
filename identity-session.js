const COOKIE_NAMES = ['nf_jwt', 'nf_refresh'];
const THIRTY_DAYS = 60 * 60 * 24 * 30;

export function persistentIdentityCookieWrites(cookieHeader, maxAge = THIRTY_DAYS) {
  return COOKIE_NAMES.flatMap(name => {
    const match = new RegExp('(?:^|;\\s*)' + name + '=([^;]+)').exec(cookieHeader || '');
    if (!match) return [];
    return [`${name}=${match[1]}; path=/; secure; samesite=lax; max-age=${maxAge}`];
  });
}

export function persistIdentitySession(doc = document) {
  for (const value of persistentIdentityCookieWrites(doc.cookie)) doc.cookie = value;
}

// Suspended tabs can wake after the SDK's refresh timer was due. Only
// retry an authentication rejection, which precedes any generation claim.
export function sessionFetch(refresh, send = fetch) {
  let renewing;
  return async (url, options) => {
    const result = await send(url, options);
    if (result.status !== 401) return result;
    renewing ??= Promise.resolve().then(refresh).finally(() => { renewing = null; });
    if (!await renewing) return result;
    return send(url, options);
  };
}
