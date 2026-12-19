const { openSecret } = require('./providerSecrets');

async function json(url, options) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(8000), redirect: 'error' });
  if (!res.ok) throw new Error('Provider request failed');
  return res.json();
}

const settings = {
  officernd: ['officernd_client_id','officernd_client_secret'],
  nexudus: ['nexudus_client_secret'],
  kisi: ['kisi_api_key','kisi_place_id'],
  deskworks: ['deskworks_api_key','deskworks_host_domain'],
};

function resource(id, name, capacity, kind) {
  if (id == null || !name || typeof name !== 'string') throw new Error('Invalid resource');
  return {
    id: String(id), name: name.slice(0,200), kind: String(kind || '').slice(0,80),
    capacity: Number.isSafeInteger(capacity) && capacity > 0 ? capacity : null,
  };
}

// Fixed hosts for credentials. Vendor redirects are deliberately not followed.
// Only return inventory metadata. Rates and occupancy require operator review.
async function retrieve(provider, [key,secret], scope = '') {
  if (provider === 'kisi') {
    const places = await json('https://api.kisi.io/places',{headers:{Authorization:'KISI-LOGIN '+key}});
    const place = places.find(item => String(item.id) === secret);
    if (!place) throw new Error('Place unavailable');
    return {place: place.name, resources: []};
  }
  let rows = [];
  if (provider === 'officernd') {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(scope)) throw new Error('Invalid organization');
    const token = await json('https://identity.officernd.com/oauth/token', {
      method:'POST', body:new URLSearchParams({grant_type:'client_credentials',
        client_id:key, client_secret:secret, scope:'flex.space.resources.read'}),
    });
    if (!token.access_token) throw new Error('Token unavailable');
    const url = new URL('https://app.officernd.com/api/v2/organizations/'+scope+'/resources');
    for (let page=1;page<=30;page++) {
      const data = await json(url.href,{headers:{Authorization:'Bearer '+token.access_token}});
      rows.push(...data.results.map(r => resource(r._id,r.name,r.capacity,r.type)));
      if (!data.cursorNext) break;
      if (page === 30) throw new Error('Resource limit reached');
      url.searchParams.set('$cursorNext',data.cursorNext);
    }
  } else if (provider === 'nexudus') {
    const url = new URL('https://spaces.nexudus.com/api/spaces/resources');
    url.searchParams.set('size','100');
    url.searchParams.set('orderBy','Id');
    for (let page=1;page<=30;page++) {
      url.searchParams.set('page',String(page));
      const data = await json(url.href,{headers:{Authorization:'Bearer '+key}});
      rows.push(...data.Records.map(r => resource(r.Id,r.Name,r.Allocation,r.ResourceTypeName)));
      if (rows.length === data.TotalItems) break;
      if (page === 30 || !data.Records.length) throw new Error('Incomplete resource listing');
    }
  } else if (provider === 'deskworks') {
    // Deskworks deployments have site-specific feeds. Require the installer
    // to pin the HTTPS endpoint and the owner to confirm its exact hostname.
    const url = new URL(process.env.DESKWORKS_INVENTORY_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        url.hostname !== secret.toLowerCase() || !/\.(satellitedeskworks|mydeskworks)\.com$/.test(url.hostname)) {
      throw new Error('Deskworks endpoint unavailable');
    }
    const data = await json(url.href,{headers:{Authorization:'Bearer '+key}});
    rows = data.map(r => resource(r.id,r.name,r.capacity,r.type));
  } else throw new Error('Unknown provider');
  if (new Set(rows.map(r => r.id)).size !== rows.length) throw new Error('Duplicate resources');
  return { resources: rows };
}

async function preview(admin, workspaceId, provider, scope, response) {
  response.setHeader('Cache-Control','private, no-store');
  if (!Object.hasOwn(settings,provider)) return response.status(400).json({ message:'Unknown platform.' });
  const columns = settings[provider];
  const {data,error} = await admin.from('operator_vault').select(columns.join(',')).eq('workspace_id',workspaceId).maybeSingle();
  if (error) throw error;
  if (!columns.every(field => data?.[field])) return response.status(409).json({message:'Save credentials first.'});
  try {
    const result = await retrieve(provider,columns.map(field => openSecret(workspaceId,field,data[field])),scope);
    return response.status(200).json(result);
  } catch {
    return response.status(502).json({ message:'Could not read the provider. Check the API credentials, permissions and connection settings.' });
  }
}
module.exports = { preview, retrieve };
