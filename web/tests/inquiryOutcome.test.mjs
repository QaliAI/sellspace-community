import test from 'node:test';
import assert from 'node:assert/strict';
import { describeInquiryOutcome, parseChannels } from '../src/inquiryOutcome.js';

test('database and email both succeeded', () => {
  const outcome = describeInquiryOutcome({ delivered: true, channels: ['email', 'database'] });
  assert.equal(outcome.kind, 'both');
  assert.equal(outcome.ok, true);
  assert.equal(outcome.headline, 'Request saved');
  assert.match(outcome.detail, /does not confirm it reached an inbox/);
});

test('database only reports saved and says no email was sent', () => {
  const outcome = describeInquiryOutcome({ delivered: true, channels: ['database'] });
  assert.equal(outcome.kind, 'database');
  assert.equal(outcome.ok, true);
  assert.match(outcome.detail, /No email notification was sent/);
});

test('email only never claims the request was saved', () => {
  const outcome = describeInquiryOutcome({ delivered: true, channels: ['email'] });
  assert.equal(outcome.kind, 'email');
  assert.equal(outcome.ok, false);
  assert.equal(outcome.headline, 'Request not saved');
  assert.match(outcome.detail, /nothing was stored/);
  assert.match(outcome.detail, /inbox delivery is not confirmed/i);
});

test('neither channel is a failure', () => {
  for (const body of [
    { delivered: false, channels: [] },
    { delivered: false, message: 'Inquiry delivery is not configured. Nothing was saved or emailed.' },
    { delivered: true, channels: [] },
    null,
  ]) {
    const outcome = describeInquiryOutcome(body);
    assert.equal(outcome.kind, 'neither', JSON.stringify(body));
    assert.equal(outcome.ok, false);
  }
});

test('an accepted response with no channel data does not claim storage or email', () => {
  const outcome = describeInquiryOutcome({ delivered: true });
  assert.equal(outcome.kind, 'unknown');
  assert.doesNotMatch(outcome.detail, /is stored|accepted a notification/);
});

test('channels from a redirect query string are parsed and filtered', () => {
  assert.deepEqual(parseChannels('database,email'), ['database', 'email']);
  assert.deepEqual(parseChannels('database,<script>'), ['database']);
  assert.deepEqual(parseChannels(''), []);
  assert.deepEqual(parseChannels(null), []);
});
