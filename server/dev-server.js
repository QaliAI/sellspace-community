// Local API runner for self-hosters and development.
//
// Serves the same handlers Vercel runs from api/, using the /api rewrites in
// vercel.json, so the full application can run on one machine without a
// Vercel account:
//
//   npm run dev:api                 # this server, default port 3001
//   SELLSPACE_API_PROXY=http://127.0.0.1:3001 npm run dev --prefix web
//
// It is a development server: no TLS, no process supervision, one process.
// For production, deploy to Vercel or put a real Node host in front of it.
// It lives outside api/ so it does not count toward Vercel's function limit.

const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || process.env.SELLSPACE_API_PORT || 3001);
const host = process.env.SELLSPACE_API_HOST || '127.0.0.1';

function loadRewrites() {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  return (config.rewrites || [])
    .filter(rule => rule.source.startsWith('/api/') && !rule.source.includes('('))
    .map(rule => ({ source: rule.source, destination: rule.destination }));
}

const rewrites = loadRewrites();

// Resolve a request path to a handler file inside api/ and any query the rewrite adds.
function resolveRoute(pathname) {
  let target = pathname;
  const extraQuery = new URLSearchParams();
  const rewrite = rewrites.find(rule => rule.source === pathname);
  if (rewrite) {
    const [destPath, destQuery] = rewrite.destination.split('?');
    target = destPath;
    new URLSearchParams(destQuery || '').forEach((value, key) => extraQuery.set(key, value));
  }
  const relative = target.replace(/^\/api\//, '').replace(/\.js$/, '');
  if (!/^[a-z0-9][a-z0-9/_-]*$/i.test(relative) || relative.includes('..')) return null;
  const file = path.join(root, 'api', `${relative}.js`);
  if (!file.startsWith(path.join(root, 'api') + path.sep) || !fs.existsSync(file)) return null;
  return { file, extraQuery };
}

function addVercelHelpers(response) {
  response.status = code => {
    response.statusCode = code;
    return response;
  };
  response.json = body => {
    if (!response.getHeader('content-type')) response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(JSON.stringify(body));
    return response;
  };
  response.send = body => {
    if (body !== null && typeof body === 'object' && !Buffer.isBuffer(body)) return response.json(body);
    response.end(body === undefined ? '' : body);
    return response;
  };
  response.redirect = (statusOrUrl, maybeUrl) => {
    const code = typeof statusOrUrl === 'number' ? statusOrUrl : 307;
    const location = typeof statusOrUrl === 'number' ? maybeUrl : statusOrUrl;
    response.writeHead(code, { Location: location });
    response.end();
    return response;
  };
}

function createServer() {
  return http.createServer(async (request, response) => {
    addVercelHelpers(response);
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    if (!url.pathname.startsWith('/api/')) {
      response.status(404).json({ error: 'Not Found', message: 'This server only serves /api routes.' });
      return;
    }
    const route = resolveRoute(url.pathname);
    if (!route) {
      response.status(404).json({ error: 'Not Found', message: `No API handler for ${url.pathname}.` });
      return;
    }
    const query = {};
    url.searchParams.forEach((value, key) => { query[key] = value; });
    route.extraQuery.forEach((value, key) => { query[key] = value; });
    request.query = query;

    try {
      const handler = require(route.file);
      await handler(request, response);
      if (!response.writableEnded) response.end();
    } catch (error) {
      // Log the message only. Request bodies and headers can hold credentials.
      console.error(`[api] ${request.method} ${url.pathname} failed: ${error && error.message}`);
      if (!response.headersSent) response.status(500).json({ error: 'Internal Server Error', message: 'The API handler failed.' });
      else if (!response.writableEnded) response.end();
    }
  });
}

if (require.main === module) {
  createServer().listen(port, host, () => {
    const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
    console.log(`SellSpace API listening on http://${host}:${port}/api`);
    if (!configured) console.log('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set. Data endpoints will refuse requests.');
  });
}

module.exports = { createServer, resolveRoute };
