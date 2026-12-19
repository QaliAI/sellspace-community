const { createHash, randomBytes } = require('node:crypto');
const { createAdminClient, requireWorkspaceMember } = require('./auth');

const digest = value => createHash('sha256').update(value).digest('hex');

async function manageCalendar(request, response, workspaceId, action) {
  const { admin, user } = await requireWorkspaceMember(request, workspaceId);
  const membership = { workspace_id: workspaceId, user_id: user.id };
  const table = admin.from('tour_subscriptions');
  response.setHeader('Cache-Control', 'private, no-store');
  if (action === 'revoke-calendar') {
    const { error } = await table.delete().match(membership);
    if (error) throw error;
    return response.status(200).json({ revoked: true });
  }
  const token = randomBytes(32).toString('hex');
  const { error } = await table.upsert({ ...membership, token_hash: digest(token) }, { onConflict: 'workspace_id,user_id' });
  if (error) throw error;
  return response.status(200).json({ path: '/api/sync?feed=' + token });
}

// Omit names, notes, company, contact details and internal IDs. Tour times
// are local wall times in the CRM, so the feed uses RFC 5545 floating times.
function calendarText(rows, now = new Date()) {
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SellSpace//Tours//EN','CALSCALE:GREGORIAN'];
  const stamp = now.toISOString().replace(/[-:]/g,'').slice(0,15) + 'Z';
  for (const row of rows) {
    if (!/^\d{4}-\d\d-\d\d$/.test(row.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)) continue;
    if (!['Scheduled','Confirmed','Canceled'].includes(row.status)) continue;
    const start = row.date.replaceAll('-','') + 'T' + row.time.replace(':','') + '00';
    lines.push('BEGIN:VEVENT','UID:' + digest(row.workspace_id+':'+row.id).slice(0,40) + '@sellspace',
      'DTSTAMP:' + stamp, 'DTSTART:' + start, 'SEQUENCE:' + Number(row.revision),
      'SUMMARY:Workspace tour', 'STATUS:' + (row.status === 'Canceled' ? 'CANCELLED' : 'CONFIRMED'), 'END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].join('\r\n');
}

async function serveCalendar(token, response) {
  response.setHeader('Cache-Control','private, no-store');
  response.setHeader('Referrer-Policy','no-referrer');
  const missing = () => response.status(404).end();
  if (!/^[a-f0-9]{64}$/.test(token)) return missing();
  const admin = createAdminClient();
  const {data: link, error} = await admin.from('tour_subscriptions').select('workspace_id,user_id')
    .eq('token_hash',digest(token)).maybeSingle();
  if (error) throw error;
  if (!link) return missing();
  const {data: member} = await admin.from('workspace_members').select('role').match(link).maybeSingle();
  if (!['operator','owner','admin'].includes(member?.role)) return missing();
  const all = [];
  for (;;) {
    const page = await admin.from('tours').select('id,workspace_id,date,time,status,revision',{count:'exact'})
      .eq('workspace_id',link.workspace_id).in('status',['Scheduled','Confirmed','Canceled'])
      .order('id').range(all.length,all.length + 499);
    if (page.error || page.count == null) throw new Error('Calendar unavailable');
    all.push(...page.data);
    if (all.length === page.count) break;
    if (!page.data.length || all.length > page.count) throw new Error('Calendar changed during read');
  }
  response.setHeader('Content-Type','text/calendar; charset=utf-8');
  return response.status(200).end(calendarText(all));
}
module.exports = { manageCalendar, serveCalendar, calendarText };
