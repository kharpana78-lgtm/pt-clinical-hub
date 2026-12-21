/**
 * Seams for optional modules.
 *
 * The hub ships alone, but the wider project keeps separate backend, AI and
 * security modules. They plug in here, behind these interfaces, so the UI
 * compiles and runs when a module is absent.
 */

export interface AccountState {
  signedIn: boolean
  email?: string
  plan?: string
}

export interface AccountProvider {
  getState(): Promise<AccountState>
  signOut(): Promise<void>
}

export interface SyncProvider {
  configured: boolean
  push(): Promise<{ ok: boolean; message?: string }>
  pull(): Promise<{ ok: boolean; message?: string }>
}

export interface RagHit {
  id: string
  title: string
  snippet: string
  sourceUrl?: string
  score: number
}

export interface RagProvider {
  search(query: string, limit?: number): Promise<RagHit[]>
}

export interface ClinicalTestRecord {
  id: string
  name: string
  sensitivity?: number
  specificity?: number
  likelihoodRatioPositive?: number
  likelihoodRatioNegative?: number
}

export interface ClinicalProvider {
  findTest(name: string): Promise<ClinicalTestRecord | null>
}

export interface LocalIndexProvider {
  build(): Promise<void>
  query(text: string, limit?: number): Promise<Array<{ id: string; title: string; text: string }>>
}

export interface IntegrationRegistry {
  account: AccountProvider | null
  sync: SyncProvider | null
  rag: RagProvider | null
  clinical: ClinicalProvider | null
  localIndex: LocalIndexProvider | null
}

export const integrations: IntegrationRegistry = {
  account: null,
  sync: null,
  rag: null,
  clinical: null,
  localIndex: null,
}

export function registerIntegration<K extends keyof IntegrationRegistry>(
  key: K,
  implementation: NonNullable<IntegrationRegistry[K]>,
): void {
  integrations[key] = implementation
}

export function hasIntegration<K extends keyof IntegrationRegistry>(key: K): boolean {
  return integrations[key] !== null
}
