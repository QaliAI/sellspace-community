const auth = require('./auth');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inquiryBuckets = new Map();

function cleanText(value, max) {
  return String(value || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);
}

function databaseConfigured() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return Boolean(supabaseUrl && serviceKey);
}

function clientAddress(request) {
  const forwarded = String(request.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || request.socket?.remoteAddress || 'unknown';
}

function assertInquiryRateLimit(request) {
  const now = Date.now();
  const key = clientAddress(request);
  const recent = (inquiryBuckets.get(key) || []).filter((timestamp) => now - timestamp < 10 * 60 * 1000);
  if (recent.length >= 8) {
    const error = new auth.ApiAuthError(429, 'Too many inquiries from this address. Try again later.');
    throw error;
  }
  recent.push(now);
  inquiryBuckets.set(key, recent);
}

// "email" means the email provider accepted the send request. It does not confirm that the
// message reached an inbox. "database" means a row was inserted.
function inquiryMessage(channels) {
  const stored = channels.includes('database');
  const emailed = channels.includes('email');
  if (stored && emailed) {
    return 'Your request was saved. The email provider accepted a notification for the configured address; that does not confirm it reached an inbox.';
  }
  if (stored) {
    return 'Your request was saved. No email notification was sent because email delivery is not configured or the provider did not accept it.';
  }
  return 'The email provider accepted a notification, but your request was not saved to the database. Inbox delivery is not confirmed.';
}

async function acceptMarketingInquiry(request, fields) {
  assertInquiryRateLimit(request);
  const email = cleanText(fields.email, 320).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    return {
      status: 400,
      body: { status: 'rejected', delivered: false, message: 'A valid email is required.' },
    };
  }

  const record = {
    name: cleanText(fields.name, 200) || null,
    email,
    company: cleanText(fields.company, 200) || null,
    message: cleanText(fields.message, 4000) || null,
  };
  const channels = [];

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  const notifyEmail = process.env.LEAD_NOTIFY_EMAIL?.trim();
  if (resendKey && fromEmail && notifyEmail && EMAIL_PATTERN.test(notifyEmail)) {
    try {
      const sendResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: fromEmail,
          to: [notifyEmail],
          reply_to: email,
          subject: `SellSpace inquiry — ${record.company || record.name || email}`,
          text: `Name: ${record.name || ''}\nEmail: ${email}\nCompany: ${record.company || ''}\n\n${record.message || ''}`,
        }),
      });
      if (sendResponse.ok) channels.push('email');
    } catch {
      // The database can still save the inquiry if email delivery is unavailable.
    }
  }

  if (databaseConfigured()) {
    const admin = auth.createAdminClient();
    const { error } = await admin.from('marketing_inquiries').insert({
      ...record,
      delivery_channel: channels.includes('email') ? 'email+database' : 'database',
    });
    if (!error) channels.push('database');
  }

  if (channels.length === 0) {
    return {
      status: 503,
      body: {
        status: 'not_delivered',
        delivered: false,
        message: 'Inquiry delivery is not configured. Nothing was saved or emailed.',
      },
    };
  }

  return {
    status: 200,
    body: {
      status: 'accepted',
      delivered: true,
      channels,
      message: inquiryMessage(channels),
    },
  };
}

module.exports = {
  acceptMarketingInquiry,
  cleanText,
  inquiryMessage,
};
