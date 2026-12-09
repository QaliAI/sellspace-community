const { PayloadTooLargeError, readLimitedBody } = require('../server/httpBody');
const { acceptMarketingInquiry } = require('../server/inquiries');

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = await readLimitedBody(request, 16 * 1024);
    const contentType = request.headers['content-type'] || '';
    const fields = contentType.includes('application/x-www-form-urlencoded')
      ? Object.fromEntries(new URLSearchParams(body))
      : JSON.parse(body || '{}');
    const result = await acceptMarketingInquiry(request, fields);
    const wantsJson = String(request.headers.accept || '').includes('application/json')
      || contentType.includes('application/json');

    if (wantsJson) {
      response.status(result.status).json(result.body);
      return;
    }

    const channels = Array.isArray(result.body.channels) ? result.body.channels : [];
    const target = result.body.delivered
      ? `/coworking-revenue-leak-audit?submitted=1&channels=${encodeURIComponent(channels.join(','))}`
      : '/coworking-revenue-leak-audit?error=not_delivered';
    response.writeHead(303, { Location: target });
    response.end();
  } catch (err) {
    if (err instanceof PayloadTooLargeError || err.status === 413) {
      response.status(413).json({ error: 'Payload too large', delivered: false });
      return;
    }
    response.status(400).json({ error: 'Bad Request', delivered: false, message: 'The inquiry could not be read.' });
  }
};
