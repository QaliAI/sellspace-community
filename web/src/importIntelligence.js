/**
 * Import Intelligence Preview Generator
 * Deterministic utility to scan headers and row data, estimating product classification,
 * hygiene flags, and generated suggestions for flex-space operator onboarding.
 */

function findHeaderMatch(headers, keywords) {
  const hLower = headers.map(h => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const kwClean = keywords.map(kw => String(kw).toLowerCase().replace(/[^a-z0-9]/g, ''));
  return headers.find((_, idx) => kwClean.some(kw => hLower[idx].includes(kw))) || null;
}

function getNormalizedField(header, objectType) {
  const h = String(header || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  
  if (objectType === 'Contacts') {
    if (h.includes('firstname') || h === 'first') return 'first_name';
    if (h.includes('lastname') || h === 'last') return 'last_name';
    if (h.includes('name') || h === 'contactname') return 'full_name';
    if (h.includes('email') || h === 'mail') return 'email';
    if (h.includes('phone') || h === 'mobile' || h === 'tel') return 'phone';
    if (h.includes('jobtitle') || h.includes('role')) return 'job_title';
    if (h.includes('company') || h.includes('organization') || h.includes('org')) return 'company_name';
    if (h.includes('owner') || h.includes('assignedto')) return 'owner';
    if (h.includes('status') || h.includes('stage') || h.includes('lifecycle')) return 'lifecycle_stage';
    if (h.includes('source')) return 'original_source';
  } else if (objectType === 'Companies') {
    if (h.includes('companyname') || h === 'company' || h === 'name') return 'company_name';
    if (h.includes('domain') || h === 'website') return 'domain';
    if (h.includes('industry')) return 'industry';
    if (h.includes('type')) return 'company_type';
    if (h.includes('size') || h.includes('employees') || h.includes('headcount')) return 'size_estimate';
    if (h.includes('owner')) return 'owner';
  } else if (objectType === 'Deals') {
    if (h.includes('dealname') || h.includes('opportunityname') || h === 'name') return 'opportunity_name';
    if (h.includes('amount') || h.includes('value') || h.includes('price')) return 'amount';
    if (h.includes('pipeline')) return 'pipeline';
    if (h.includes('stage') || h.includes('status')) return 'stage';
    if (h.includes('closedate') || h.includes('close')) return 'close_date';
    if (h.includes('owner')) return 'owner';
    if (h.includes('company')) return 'company_name';
    if (h.includes('email')) return 'contact_email';
    if (h.includes('product') || h.includes('interest')) return 'product_interest';
    if (h.includes('location')) return 'location_interest';
  } else if (objectType === 'Members' || objectType === 'Memberships') {
    if (h.includes('membername') || h === 'name') return 'member_name';
    if (h.includes('memberemail') || h.includes('email') || h === 'mail') return 'member_email';
    if (h.includes('company') || h.includes('organization')) return 'company_name';
    if (h.includes('plan') || h.includes('product')) return 'plan_name';
    if (h.includes('status')) return 'membership_status';
    if (h.includes('location') || h.includes('building')) return 'location';
    if (h.includes('start')) return 'start_date';
    if (h.includes('end')) return 'end_date';
    if (h.includes('billing')) return 'billing_status';
  }
  
  // Fallback / generic mappings
  if (h.includes('email') || h === 'mail') return 'email';
  if (h.includes('name')) return 'full_name';
  if (h.includes('company')) return 'company_name';
  if (h.includes('phone') || h === 'mobile') return 'phone';
  if (h.includes('owner')) return 'owner';
  if (h.includes('status') || h.includes('stage')) return 'lead_status';
  if (h.includes('source')) return 'original_source';
  
  return null;
}

function classifyText(val) {
  const v = String(val || '').toLowerCase();
  
  if (v.includes('team suite') || v.includes('enterprise') || v.includes('team room') || v.includes('large office')) {
    return 'teamSuite';
  }
  if (v.includes('virtual office') || v.includes('business address') || v.includes('mailbox') || v.includes('mail') || v.includes('address') || v.includes('business presence')) {
    return 'virtualOffice';
  }
  if (v.includes('coworking') || v.includes('membership') || v.includes('flex') || v.includes('hot desk') || v.includes('dedicated desk') || v.includes('day pass')) {
    return 'coworkingMembership';
  }
  if (v.includes('meeting') || v.includes('conference room') || v.includes('room booking') || v.includes('boardroom')) {
    return 'meetingRoom';
  }
  if (v.includes('event') || v.includes('venue') || v.includes('workshop') || v.includes('seminar') || v.includes('gathering')) {
    return 'eventSpace';
  }
  if (v.includes('private office') || v.includes('dedicated office') || v.includes('suite') || v.includes('office') || v.includes('team office')) {
    return 'privateOffice';
  }
  return 'unknown';
}

export function generateImportIntelligence(headers = [], rows = []) {
  const hClean = headers.map(h => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));

  // 1. Source System Detection
  let hubspotScore = 0;
  let officerndScore = 0;
  const sourceReasons = [];

  if (hClean.some(h => h.includes('hubspot'))) {
    hubspotScore += 3;
    sourceReasons.push("Found 'hubspot' indicator in headers");
  }
  if (hClean.some(h => h.includes('dealname'))) {
    hubspotScore += 2;
    sourceReasons.push("Found HubSpot-style 'Deal Name' header");
  }
  if (hClean.some(h => h.includes('dealstage') || h.includes('pipelinestep'))) {
    hubspotScore += 2;
    sourceReasons.push("Found HubSpot-style Stage identifier");
  }
  if (hClean.some(h => h.includes('associatedcompany') || h.includes('associatedcompanyid'))) {
    hubspotScore += 2;
    sourceReasons.push("Found HubSpot relation column 'Associated Company'");
  }
  if (hClean.some(h => h.includes('lifecyclestage'))) {
    hubspotScore += 2;
    sourceReasons.push("Found HubSpot-style 'Lifecycle Stage' header");
  }
  if (hClean.some(h => h.includes('hsobjectid'))) {
    hubspotScore += 2;
    sourceReasons.push("Found HubSpot unique object identifier 'hs_object_id'");
  }

  if (hClean.some(h => h.includes('officernd'))) {
    officerndScore += 3;
    sourceReasons.push("Found 'officernd' indicator in headers");
  }
  if (hClean.some(h => h.includes('membershiptype') || h.includes('membershipplan'))) {
    officerndScore += 2;
    sourceReasons.push("Found OfficeRnD-style 'Membership Type' or 'Membership Plan' header");
  }
  if (hClean.some(h => h.includes('planname'))) {
    officerndScore += 2;
    sourceReasons.push("Found OfficeRnD-style 'Plan Name' header");
  }
  if (hClean.some(h => h.includes('membername'))) {
    officerndScore += 1;
    sourceReasons.push("Found OfficeRnD 'Member Name' header");
  }
  if (hClean.some(h => h.includes('memberid'))) {
    officerndScore += 1;
    sourceReasons.push("Found OfficeRnD 'Member ID' header");
  }
  if (hClean.some(h => h.includes('statusactivecanceled'))) {
    officerndScore += 2;
    sourceReasons.push("Found OfficeRnD status description 'Status (Active/Canceled)'");
  }

  let sourceSystem = 'Unknown';
  let confidence = 0.0;
  let reasons = [];

  if (hubspotScore > officerndScore && hubspotScore > 0) {
    sourceSystem = 'HubSpot';
    confidence = hubspotScore >= 4 ? 0.95 : hubspotScore >= 2 ? 0.80 : 0.50;
    reasons = sourceReasons;
  } else if (officerndScore > hubspotScore && officerndScore > 0) {
    sourceSystem = 'OfficeRnD';
    confidence = officerndScore >= 4 ? 0.95 : officerndScore >= 2 ? 0.80 : 0.50;
    reasons = sourceReasons;
  } else {
    reasons = ["Headers do not match any known CRM signatures."];
  }

  // 2. Object Type Detection
  let contactsScore = 0;
  let companiesScore = 0;
  let dealsScore = 0;
  let membersScore = 0;
  let membershipsScore = 0;
  let activitiesScore = 0;

  if (hClean.some(h => h === 'email' || h === 'emailaddress' || h === 'firstname' || h === 'lastname')) {
    contactsScore += 2;
  }
  if (hClean.some(h => h === 'companyname' || h === 'domainname' || h === 'annualrevenue' || h === 'numberofemployees')) {
    companiesScore += 2;
  }
  if (hClean.some(h => h === 'dealname' || h === 'dealstage' || h === 'amount' || h === 'pipeline')) {
    dealsScore += 2;
  }
  if (hClean.some(h => h === 'membername' || h === 'memberemail' || h === 'memberphone' || h === 'joineddate')) {
    membersScore += 2;
  }
  if (hClean.some(h => h === 'membershiptype' || h === 'planname' || h === 'billingperiod' || h === 'contractstart')) {
    membershipsScore += 2;
  }
  if (hClean.some(h => h === 'activity' || h === 'task' || h === 'note' || h === 'callduration' || h === 'meetingdate')) {
    activitiesScore += 2;
  }

  const scores = {
    Contacts: contactsScore,
    Companies: companiesScore,
    Deals: dealsScore,
    Members: membersScore,
    Memberships: membershipsScore,
    Activities: activitiesScore
  };

  let objectType = 'Unknown';
  let maxScore = 0;
  for (const [type, score] of Object.entries(scores)) {
    if (score > maxScore) {
      maxScore = score;
      objectType = type;
    }
  }

  if (objectType !== 'Unknown') {
    reasons.push(`Classified object type as '${objectType}' based on header profiles.`);
  }

  // 3. Key Fields Detection
  const emailHeader = findHeaderMatch(headers, ['email', 'e-mail', 'mail']);
  const nameHeader = findHeaderMatch(headers, ['name', 'full name', 'first name', 'last name', 'contact']);
  const phoneHeader = findHeaderMatch(headers, ['phone', 'mobile', 'telephone', 'tel']);
  const companyHeader = findHeaderMatch(headers, ['company', 'organization', 'org name', 'org']);
  const ownerHeader = findHeaderMatch(headers, ['owner', 'assigned to', 'assignee']);
  const sourceHeader = findHeaderMatch(headers, ['source', 'utm_source']);
  const statusHeader = findHeaderMatch(headers, ['status', 'stage', 'pipeline step', 'lifecycle stage']);
  const amountHeader = findHeaderMatch(headers, ['amount', 'value', 'price', 'revenue']);
  const dateHeader = findHeaderMatch(headers, ['date', 'activity', 'created at', 'joined']);
  const locationHeader = findHeaderMatch(headers, ['location', 'building', 'site', 'space name']);
  const productHeader = findHeaderMatch(headers, ['product', 'plan', 'membership', 'interest']);

  const keyFields = {
    email: !!emailHeader,
    name: !!nameHeader,
    phone: !!phoneHeader,
    company: !!companyHeader,
    owner: !!ownerHeader,
    source: !!sourceHeader,
    statusOrStage: !!statusHeader,
    amount: !!amountHeader,
    dateOrActivity: !!dateHeader,
    location: !!locationHeader,
    productOrPlan: !!productHeader
  };

  // 4. Coworking Product Classification
  const productClassification = {
    privateOffice: 0,
    coworkingMembership: 0,
    virtualOffice: 0,
    meetingRoom: 0,
    eventSpace: 0,
    teamSuite: 0,
    unknown: 0,
    basis: rows.length > 0 ? "all_rows" : "headers_only"
  };

  for (const row of rows) {
    let category = 'unknown';
    if (productHeader && row[productHeader] != null) {
      category = classifyText(row[productHeader]);
    }
    if (category === 'unknown') {
      const rowContent = Object.values(row).map(val => String(val || '')).join(' ');
      category = classifyText(rowContent);
    }
    productClassification[category]++;
  }

  // 5. CRM Hygiene Warnings
  let missingEmail = 0;
  let missingPhone = 0;
  let missingCompany = 0;
  let missingOwner = 0;
  let missingProductOrLocation = 0;
  let possibleDuplicateEmails = 0;
  const warnings = [];

  const emailCounts = {};
  for (const row of rows) {
    if (emailHeader) {
      const em = String(row[emailHeader] || '').trim().toLowerCase();
      if (!em) {
        missingEmail++;
      } else {
        emailCounts[em] = (emailCounts[em] || 0) + 1;
      }
    } else {
      missingEmail++;
    }

    if (phoneHeader) {
      const ph = String(row[phoneHeader] || '').trim();
      if (!ph) missingPhone++;
    } else {
      missingPhone++;
    }

    if (companyHeader) {
      const co = String(row[companyHeader] || '').trim();
      if (!co) missingCompany++;
    } else {
      missingCompany++;
    }

    if (ownerHeader) {
      const ow = String(row[ownerHeader] || '').trim();
      if (!ow) missingOwner++;
    } else {
      missingOwner++;
    }

    const prodVal = productHeader ? String(row[productHeader] || '').trim() : '';
    const locVal = locationHeader ? String(row[locationHeader] || '').trim() : '';
    if (!prodVal && !locVal) {
      missingProductOrLocation++;
    }
  }

  for (const count of Object.values(emailCounts)) {
    if (count > 1) {
      possibleDuplicateEmails += (count - 1);
    }
  }

  if (!emailHeader) {
    warnings.push("No email address column detected in the uploaded file.");
  } else if (missingEmail > 0) {
    warnings.push(`Found ${missingEmail} record(s) missing an email address.`);
  }

  if (possibleDuplicateEmails > 0) {
    warnings.push(`Found ${possibleDuplicateEmails} duplicate email(s) within the uploaded file.`);
  }

  if (!locationHeader) {
    warnings.push("No location interest column detected in the headers.");
  }

  if (missingCompany > 0) {
    warnings.push(`Found ${missingCompany} record(s) missing a company name.`);
  }

  if (missingOwner > 0) {
    warnings.push(`Found ${missingOwner} record(s) with no assigned owner/representative.`);
  }

  // 6. Top Recommendations
  const recommendations = [];

  if (possibleDuplicateEmails > 0) {
    recommendations.push({
      title: "Clean duplicate-looking contacts before final import",
      priority: "high",
      reason: `There are ${possibleDuplicateEmails} duplicate email address entries in the file.`,
      suggestedNextStep: "Enable CRM Smart-Merge to deduplicate entries automatically during the final staged import."
    });
  }

  if (!locationHeader) {
    recommendations.push({
      title: "Add location interest before importing",
      priority: "medium",
      reason: "No location or building identifier was found in the columns.",
      suggestedNextStep: "Assign these leads to 'Coco Coworking Central' or map a specific location column before importing."
    });
  }

  if (productClassification.privateOffice > 0) {
    recommendations.push({
      title: "Prioritize private office leads for follow-up",
      priority: "high",
      reason: `Detected ${productClassification.privateOffice} private office leads representing premium revenue opportunity.`,
      suggestedNextStep: "Route these leads directly to the primary site manager to schedule physical tours immediately."
    });
  }

  if (missingEmail > 0 && emailHeader) {
    recommendations.push({
      title: "Review records with missing email addresses",
      priority: "high",
      reason: `Found ${missingEmail} contact(s) missing emails, which will block normal login/invitations.`,
      suggestedNextStep: "Inspect these records to check if they have names and phone numbers to contact manually."
    });
  }

  if (productClassification.unknown > 0) {
    recommendations.push({
      title: "Review records with unknown product interest",
      priority: "medium",
      reason: `There are ${productClassification.unknown} records that did not map to Private Office, Coworking, or Virtual Office.`,
      suggestedNextStep: "Check custom plan columns in the column mapping step to manually assign standard products."
    });
  }

  if (recommendations.length < 3) {
    recommendations.push({
      title: "Verify owner assignment before using this as a live CRM",
      priority: "low",
      reason: "Ensures that imported leads are properly allocated to active operators in your workspace.",
      suggestedNextStep: "Verify that owner name fields map correctly to active workspace operators."
    });
  }

  const mappingsList = headers.map(header => {
    const norm = getNormalizedField(header, objectType);
    const hasNorm = !!norm;
    const confidenceVal = hasNorm ? 0.95 : 0.0;
    const mappingReason = hasNorm ? `Matched keyword '${norm}' in column header` : "No automatic keyword match found";
    const statusVal = hasNorm ? 'suggested' : 'needs_review';

    let category = 'unknown';
    if (norm) {
      if (['first_name', 'last_name', 'full_name', 'email', 'phone', 'job_title', 'lifecycle_stage', 'lead_status', 'original_source', 'latest_source', 'created_at_source', 'last_activity_at_source', 'source_record_id'].includes(norm)) category = 'contact';
      else if (['company_name', 'domain', 'industry', 'company_type', 'size_estimate'].includes(norm)) category = 'company';
      else if (['opportunity_name', 'amount', 'pipeline', 'stage', 'close_date', 'product_interest', 'location_interest', 'lost_reason'].includes(norm)) category = 'opportunity';
      else if (['member_name', 'member_email', 'plan_name', 'membership_status', 'location', 'start_date', 'end_date', 'billing_status'].includes(norm)) category = 'office_rnd';
    }

    const sampleValues = [];
    for (const row of rows) {
      const val = String(row[header] || '').trim();
      if (val && !sampleValues.includes(val)) {
        sampleValues.push(val);
        if (sampleValues.length >= 3) break;
      }
    }

    return {
      sourceHeader: header,
      normalizedField: norm || 'ignore',
      confidence: confidenceVal,
      reason: mappingReason,
      status: statusVal,
      sampleValues,
      fieldCategory: category
    };
  });

  return {
    sourceSystem,
    objectType,
    confidence,
    reasons,
    keyFields,
    productClassification,
    mappings: mappingsList,
    hygiene: {
      missingEmail,
      missingPhone,
      missingCompany,
      missingOwner,
      missingProductOrLocation,
      possibleDuplicateEmails,
      warnings,
      basis: rows.length > 0 ? "all_rows" : "headers_only"
    },
    recommendations: recommendations.slice(0, 5)
  };
}
