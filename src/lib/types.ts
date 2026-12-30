export type RiskTier = 'Low' | 'Medium' | 'High' | 'Critical'
export type AssetStatus = 'Approved' | 'Under Review' | 'Quarantined' | 'Unregistered' | 'In Triage' | 'Blocked'
export type AssetType = 'Model' | 'Agent' | 'SaaS Copilot' | 'Plugin' | 'MCP Server'
export type DataClass = 'Public' | 'Internal' | 'Confidential' | 'Restricted'
export type Decision = 'ALLOW' | 'MASK' | 'BLOCK'
export type PolicyAction = 'BLOCK' | 'MASK' | 'ALERT'
export type Role = 'Analyst' | 'Engineer' | 'Admin' | 'Contractor'
export type IntakeStage = 'New Intake' | 'Security & Access Review' | 'Red Team Check' | 'Eval Gate' | 'Approved' | 'Rejected'
export type AlertStatus = 'Open' | 'Investigating' | 'Resolved' | 'Escalated'
export type Severity = 'Low' | 'Medium' | 'High' | 'Critical'

export interface AiAsset {
  id: string
  name: string
  type: AssetType
  owner: string
  status: AssetStatus
  riskTier: RiskTier
  provider: string
  mcpTools: string[]
  dataSources: string[]
  lastSeen: string
  isShadow: boolean
  endpoint?: string
  detectedVia?: string
  users?: number
  requests24h?: number
  dataClassification?: DataClass
}

export interface IntakeRequest {
  id: string
  title: string
  submitter: string
  purpose: string
  provider: string
  assetType: AssetType
  dataClassification: DataClass
  requestedScopes: string[]
  requestedMcps: string[]
  riskScore: number
  riskTier: RiskTier
  stage: IntakeStage
  notes: string[]
  createdAt: string
  sourceShadowId?: string
}

export type SpanName = 'User' | 'Gateway' | 'Guardrail' | 'Model' | 'MCP Tool' | 'Response'
export interface Span {
  name: SpanName
  label: string
  startMs: number
  durationMs: number
  status: 'ok' | 'warn' | 'error' | 'skipped'
  detail: string
}

export interface GatewayLog {
  traceId: string
  timestamp: string
  assetId: string
  userId: string
  role: Role
  promptSnippet: string
  decision: Decision
  flagged: boolean
  triggeredPolicy: string | null
  reason: string
  latencyMs: number
  tokens: { input: number; output: number }
  frameworkTags: string[]
  modelVersion: string
  policyVersion: string
  secretsScoped: string[]
  toolCall: string | null
  spans: Span[]
  source: 'live' | 'simulator' | 'seed'
}

export interface MisuseAlert {
  id: string
  severity: Severity
  title: string
  mitreTactic: string
  mitreTechnique: string
  owaspTag: string
  frameworkTags: string[]
  assetId: string
  status: AlertStatus
  recommendedAction: string
  playbook: string[]
  evidence: string
  detectedAt: string
  incidentId?: string
}

export interface Policy {
  id: string
  name: string
  description: string
  enabled: boolean
  action: PolicyAction
  category: 'Data Protection' | 'Prompt Security' | 'Agent & MCP Control' | 'Access' | 'Cost & Abuse' | 'Shadow AI'
  frameworkRef: string[]
}

export interface McpTool {
  id: string
  server: string
  access: 'read' | 'write'
  description: string
}
