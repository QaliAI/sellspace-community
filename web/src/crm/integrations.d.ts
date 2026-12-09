export type IntegrationStateId =
  | 'not_configured'
  | 'config_required'
  | 'configured_unverified'
  | 'connected_verified'
  | 'error'
  | 'demo_only'
  | 'available_csv'
  | 'coming_later'

export interface IntegrationStateMeta {
  label: string
  tone: 'muted' | 'warn' | 'info' | 'ok' | 'danger' | 'accent'
  description: string
}

export interface IntegrationDefinition {
  id: string
  name: string
  category: string
  kind: 'provider' | 'action' | 'native' | 'csv' | 'none'
  vaultKey?: string
  works: string
  alternative: string
  fees: string
  requires?: string
}

export const INTEGRATION_STATES: Record<IntegrationStateId, IntegrationStateMeta>
export const INTEGRATIONS: IntegrationDefinition[]
export function integrationState(
  integration: IntegrationDefinition,
  options?: { vault?: Record<string, boolean> | null; isSandbox?: boolean },
): IntegrationStateId
export function stateMeta(state: IntegrationStateId | string): IntegrationStateMeta
