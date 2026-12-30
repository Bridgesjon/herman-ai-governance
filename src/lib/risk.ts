import type { DataClass, RiskTier } from './types'

export const SCOPES: { id: string; label: string; weight: number }[] = [
  { id: 'read:docs', label: 'Read internal docs', weight: 3 },
  { id: 'read:code', label: 'Read source code', weight: 5 },
  { id: 'read:logs', label: 'Read security logs', weight: 5 },
  { id: 'read:crm', label: 'Read CRM records', weight: 8 },
  { id: 'read:warehouse', label: 'Query data warehouse', weight: 8 },
  { id: 'read:pii', label: 'Access PII', weight: 15 },
  { id: 'internet:browse', label: 'Browse the internet', weight: 8 },
  { id: 'write:tickets', label: 'Create/modify tickets', weight: 8 },
  { id: 'send:email', label: 'Send email / chat messages', weight: 10 },
  { id: 'write:code', label: 'Push code / open PRs', weight: 12 },
  { id: 'write:infra', label: 'Modify infrastructure', weight: 18 },
  { id: 'exec:shell', label: 'Execute shell commands', weight: 25 },
]

export const MCP_SERVERS = ['github', 'jira', 'confluence', 'slack', 'salesforce', 'snowflake', 'servicenow', 'google-drive', 'browser', 'filesystem']
const HIGH_RISK_MCP = ['filesystem', 'browser', 'salesforce', 'snowflake']

export const CLASS_WEIGHT: Record<DataClass, number> = { Public: 5, Internal: 15, Confidential: 28, Restricted: 42 }

export const PROVIDERS = ['Anthropic', 'OpenAI', 'Google', 'Azure OpenAI', 'AWS Bedrock', 'Self-hosted open-weight', 'Other / unvetted vendor']
const PROVIDER_WEIGHT: Record<string, number> = { 'Self-hosted open-weight': 4, 'Other / unvetted vendor': 12 }

export function tierFor(score: number): RiskTier {
  return score < 25 ? 'Low' : score < 50 ? 'Medium' : score < 75 ? 'High' : 'Critical'
}

export function scoreIntake(input: { dataClassification: DataClass; requestedScopes: string[]; requestedMcps: string[]; provider: string }) {
  const parts: { label: string; points: number }[] = []
  parts.push({ label: `Data classification: ${input.dataClassification}`, points: CLASS_WEIGHT[input.dataClassification] })
  for (const s of input.requestedScopes) {
    const def = SCOPES.find((x) => x.id === s)
    if (def) parts.push({ label: `Scope ${s}`, points: def.weight })
  }
  for (const m of input.requestedMcps) parts.push({ label: `MCP ${m}${HIGH_RISK_MCP.includes(m) ? ' (high-risk)' : ''}`, points: HIGH_RISK_MCP.includes(m) ? 8 : 3 })
  const pw = PROVIDER_WEIGHT[input.provider]
  if (pw) parts.push({ label: `Provider: ${input.provider}`, points: pw })
  const hasWrite = input.requestedScopes.some((s) => s.startsWith('write:') || s.startsWith('exec:') || s.startsWith('send:'))
  if (hasWrite && (input.dataClassification === 'Confidential' || input.dataClassification === 'Restricted'))
    parts.push({ label: 'Write actions on sensitive data', points: 8 })
  const score = Math.min(100, parts.reduce((a, p) => a + p.points, 0))
  return { score, tier: tierFor(score), parts }
}
