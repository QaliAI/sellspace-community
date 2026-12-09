// Turns the inquiry API response into wording that matches what actually happened.
// "database" = a row was inserted. "email" = the email provider accepted the send request,
// which does not confirm the message reached an inbox.

export function parseChannels(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(',')
  return list.map((item) => String(item).trim()).filter((item) => item === 'database' || item === 'email')
}

export function describeInquiryOutcome(body) {
  const delivered = Boolean(body && body.delivered)
  const channels = parseChannels(body && body.channels)
  const stored = channels.includes('database')
  const emailed = channels.includes('email')

  if (!delivered || (!stored && !emailed && Array.isArray(body && body.channels))) {
    return {
      kind: 'neither',
      ok: false,
      headline: 'Request not saved',
      detail: (body && body.message) || 'The request was not saved and no email was sent.',
    }
  }
  if (stored && emailed) {
    return {
      kind: 'both',
      ok: true,
      headline: 'Request saved',
      detail: 'Your request is stored. The email provider also accepted a notification; that does not confirm it reached an inbox.',
    }
  }
  if (stored) {
    return {
      kind: 'database',
      ok: true,
      headline: 'Request saved',
      detail: 'Your request is stored. No email notification was sent, so a reply is not guaranteed.',
    }
  }
  if (emailed) {
    return {
      kind: 'email',
      ok: false,
      headline: 'Request not saved',
      detail: 'The email provider accepted a notification, but nothing was stored and inbox delivery is not confirmed. Please also email ops@sellspace.ai.',
    }
  }
  return {
    kind: 'unknown',
    ok: true,
    headline: 'Request accepted',
    detail: 'The server accepted the request but did not say whether it was stored or emailed.',
  }
}
