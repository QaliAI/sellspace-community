const { openSecret } = require('../../server/providerSecrets');
/* global Buffer, console, fetch */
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
    const { workspaceId, to, message } = data;

    if (!workspaceId || !to || !message) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId, to, and message are required.' });
      return;
    }

    const { admin } = await requireWorkspaceMember(request, workspaceId);

    console.log(`Twilio Proxy: Inbound dispatch request for workspace: ${workspaceId}`);

    let twilioSid = '';
    let twilioToken = '';
    let twilioNum = '';

    const { data: vault, error } = await admin
      .from('operator_vault')
      .select('twilio_account_sid, twilio_auth_token, twilio_number')
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (vault) {
      twilioSid = openSecret(workspaceId, 'twilio_account_sid', vault.twilio_account_sid) || '';
      twilioToken = openSecret(workspaceId, 'twilio_auth_token', vault.twilio_auth_token) || '';
      twilioNum = openSecret(workspaceId, 'twilio_number', vault.twilio_number) || '';
    }

    if (twilioSid && twilioToken && twilioNum) {
      const authHeader = 'Basic ' + Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`;

      const params = new URLSearchParams();
      params.append('To', to);
      params.append('From', twilioNum);
      params.append('Body', message);

      const res = await fetch(twilioUrl, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.message || 'Twilio REST endpoint rejected the payload.');
      }

      console.log(`Twilio proxy accepted a message for workspace ${workspaceId}.`);
      response.status(200).json({ status: 'success', delivered: true, sid: resData.sid, mock: false });
    } else {
      response.status(503).json({
        status: 'not_configured',
        delivered: false,
        mock: false,
        sid: null,
        message: 'SMS was not sent. Add Twilio credentials for this workspace before sending.',
      });
    }
  } catch (err) {
    console.error('Twilio Proxy Error:', err.status ? `${err.status} ${err.message}` : err);
    handleApiError(response, err, 'Failed to dispatch SMS through Twilio backend proxy.');
  }
};
