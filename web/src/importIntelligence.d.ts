export interface ImportIntelligence {
  sourceSystem: "HubSpot" | "OfficeRnD" | "Unknown";
  objectType: "Contacts" | "Companies" | "Deals" | "Members" | "Memberships" | "Activities" | "Unknown";
  confidence: number;
  reasons: string[];
  keyFields: {
    email: boolean;
    name: boolean;
    phone: boolean;
    company: boolean;
    owner: boolean;
    source: boolean;
    statusOrStage: boolean;
    amount: boolean;
    dateOrActivity: boolean;
    location: boolean;
    productOrPlan: boolean;
  };
  productClassification: {
    privateOffice: number;
    coworkingMembership: number;
    virtualOffice: number;
    meetingRoom: number;
    eventSpace: number;
    teamSuite: number;
    unknown: number;
    basis: "all_rows" | "sample_rows" | "headers_only";
  };
  hygiene: {
    missingEmail?: number;
    missingPhone?: number;
    missingCompany?: number;
    missingOwner?: number;
    missingProductOrLocation?: number;
    possibleDuplicateEmails?: number;
    warnings: string[];
    basis: "all_rows" | "sample_rows" | "headers_only";
  };
  recommendations: Array<{
    title: string;
    priority: "high" | "medium" | "low";
    reason: string;
    suggestedNextStep: string;
  }>;
  mappings: Array<{
    sourceHeader: string;
    normalizedField: string;
    confidence: number;
    reason: string;
    status: "suggested" | "approved" | "ignored" | "needs_review";
    userOverrideField?: string;
    sampleValues?: string[];
    fieldCategory: "contact" | "company" | "opportunity" | "activity" | "office_rnd" | "unknown";
  }>;
}

export function generateImportIntelligence(
  headers: string[],
  rows: Array<Record<string, string>>
): ImportIntelligence;
