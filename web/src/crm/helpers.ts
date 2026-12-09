import { supabase } from '../supabaseClient'
import { MOCK_WORKSPACE_ID } from './constants'
import type { ProspectSignal } from './types'

export async function getApiAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (!supabase) return headers

  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  return headers
}

export function isSandboxWorkspace(workspaceId: string, demoMode: boolean) {
  return demoMode || workspaceId === MOCK_WORKSPACE_ID
}

export function isValidEmail(email: string) {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getCoworkingFitBreakdown(sig: ProspectSignal) {
  const breakdown: string[] = ["Base Score: +30 pts"];
  let score = 30;

  // Proximity
  const dist = sig.distanceMiles;
  if (dist !== undefined && dist !== null) {
    if (dist <= 2.0) {
      score += 25;
      breakdown.push("Proximity: +25 pts (under 2 miles)");
    } else if (dist <= 5.0) {
      score += 15;
      breakdown.push("Proximity: +15 pts (under 5 miles)");
    } else if (dist <= 10.0) {
      score += 5;
      breakdown.push("Proximity: +5 pts (under 10 miles)");
    } else {
      breakdown.push("Proximity: +0 pts (over 10 miles)");
    }
  } else {
    breakdown.push("Proximity: +15 pts (estimated scale)");
    score += 15;
  }

  // Industry
  const highFitIndustries = [
    'legal', 'accounting', 'insurance', 'real estate', 'recruiting', 
    'financial services', 'consulting', 'marketing', 'agency', 'startup', 
    'nonprofit', 'remote team', 'healthcare', 'professional services'
  ];
  const ind = sig.industry?.toLowerCase() || '';
  let industryMatched = false;
  for (const hf of highFitIndustries) {
    if (ind.includes(hf) || hf.includes(ind)) {
      score += 30;
      breakdown.push(`High-Fit Industry: +30 pts (${sig.industry})`);
      industryMatched = true;
      break;
    }
  }
  if (!industryMatched) {
    breakdown.push("Industry: +0 pts (Generic services)");
  }

  // Team Size
  const size = sig.employeeEstimate || 1;
  if (size >= 4 && size <= 10) {
    score += 20;
    breakdown.push("Team Alignment: +20 pts (perfect private office scale)");
  } else if (size >= 2 && size < 4) {
    score += 15;
    breakdown.push("Team Alignment: +15 pts (dedicated desk scale)");
  } else if (size > 10 && size <= 25) {
    score += 10;
    breakdown.push("Team Alignment: +10 pts (flex executive scale)");
  } else {
    score += 5;
    breakdown.push("Team Alignment: +5 pts (virtual office fit)");
  }

  // Intent
  const desc = sig.signalDescription?.toLowerCase() || '';
  const type = sig.signalType?.toLowerCase() || '';
  const isHighIntent = desc.includes('pricing') || desc.includes('pricing page') || desc.includes('office availability') || type.includes('website visitor');
  if (isHighIntent) {
    score += 25;
    breakdown.push("Intent Signals: +25 pts (high intent visits)");
  } else {
    score += 10;
    breakdown.push("Intent Signals: +10 pts (general registry/news)");
  }

  return {
    score: Math.min(score, 100),
    breakdown
  };
}
