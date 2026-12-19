const { openSecret } = require('../server/providerSecrets');
/* global console, process, fetch */
const {
  handleApiError,
  requireWorkspaceMember,
} = require('../server/auth');

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

function getAction(request, data) {
  let action = (request.query && request.query.action) || new URL(request.url, 'http://localhost').searchParams.get('action');

  if (!action) {
    if (data.leadId || data.amount) {
      action = 'charge';
    } else if (data.planTier || data.price) {
      action = 'subscription';
    }
  }

  return action;
}

function configuredAppOrigin() {
  const url = URL.parse(process.env.APP_URL?.trim() || '');
  if (!url || url.username || url.password) return null;
  if (url.protocol === 'https:') return url.origin;
  if (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return url.origin;
  return null;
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
    const action = getAction(request, data);

    if (action === 'charge') {
      const { workspaceId, leadId, leadEmail, amount } = data;

      if (!workspaceId || !leadId) {
        response.status(400).json({ error: 'Bad Request', message: 'workspaceId and leadId are required.' });
        return;
      }

      const { admin } = await requireWorkspaceMember(request, workspaceId);

      console.log(`Stripe Proxy: Generating checkout link for lead: ${leadId} in workspace: ${workspaceId}`);

      let stripeSecretKey = '';
      const { data: vault, error } = await admin
        .from('operator_vault')
        .select('stripe_secret_key')
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (vault) {
        stripeSecretKey = openSecret(workspaceId, 'stripe_secret_key', vault.stripe_secret_key) || '';
      }

      const isRealKey = stripeSecretKey && stripeSecretKey.startsWith('sk_') && !stripeSecretKey.includes('mock');

      const appOrigin = configuredAppOrigin();
      if (isRealKey && appOrigin) {
        const depositAmountCents = Math.round(Number(amount) * 100);
        if (!/^\d+(?:\.\d{1,2})?$/.test(String(amount)) || !Number.isSafeInteger(depositAmountCents) || depositAmountCents < 1) {
          response.status(400).json({ error: 'Enter a positive deposit amount with at most two decimals.' });
          return;
        }
        const stripeUrl = 'https://api.stripe.com/v1/checkout/sessions';

        const params = new URLSearchParams();
        params.append('line_items[0][price_data][currency]', 'usd');
        params.append('line_items[0][price_data][product_data][name]', 'SellSpace AI CRM Membership Deposit');
        params.append('line_items[0][price_data][unit_amount]', depositAmountCents.toString());
        params.append('line_items[0][quantity]', '1');
        params.append('mode', 'payment');
        params.append('success_url', `${appOrigin}/app?stripe_success=true`);
        params.append('cancel_url', `${appOrigin}/app?stripe_cancel=true`);
        if (leadEmail) {
          params.append('customer_email', leadEmail);
        }

        const res = await fetch(stripeUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });

        const resData = await res.json();
        if (!res.ok) {
          throw new Error(resData.error?.message || 'Stripe REST endpoint rejected session creation.');
        }

        response.status(200).json({ status: 'success', delivered: true, url: resData.url, mock: false });
      } else {
        response.status(503).json({
          status: 'not_configured',
          delivered: false,
          url: null,
          mock: false,
          message: isRealKey
            ? 'Set the server APP_URL to enable Stripe return links. No checkout session was created.'
            : 'Stripe is not configured for this workspace. No checkout session was created.',
        });
      }
    } else if (action === 'subscription') {
      response.status(410).json({
        status: 'not_offered',
        delivered: false,
        url: null,
        mock: false,
        message: 'SellSpace Community Edition does not sell a software subscription from this endpoint. No checkout session was created.',
      });
    } else {
      response.status(400).json({ error: 'Bad Request', message: 'Invalid or missing action/type.' });
    }
  } catch (err) {
    console.error('Stripe Proxy Error:', err.status ? `${err.status} ${err.message}` : err);
    handleApiError(response, err, 'Failed to process Stripe request through backend proxy.');
  }
};
