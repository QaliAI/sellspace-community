import type { Lead } from './types'
import { isValidEmail } from './helpers'

export function buildClientSideLeadObject(normalized: Record<string, string>, objectType: string, defaultLocationId: string, idx: number): Lead {
  let name = '';
  let company = '';
  let email = '';
  let phone = '';
  let source = 'Imported';
  let interest = '';
  let teamSize = 1;
  let startDate = new Date().toISOString().split('T')[0];
  let status = 'Qualified';
  const urgencyScore = 50;
  const intentScore = 50;
  const summary = `Imported via spreadsheet migration.`;
  const customFields: Record<string, any> = {};

  const mapDealStage = (stage: string) => {
    if (!stage) return 'Qualified';
    const s = String(stage).toLowerCase();
    if (s.includes('new') || s.includes('inquiry')) return 'New Inquiry';
    if (s.includes('qualif')) return 'Qualified';
    if (s.includes('sched')) return 'Tour Scheduled';
    if (s.includes('confirm')) return 'Tour Confirmed';
    if (s.includes('complete')) return 'Tour Completed';
    if (s.includes('proposal') || s.includes('sent')) return 'Agreement/Proposal Sent';
    if (s.includes('negotiat') || s.includes('objection')) return 'Negotiation / Objections';
    if (s.includes('retainer') || s.includes('deposit') || s.includes('pending')) return 'Retainer/Deposit Pending';
    if (s.includes('won') || s.includes('active')) return 'Won - Active Member';
    if (s.includes('lost')) return 'Lost';
    if (s.includes('nurture')) return 'Nurture';
    if (s.includes('churn') || s.includes('downgrade') || s.includes('rescue')) return 'Churn Rescue / VO Downgrade';
    return 'Qualified';
  };

  if (objectType === 'Contacts') {
    email = normalized.email || '';
    name = normalized.full_name || '';
    if (!name && (normalized.first_name || normalized.last_name)) {
      name = `${normalized.first_name || ''} ${normalized.last_name || ''}`.trim();
    }
    if (!name) name = email;
    phone = normalized.phone || '';
    company = normalized.company_name || '';
    source = normalized.original_source || 'Imported';
    status = normalized.lifecycle_stage || 'Qualified';
    customFields.job_title = normalized.job_title || '';
  } else if (objectType === 'Companies') {
    company = normalized.company_name || '';
    name = company;
    customFields.domain = normalized.domain || '';
    customFields.industry = normalized.industry || '';
    customFields.company_type = normalized.company_type || '';
    if (normalized.size_estimate) {
      teamSize = parseInt(normalized.size_estimate, 10);
      if (isNaN(teamSize)) teamSize = 1;
    }
  } else if (objectType === 'Deals') {
    name = normalized.opportunity_name || '';
    company = normalized.company_name || '';
    email = normalized.contact_email || '';
    interest = normalized.product_interest || '';
    status = mapDealStage(normalized.stage);
    if (normalized.amount) {
      const cleaned = normalized.amount.replace(/[^0-9.]/g, '');
      if (cleaned && !isNaN(Number(cleaned))) {
        customFields.amount = Number(cleaned);
      }
    }
    if (normalized.close_date) {
      startDate = normalized.close_date;
    }
    if (normalized.location_interest) {
      customFields.location_interest = normalized.location_interest;
    }
  } else if (objectType === 'Members' || objectType === 'Memberships') {
    name = normalized.member_name || '';
    email = normalized.member_email || '';
    company = normalized.company_name || '';
    interest = normalized.plan_name || '';
    status = normalized.membership_status === 'Active' ? 'Won - Active Member' : 'Qualified';
    if (normalized.start_date) {
      startDate = normalized.start_date;
    }
    customFields.billing_status = normalized.billing_status || '';
    if (normalized.end_date) {
      customFields.end_date = normalized.end_date;
    }
  }

  return {
    id: `lead-import-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
    name,
    company,
    email,
    phone,
    source,
    interest,
    teamSize,
    startDate,
    status,
    urgencyScore,
    intentScore,
    summary,
    missingInfo: [],
    history: [{
      date: new Date().toISOString().split('T')[0],
      action: 'Imported',
      note: `Imported via CSV/Spreadsheet migration wizard.`
    }],
    customFields,
    locationId: defaultLocationId
  };
}

export function runClientSideIngest(
  objectType: string,
  mappings: Record<string, string>,
  rows: any[],
  existingLeads: Lead[],
  defaultLocationId: string = ''
) {
  const existingEmailMap: Record<string, Lead> = {};
  existingLeads.forEach(lead => {
    if (lead.email) {
      existingEmailMap[lead.email.trim().toLowerCase()] = lead;
    }
  });

  const updatedLeadsList = [...existingLeads];
  let insertedCount = 0;
  let mergedCount = 0;

  rows.forEach((row, idx) => {
    const normalized: Record<string, string> = {};
    for (const [sourceHeader, targetField] of Object.entries(mappings)) {
      if (targetField && targetField !== 'ignore' && targetField !== 'needs_review') {
        normalized[targetField] = String(row[sourceHeader] || '').trim();
      }
    }

    if (objectType === 'Contacts') {
      const email = normalized.email || '';
      const name = normalized.full_name || normalized.first_name || normalized.last_name || '';
      if (!email && !name) return;
    } else if (objectType === 'Companies') {
      if (!normalized.company_name) return;
    } else if (objectType === 'Deals') {
      const oppName = normalized.opportunity_name || normalized.company_name || '';
      if (!oppName) return;
    } else if (objectType === 'Members' || objectType === 'Memberships') {
      const email = normalized.member_email || '';
      const name = normalized.member_name || '';
      if (!email && !name) return;
    }

    const candidateLead = buildClientSideLeadObject(normalized, objectType, defaultLocationId, idx);
    const emailKey = candidateLead.email ? candidateLead.email.trim().toLowerCase() : null;

    if (emailKey && existingEmailMap[emailKey]) {
      const existing = existingEmailMap[emailKey];
      const mergedFields = { ...existing };
      const mergeNotes: string[] = [];

      ['name', 'company', 'phone', 'source', 'interest', 'locationId'].forEach(field => {
        if (!existing[field] && candidateLead[field]) {
          mergedFields[field] = candidateLead[field] as any;
          mergeNotes.push(`updated ${field}`);
        }
      });

      if ((!existing.teamSize || existing.teamSize === 1) && candidateLead.teamSize > 1) {
        mergedFields.teamSize = candidateLead.teamSize;
        mergeNotes.push('updated teamSize');
      }

      mergedFields.customFields = {
        ...((existing.customFields as Record<string, any>) || {}),
        ...((candidateLead.customFields as Record<string, any>) || {})
      };

      const history = Array.isArray(existing.history) ? [...existing.history] : [];
      history.push({
        date: new Date().toISOString().split('T')[0],
        action: 'Import Merged',
        note: `Merged matching record fields from CSV migration: ${mergeNotes.join(', ') || 'merged custom fields'}.`
      });
      mergedFields.history = history;

      const index = updatedLeadsList.findIndex(l => l.id === existing.id);
      if (index !== -1) {
        updatedLeadsList[index] = mergedFields;
      }
      mergedCount++;
    } else {
      updatedLeadsList.push(candidateLead);
      insertedCount++;
    }
  });

  return {
    updatedLeadsList,
    summary: {
      totalProcessed: rows.length,
      insertedCount,
      mergedCount
    }
  };
}

export function runClientSideStagePreview(
  workspaceId: string,
  batchId: string,
  objectType: string,
  mappings: Record<string, string>,
  rows: any[],
  existingEmails: string[]
) {
  const mappedFields = new Set(Object.values(mappings));
  let readinessStatus = 'Ready to preview';
  const readinessWarnings: string[] = [];

  if (objectType === 'Contacts') {
    const hasEmail = mappedFields.has('email');
    const hasFullName = mappedFields.has('full_name');
    const hasFirstLast = mappedFields.has('first_name') && mappedFields.has('last_name');
    
    if (!hasEmail && !hasFullName && !hasFirstLast) {
      readinessStatus = 'Not enough mapped data';
      readinessWarnings.push("Missing core Contact identifier: map at least 'email', 'full_name', or split first/last names.");
    } else {
      if (!hasEmail) {
        readinessStatus = 'Needs review';
        readinessWarnings.push("Missing email address mapping (highly recommended for contacts).");
      }
      if (!mappedFields.has('company_name')) {
        readinessWarnings.push("Missing company name mapping (recommended).");
      }
      if (!mappedFields.has('owner')) {
        readinessWarnings.push("Missing owner mapping (recommended for routing).");
      }
    }
  } else if (objectType === 'Companies') {
    if (!mappedFields.has('company_name')) {
      readinessStatus = 'Not enough mapped data';
      readinessWarnings.push("Missing core Company identifier: map 'company_name'.");
    }
  } else if (objectType === 'Deals') {
    const hasOppName = mappedFields.has('opportunity_name');
    const hasCompName = mappedFields.has('company_name');
    
    if (!hasOppName && !hasCompName) {
      readinessStatus = 'Not enough mapped data';
      readinessWarnings.push("Missing Deal identifier: map 'opportunity_name' or 'company_name'.");
    } else {
      if (!mappedFields.has('stage')) {
        readinessStatus = 'Needs review';
        readinessWarnings.push("Missing pipeline stage mapping.");
      }
      if (!mappedFields.has('contact_email')) {
        readinessWarnings.push("Missing contact email association mapping.");
      }
    }
  } else if (objectType === 'Members' || objectType === 'Memberships') {
    const hasEmail = mappedFields.has('member_email');
    const hasName = mappedFields.has('member_name');
    
    if (!hasEmail && !hasName) {
      readinessStatus = 'Not enough mapped data';
      readinessWarnings.push("Missing member identifier: map 'member_email' or 'member_name'.");
    } else {
      if (!mappedFields.has('membership_status')) {
        readinessStatus = 'Needs review';
        readinessWarnings.push("Missing membership status mapping.");
      }
      if (!mappedFields.has('plan_name')) {
        readinessWarnings.push("Missing plan name mapping.");
      }
    }
  }

  const rowsPreview: any[] = [];
  const emailCounts: Record<string, number> = {};
  const existingEmailSet = new Set(existingEmails.map(e => String(e || '').trim().toLowerCase()));

  for (const row of rows) {
    for (const [sourceHeader, normalizedField] of Object.entries(mappings)) {
      if (normalizedField === 'email' || normalizedField === 'member_email' || normalizedField === 'contact_email') {
        const emailVal = String(row[sourceHeader] || '').trim().toLowerCase();
        if (emailVal) {
          emailCounts[emailVal] = (emailCounts[emailVal] || 0) + 1;
        }
      }
    }
  }

  let readyCount = 0;
  let needsReviewCount = 0;
  let skipCount = 0;
  let duplicateWarningCount = 0;
  let missingRequiredCount = 0;

  rows.forEach((row, idx) => {
    const normalizedFields: Record<string, string> = {};
    for (const [sourceHeader, normalizedField] of Object.entries(mappings)) {
      if (normalizedField && normalizedField !== 'ignore' && normalizedField !== 'needs_review') {
        normalizedFields[normalizedField] = String(row[sourceHeader] || '').trim();
      }
    }

    const rowWarnings: string[] = [];
    let eligibility = 'ready';

    if (objectType === 'Contacts') {
      const email = normalizedFields.email || '';
      const name = normalizedFields.full_name || normalizedFields.first_name || normalizedFields.last_name || '';
      
      if (!email && !name) {
        eligibility = 'skip';
        rowWarnings.push("Critical: Missing email and name identity.");
        missingRequiredCount++;
      } else {
        if (!email) {
          rowWarnings.push("Missing email address.");
          eligibility = 'needs_review';
        } else {
          if (!isValidEmail(email)) {
            rowWarnings.push("Invalid email address format.");
            eligibility = 'needs_review';
          }
          if (emailCounts[email] > 1) {
            rowWarnings.push("Duplicate email address detected within this batch.");
            eligibility = 'needs_review';
            duplicateWarningCount++;
          }
          if (existingEmailSet.has(email)) {
            rowWarnings.push("Contact email already exists in CRM database.");
            eligibility = 'needs_review';
            duplicateWarningCount++;
          }
        }
        if (!normalizedFields.company_name) {
          rowWarnings.push("Missing company assignment.");
          if (eligibility === 'ready') eligibility = 'needs_review';
        }
        if (!normalizedFields.owner) {
          rowWarnings.push("Missing representative owner.");
        }
      }
    } else if (objectType === 'Companies') {
      if (!normalizedFields.company_name) {
        eligibility = 'skip';
        rowWarnings.push("Critical: Missing company name.");
        missingRequiredCount++;
      }
    } else if (objectType === 'Deals') {
      const oppName = normalizedFields.opportunity_name || normalizedFields.company_name || '';
      if (!oppName) {
        eligibility = 'skip';
        rowWarnings.push("Critical: Missing opportunity or company name identifier.");
        missingRequiredCount++;
      } else {
        if (!normalizedFields.stage) {
          rowWarnings.push("Missing sales stage.");
          eligibility = 'needs_review';
        }
        if (normalizedFields.amount) {
          const cleaned = normalizedFields.amount.replace(/[^0-9.]/g, '');
          if (!cleaned || isNaN(Number(cleaned))) {
            rowWarnings.push("Invalid amount format (numerical only).");
            eligibility = 'needs_review';
          }
        }
        if (normalizedFields.close_date && isNaN(Date.parse(normalizedFields.close_date))) {
          rowWarnings.push("Invalid close date format.");
          eligibility = 'needs_review';
        }
      }
    } else if (objectType === 'Members' || objectType === 'Memberships') {
      const memEmail = normalizedFields.member_email || '';
      const memName = normalizedFields.member_name || '';
      
      if (!memEmail && !memName) {
        eligibility = 'skip';
        rowWarnings.push("Critical: Missing member name or email.");
        missingRequiredCount++;
      } else {
        if (!normalizedFields.membership_status) {
          rowWarnings.push("Missing membership status.");
          eligibility = 'needs_review';
        }
        if (!normalizedFields.plan_name) {
          rowWarnings.push("Missing plan name.");
          eligibility = 'needs_review';
        }
        if (normalizedFields.start_date && isNaN(Date.parse(normalizedFields.start_date))) {
          rowWarnings.push("Invalid start date format.");
          eligibility = 'needs_review';
        }
        if (normalizedFields.end_date && isNaN(Date.parse(normalizedFields.end_date))) {
          rowWarnings.push("Invalid end date format.");
          eligibility = 'needs_review';
        }
      }
    }

    if (eligibility === 'ready') readyCount++;
    else if (eligibility === 'needs_review') needsReviewCount++;
    else if (eligibility === 'skip') skipCount++;

    rowsPreview.push({
      sourceRowIndex: idx + 1,
      normalizedObjectType: objectType,
      normalizedFields,
      warnings: rowWarnings,
      eligibility
    });
  });

  return {
    batchId: batchId || 'local-draft',
    workspaceId,
    objectType,
    readinessStatus,
    readinessWarnings,
    mappings,
    rowsPreview: rowsPreview.slice(0, 100),
    summary: {
      totalRowsConsidered: rows.length,
      readyCount,
      needsReviewCount,
      skipCount,
      duplicateWarningCount,
      missingRequiredCount
    }
  };
}
