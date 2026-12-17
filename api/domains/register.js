/* global console, process, fetch */
const {
  handleApiError,
  requireWorkspaceMember,
} = require('../../server/auth');

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.status(405).json({ error: `Method ${request.method} not allowed` });
    return;
  }

  try {
    const rawBody = await readRequestBody(request);
    const data = JSON.parse(rawBody || '{}');
    const { workspaceId, customDomain } = data;

    if (!workspaceId || !customDomain) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId and customDomain are required.' });
      return;
    }

    const { admin } = await requireWorkspaceMember(request, workspaceId, { roles: ['owner'] });
    const domainCleaned = customDomain.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '');

    console.log(`CNAME Router: Dynamic registration request for workspace: ${workspaceId}`);

    const { error } = await admin
      .from('workspaces')
      .update({ custom_domain: domainCleaned })
      .eq('id', workspaceId);

    if (error) {
      throw error;
    }

    const vercelToken = process.env.VERCEL_ACCESS_TOKEN || '';
    const vercelProjectId = process.env.VERCEL_PROJECT_ID || '';
    const vercelTeamId = process.env.VERCEL_TEAM_ID || '';

    let vercelBound = false;
    const cnameTarget = process.env.VERCEL_DOMAIN_CNAME_TARGET?.trim() || null;

    if (vercelToken && vercelProjectId) {
      const vercelUrl = `https://api.vercel.com/v9/projects/${vercelProjectId}/domains${vercelTeamId ? `?teamId=${vercelTeamId}` : ''}`;

      const res = await fetch(vercelUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${vercelToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: domainCleaned,
        }),
      });

      const vercelData = await res.json();
      if (!res.ok && vercelData.error?.code !== 'domain_already_exists') {
        throw new Error(vercelData.error?.message || 'Vercel API domain allocation rejected.');
      }
      vercelBound = res.ok;
    }

    response.status(200).json({
      status: 'success',
      customDomain: domainCleaned,
      databaseUpdated: true,
      vercelAllocation: vercelBound,
      dnsProvisioned: false,
      dnsInstructions: {
        recordType: 'CNAME',
        domainAlias: domainCleaned,
        pointsTo: cnameTarget,
        status: cnameTarget ? 'Add this CNAME with your DNS provider' : 'Use the DNS target supplied by your hosting provider',
      },
      message: vercelBound
        ? `Saved ${domainCleaned} and submitted it to the hosting API. Confirm DNS before treating the domain as live.`
        : `Saved ${domainCleaned} on the workspace. Verify domain assignment and DNS with your hosting provider.`,
    });
  } catch (err) {
    console.error('Dynamic Domain Registrar Error:', err.status ? `${err.status} ${err.message}` : err);
    handleApiError(response, err, 'Failed to bind custom branded CNAME domain to routing workspace.');
  }
};
