import test from 'node:test';
import assert from 'node:assert/strict';
import { generateImportIntelligence } from '../src/importIntelligence.js';

test('HubSpot contact detection works as expected', () => {
  const headers = ['First Name', 'Last Name', 'Email Address', 'Company Name', 'Record ID', 'HubSpot Owner'];
  const rows = [
    { 'First Name': 'Bruce', 'Last Name': 'Wayne', 'Email Address': 'bruce@wayne.com', 'Company Name': 'Wayne Ent', 'Record ID': '123', 'HubSpot Owner': 'Alfred' }
  ];
  
  const intel = generateImportIntelligence(headers, rows);
  
  assert.equal(intel.sourceSystem, 'HubSpot');
  assert.equal(intel.objectType, 'Contacts');
  assert.ok(intel.confidence > 0.7);
  assert.ok(intel.keyFields.email);
  assert.ok(intel.keyFields.name);
  assert.ok(intel.keyFields.company);
  assert.ok(intel.keyFields.owner);
});

test('HubSpot deal detection works as expected', () => {
  const headers = ['Deal Name', 'Deal Stage', 'Amount', 'Pipeline', 'Close Date'];
  const rows = [
    { 'Deal Name': 'Gotham Office Lease', 'Deal Stage': 'Closed Won', 'Amount': '15000', 'Pipeline': 'Sales', 'Close Date': '2026-06-03' }
  ];
  
  const intel = generateImportIntelligence(headers, rows);
  
  assert.equal(intel.sourceSystem, 'HubSpot');
  assert.equal(intel.objectType, 'Deals');
  assert.ok(intel.keyFields.amount);
  assert.ok(intel.keyFields.statusOrStage);
});

test('OfficeRnD member detection works as expected', () => {
  const headers = ['Member Name', 'Member Email', 'Membership Type', 'Plan Name', 'Status (Active/Canceled)', 'Joined Date'];
  const rows = [
    { 'Member Name': 'Clark Kent', 'Member Email': 'clark@dailyplanet.com', 'Membership Type': 'Dedicated Desk', 'Plan Name': 'Flex Hot Desk', 'Status (Active/Canceled)': 'Active', 'Joined Date': '2026-05-01' }
  ];
  
  const intel = generateImportIntelligence(headers, rows);
  
  assert.equal(intel.sourceSystem, 'OfficeRnD');
  assert.equal(intel.objectType, 'Members'); // plan name, membership type makes it Members/Memberships
  assert.ok(intel.keyFields.email);
  assert.ok(intel.keyFields.productOrPlan);
});

test('Coworking product classification works correctly for standard categories', () => {
  const headers = ['Name', 'Interest'];
  const rows = [
    { Name: 'A', Interest: 'Private Office Suite' },
    { Name: 'B', Interest: 'Dedicated Desk flex' },
    { Name: 'C', Interest: 'Virtual Office Business Address' },
    { Name: 'D', Interest: 'Conference room booking' },
    { Name: 'E', Interest: 'Event space venue' },
    { Name: 'F', Interest: 'Enterprise Team Suite' },
    { Name: 'G', Interest: 'Unknown system plan' }
  ];
  
  const intel = generateImportIntelligence(headers, rows);
  
  assert.equal(intel.productClassification.privateOffice, 1);
  assert.equal(intel.productClassification.coworkingMembership, 1);
  assert.equal(intel.productClassification.virtualOffice, 1);
  assert.equal(intel.productClassification.meetingRoom, 1);
  assert.equal(intel.productClassification.eventSpace, 1);
  assert.equal(intel.productClassification.teamSuite, 1);
  assert.equal(intel.productClassification.unknown, 1);
});

test('Basic hygiene warnings and recommendations are correctly generated', () => {
  const headers = ['Name', 'Email', 'Phone'];
  const rows = [
    { Name: 'Peter Parker', Email: 'peter@bugle.com', Phone: '555-0100' },
    { Name: 'Dup Parker', Email: 'peter@bugle.com', Phone: '' }, // Duplicate email, missing phone
    { Name: 'NoEmail Guy', Email: '', Phone: '555-0200' } // Missing email
  ];
  
  const intel = generateImportIntelligence(headers, rows);
  
  // Hygiene
  assert.equal(intel.hygiene.missingEmail, 1);
  assert.equal(intel.hygiene.missingPhone, 1);
  assert.equal(intel.hygiene.possibleDuplicateEmails, 1);
  
  // Warnings
  assert.ok(intel.hygiene.warnings.some(w => w.includes('missing an email address')));
  assert.ok(intel.hygiene.warnings.some(w => w.includes('duplicate email(s)')));
  assert.ok(intel.hygiene.warnings.some(w => w.includes('No location interest column')));
  
  // Recommendations
  assert.ok(intel.recommendations.some(r => r.title.includes('Clean duplicate-looking contacts')));
  assert.ok(intel.recommendations.some(r => r.title.includes('Add location interest')));
  assert.ok(intel.recommendations.some(r => r.title.includes('Review records with missing email')));
});
