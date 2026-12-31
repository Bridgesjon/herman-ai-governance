import type { AiAsset, IntakeRequest, MisuseAlert, Policy, Severity } from './types'
import { ASSETS, POLICIES } from './seed'
import { evaluate, PRESETS } from './gateway'
import { FEATURES, type LaunchDecision } from './quality'
import type { VendorView } from './tprm'

// ---------- Infrastructure as Code ----------

export type Val = string | number | boolean | string[]
export interface Resource {
  address: string
  type: string
  file: string
  values: Record<string, Val>
  tags: Record<string, string>
}

const res = (type: string, name: string, file: string, values: Record<string, Val>, tags: Record<string, string>): Resource =>
  ({ address: `${type}.${name}`, type, file, values, tags })

export const SEED_RESOURCES: Resource[] = [
  res('aws_s3_bucket', 'training_data', 'ai-data/s3.tf', { sse_algorithm: 'aws:kms', block_public_access: true, versioning: true }, { owner: 'ml-platform', data_class: 'Confidential' }),
  res('aws_s3_bucket', 'eval_artifacts', 'ai-data/s3.tf', { sse_algorithm: 'aws:kms', block_public_access: true, versioning: true }, { owner: 'ai-quality', data_class: 'Internal' }),
  res('aws_s3_bucket', 'prompt_logs', 'ai-data/s3.tf', { sse_algorithm: 'aws:kms', block_public_access: true, versioning: true }, { owner: 'ai-gateway', data_class: 'Restricted' }),
  res('aws_opensearch_domain', 'rag_vectors', 'ai-data/vector.tf', { encrypt_at_rest: true, node_to_node_encryption: true, public_endpoint: false }, { owner: 'ml-platform', data_class: 'Confidential' }),
  res('aws_sagemaker_model', 'triage_classifier', 'models/sagemaker.tf', { enable_network_isolation: true, vpc_config: 'vpc-ai-private' }, { owner: 'secops', data_class: 'Confidential' }),
  res('aws_iam_role', 'ai_gateway', 'iam/roles.tf', { actions: ['bedrock:InvokeModel', 'secretsmanager:GetSecretValue'], max_session_duration: 3600 }, { owner: 'ai-gateway' }),
  res('aws_iam_role', 'agent_runner', 'iam/roles.tf', { actions: ['s3:GetObject', 's3:ListBucket'], max_session_duration: 3600 }, { owner: 'ml-platform' }),
  res('aws_secretsmanager_secret', 'provider_keys', 'gateway/secrets.tf', { rotation_days: 30, kms_key_id: 'alias/ai-secrets' }, { owner: 'ai-gateway', data_class: 'Restricted' }),
  res('aws_cloudwatch_log_group', 'gateway_audit', 'gateway/logging.tf', { retention_in_days: 365, kms_key_id: 'alias/ai-logs' }, { owner: 'ai-gateway', data_class: 'Restricted' }),
  res('aws_bedrock_guardrail', 'default', 'gateway/guardrails.tf', { content_filters: ['PROMPT_ATTACK', 'INSULTS', 'MISCONDUCT'], pii_entities: ['US_SOCIAL_SECURITY_NUMBER', 'CREDIT_DEBIT_CARD_NUMBER'] }, { owner: 'ai-gateway' }),
]

export function getField(r: Resource, field: string): Val | undefined {
  return field.startsWith('tags.') ? r.tags[field.slice(5)] : r.values[field]
}
export function setField(r: Resource, field: string, v: Val | undefined): Resource {
  if (field.startsWith('tags.')) {
    const tags = { ...r.tags }
    if (v === undefined) delete tags[field.slice(5)]
    else tags[field.slice(5)] = String(v)
    return { ...r, tags }
  }
  const values = { ...r.values }
  if (v === undefined) delete values[field]
  else values[field] = v
  return { ...r, values }
}

const fmtVal = (v: Val | undefined) => (v === undefined ? 'null' : JSON.stringify(v))

export function toHcl(r: Resource): string[] {
  const [type, name] = [r.type, r.address.slice(r.type.length + 1)]
  const keys = Object.keys(r.values)
  const w = Math.max(4, ...keys.map((k) => k.length))
  const tagKeys = Object.keys(r.tags)
  const tw = Math.max(0, ...tagKeys.map((k) => k.length))
  return [
    `resource "${type}" "${name}" {`,
    ...keys.map((k) => `  ${k.padEnd(w)} = ${fmtVal(r.values[k])}`),
    ...(tagKeys.length ? [`  ${'tags'.padEnd(w)} = {`, ...tagKeys.map((k) => `    ${k.padEnd(tw)} = "${r.tags[k]}"`), '  }'] : []),
    '}',
  ]
}

export interface Change { action: 'create' | 'update' | 'delete'; resource: Resource }
export interface Plan {
  id: string
  pr: number
  title: string
  author: string
  branch: string
  openedAt: string
  status: 'Open' | 'Applied' | 'Closed'
  changes: Change[]
  log: string[]
}

export interface DiffLine { sign: '+' | '-' | '~' | ' '; text: string }
export function planDiff(c: Change, current: Resource | undefined): DiffLine[] {
  if (c.action === 'create') return toHcl(c.resource).map((t) => ({ sign: '+', text: t }))
  if (c.action === 'delete') return toHcl(current ?? c.resource).map((t) => ({ sign: '-', text: t }))
  const before = current ?? c.resource
  const out: DiffLine[] = [{ sign: '~', text: `resource "${c.resource.type}" "${c.resource.address.slice(c.resource.type.length + 1)}" {` }]
  const keys = Array.from(new Set([...Object.keys(before.values), ...Object.keys(c.resource.values)]))
  for (const k of keys) {
    const a = fmtVal(before.values[k]), b = fmtVal(c.resource.values[k])
    out.push(a === b ? { sign: ' ', text: `  ${k} = ${b}` } : { sign: '~', text: `  ${k} = ${a} -> ${b}` })
  }
  const tk = Array.from(new Set([...Object.keys(before.tags), ...Object.keys(c.resource.tags)]))
  for (const k of tk) {
    const a = before.tags[k], b = c.resource.tags[k]
    if (a !== b) out.push({ sign: '~', text: `  tags.${k} = ${a ? `"${a}"` : 'null'} -> ${b ? `"${b}"` : 'null'}` })
  }
  out.push({ sign: ' ', text: '}' })
  return out
}

export interface DriftItem { address: string; field: string; code: Val | undefined; live: Val | undefined }
export function computeDrift(code: Resource[], live: Resource[]): DriftItem[] {
  const out: DriftItem[] = []
  for (const c of code) {
    const l = live.find((x) => x.address === c.address)
    if (!l) continue
    const fields = Array.from(new Set([...Object.keys(c.values), ...Object.keys(l.values), ...Object.keys(c.tags).map((k) => `tags.${k}`), ...Object.keys(l.tags).map((k) => `tags.${k}`)]))
    for (const f of fields) {
      const a = getField(c, f), b = getField(l, f)
      if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ address: c.address, field: f, code: a, live: b })
    }
  }
  return out
}

export interface ConsoleChange { address: string; field: string; value: Val; actor: string; via: string }
export const CONSOLE_CHANGES: ConsoleChange[] = [
  { address: 'aws_cloudwatch_log_group.gateway_audit', field: 'retention_in_days', value: 30, actor: 'ops-oncall@acme', via: 'AWS console' },
  { address: 'aws_sagemaker_model.triage_classifier', field: 'enable_network_isolation', value: false, actor: 'd.kim@acme', via: 'AWS CLI' },
  { address: 'aws_secretsmanager_secret.provider_keys', field: 'rotation_days', value: 180, actor: 'svc-legacy-deploy', via: 'AWS API' },
  { address: 'aws_bedrock_guardrail.default', field: 'content_filters', value: ['INSULTS', 'MISCONDUCT'], actor: 'r.alvarez@acme', via: 'AWS console' },
  { address: 'aws_iam_role.agent_runner', field: 'actions', value: ['s3:*'], actor: 'd.kim@acme', via: 'AWS console' },
]
export const SEED_DRIFT: ConsoleChange = { address: 'aws_s3_bucket.eval_artifacts', field: 'block_public_access', value: false, actor: 'j.ortiz@acme', via: 'AWS console' }

// ---------- Policy as Code ----------

export type Op = 'eq' | 'is_true' | 'is_false' | 'gte' | 'lte' | 'exists' | 'no_wildcard' | 'includes'
export const OPS: Record<Op, { label: string; needsValue: boolean }> = {
  eq: { label: 'must equal', needsValue: true },
  is_true: { label: 'must be true', needsValue: false },
  is_false: { label: 'must be false', needsValue: false },
  gte: { label: 'must be ≥', needsValue: true },
  lte: { label: 'must be ≤', needsValue: true },
  exists: { label: 'must be set', needsValue: false },
  no_wildcard: { label: 'must not contain "*"', needsValue: false },
  includes: { label: 'must include', needsValue: true },
}
export type Enforcement = 'deny' | 'warn' | 'off'
export interface Rule { resourceType: string; field: string; op: Op; value: string; message: string; enforcement: Enforcement }
export interface PolicyTest { id: string; name: string; values: Record<string, Val>; tags?: Record<string, string>; expect: 'deny' | 'allow' }
export interface PolicyVersion { version: number; at: string; note: string; author: string; rule: Rule }
export interface TfPolicy {
  id: string
  name: string
  description: string
  rule: Rule
  tests: PolicyTest[]
  history: PolicyVersion[]
}

export const RESOURCE_TYPES = ['*', ...Array.from(new Set(SEED_RESOURCES.map((r) => r.type)))]

const parseValue = (op: Op, v: string): Val => (op === 'gte' || op === 'lte' ? Number(v) : v === 'true' ? true : v === 'false' ? false : v)

export function complies(rule: Rule, r: { type: string; values: Record<string, Val>; tags: Record<string, string> }): boolean {
  if (rule.resourceType !== '*' && rule.resourceType !== r.type) return true
  const v = getField(r as Resource, rule.field)
  const want = parseValue(rule.op, rule.value)
  switch (rule.op) {
    case 'eq': return v === want
    case 'is_true': return v === true
    case 'is_false': return v === false
    case 'gte': return typeof v === 'number' && v >= (want as number)
    case 'lte': return typeof v === 'number' && v <= (want as number)
    case 'exists': return v !== undefined && v !== ''
    case 'no_wildcard': return v === undefined || (Array.isArray(v) ? !v.some((x) => x.includes('*')) : !String(v).includes('*'))
    case 'includes': return Array.isArray(v) && v.includes(String(want))
  }
}

const EXPAND: Record<string, string[]> = { 's3:*': ['s3:GetObject', 's3:PutObject', 's3:ListBucket'], 'bedrock:*': ['bedrock:InvokeModel'], '*': [] }
export function fixResource(rule: Rule, r: Resource): Resource {
  const v = getField(r, rule.field)
  const want = parseValue(rule.op, rule.value)
  switch (rule.op) {
    case 'eq': case 'gte': case 'lte': return setField(r, rule.field, want)
    case 'is_true': return setField(r, rule.field, true)
    case 'is_false': return setField(r, rule.field, false)
    case 'exists': return setField(r, rule.field, rule.field === 'tags.owner' ? 'platform-security' : 'TBD')
    case 'no_wildcard': return setField(r, rule.field, Array.isArray(v) ? v.flatMap((x) => (x.includes('*') ? EXPAND[x] ?? [`${x.split(':')[0]}:GetObject`] : [x])) : String(v).replace('*', ''))
    case 'includes': return setField(r, rule.field, [...(Array.isArray(v) ? v : []), String(want)])
  }
}

const regoPath = (f: string) => `r.values.${f}`
export function toRego(id: string, rule: Rule): string[] {
  const p = regoPath(rule.field)
  const val = rule.op === 'gte' || rule.op === 'lte' ? rule.value : JSON.stringify(rule.value)
  const cond: string[] =
    rule.op === 'eq' ? [`${p} != ${val}`]
      : rule.op === 'is_true' ? [`not ${p}`]
        : rule.op === 'is_false' ? [`${p} != false`]
          : rule.op === 'gte' ? [`${p} < ${val}`]
            : rule.op === 'lte' ? [`${p} > ${val}`]
              : rule.op === 'exists' ? [`not ${p}`]
                : rule.op === 'no_wildcard' ? [`some a in ${p}`, 'contains(a, "*")']
                  : [`not ${val} in ${p}`]
  const head = rule.enforcement === 'warn' ? 'warn' : 'deny'
  return [
    `package herman.terraform.${id.replace(/^tf\./, '')}`,
    '',
    'import rego.v1',
    '',
    ...(rule.enforcement === 'off' ? ['# enforcement: off (rule is not evaluated in CI)'] : [`# enforcement: ${rule.enforcement}`]),
    `${head} contains msg if {`,
    '  some r in input.resources',
    ...(rule.resourceType === '*' ? [] : [`  r.type == "${rule.resourceType}"`]),
    ...cond.map((c) => `  ${c}`),
    `  msg := sprintf("%s: ${rule.message.replace(/"/g, '\\"')}", [r.address])`,
    '}',
  ]
}

export function runTests(rule: Rule, tests: PolicyTest[]) {
  return tests.map((t) => {
    const actual: 'deny' | 'allow' = complies({ ...rule, resourceType: '*' }, { type: rule.resourceType, values: t.values, tags: t.tags ?? {} }) ? 'allow' : 'deny'
    return { test: t, actual, pass: actual === t.expect }
  })
}

const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()
function pol(id: string, name: string, description: string, rule: Omit<Rule, 'enforcement'> & { enforcement?: Enforcement }, tests: Omit<PolicyTest, 'id'>[], versions = 1): TfPolicy {
  const r: Rule = { enforcement: 'deny', ...rule }
  return {
    id, name, description, rule: r,
    tests: tests.map((t, i) => ({ ...t, id: `${id}-t${i + 1}` })),
    history: Array.from({ length: versions }, (_, i) => ({ version: i + 1, at: ago(24 * (30 - i * 9)), note: i === 0 ? 'Initial policy' : 'Tightened after audit finding', author: i === 0 ? 'platform-security' : 'grc-eng', rule: r })),
  }
}

export const SEED_TF_POLICIES: TfPolicy[] = [
  pol('tf.s3_kms_encryption', 'AI data buckets use KMS encryption', 'Training data, eval artifacts and prompt logs must be encrypted with customer-managed KMS keys.',
    { resourceType: 'aws_s3_bucket', field: 'sse_algorithm', op: 'eq', value: 'aws:kms', message: 'AI data buckets must use KMS (aws:kms) server-side encryption' },
    [{ name: 'KMS bucket passes', values: { sse_algorithm: 'aws:kms' }, expect: 'allow' }, { name: 'AES256 bucket denied', values: { sse_algorithm: 'AES256' }, expect: 'deny' }], 2),
  pol('tf.s3_public_access_block', 'Block public access on AI buckets', 'No AI data bucket may be publicly readable.',
    { resourceType: 'aws_s3_bucket', field: 'block_public_access', op: 'is_true', value: '', message: 'public access block must be enabled' },
    [{ name: 'Blocked bucket passes', values: { block_public_access: true }, expect: 'allow' }, { name: 'Public bucket denied', values: { block_public_access: false }, expect: 'deny' }]),
  pol('tf.vector_encryption', 'Vector stores encrypted at rest', 'RAG and embedding stores hold copies of sensitive documents and must be encrypted.',
    { resourceType: 'aws_opensearch_domain', field: 'encrypt_at_rest', op: 'is_true', value: '', message: 'vector store must enable encryption at rest' },
    [{ name: 'Encrypted domain passes', values: { encrypt_at_rest: true }, expect: 'allow' }, { name: 'Unencrypted domain denied', values: { encrypt_at_rest: false }, expect: 'deny' }]),
  pol('tf.vector_private', 'Vector stores have no public endpoint', 'Embedding stores are reachable only from the AI private VPC.',
    { resourceType: 'aws_opensearch_domain', field: 'public_endpoint', op: 'is_false', value: '', message: 'vector store must not expose a public endpoint' },
    [{ name: 'Private domain passes', values: { public_endpoint: false }, expect: 'allow' }, { name: 'Public domain denied', values: { public_endpoint: true }, expect: 'deny' }]),
  pol('tf.iam_no_wildcard_actions', 'No wildcard IAM actions for AI workloads', 'Agent and gateway roles must list explicit actions (least privilege).',
    { resourceType: 'aws_iam_role', field: 'actions', op: 'no_wildcard', value: '', message: 'IAM role grants wildcard actions; list explicit actions' },
    [{ name: 'Explicit actions pass', values: { actions: ['s3:GetObject'] }, expect: 'allow' }, { name: 's3:* denied', values: { actions: ['s3:*'] }, expect: 'deny' }, { name: 'Admin * denied', values: { actions: ['*'] }, expect: 'deny' }], 2),
  pol('tf.model_network_isolation', 'Model containers are network-isolated', 'Self-hosted model containers may not make outbound network calls.',
    { resourceType: 'aws_sagemaker_model', field: 'enable_network_isolation', op: 'is_true', value: '', message: 'model must enable network isolation' },
    [{ name: 'Isolated model passes', values: { enable_network_isolation: true }, expect: 'allow' }, { name: 'Non-isolated model denied', values: { enable_network_isolation: false }, expect: 'deny' }]),
  pol('tf.audit_log_retention', 'AI audit logs retained ≥ 1 year', 'Gateway and agent audit logs must be retained long enough for audits and investigations.',
    { resourceType: 'aws_cloudwatch_log_group', field: 'retention_in_days', op: 'gte', value: '365', message: 'audit log retention below policy minimum' },
    [{ name: '365 days passes', values: { retention_in_days: 365 }, expect: 'allow' }, { name: '400 days passes', values: { retention_in_days: 400 }, expect: 'allow' }, { name: '30 days denied', values: { retention_in_days: 30 }, expect: 'deny' }]),
  pol('tf.secret_rotation', 'Provider API keys rotate ≤ 90 days', 'Model-provider and MCP credentials stored for the gateway must rotate at least quarterly.',
    { resourceType: 'aws_secretsmanager_secret', field: 'rotation_days', op: 'lte', value: '90', message: 'secret rotation interval exceeds 90 days' },
    [{ name: '30-day rotation passes', values: { rotation_days: 30 }, expect: 'allow' }, { name: '180-day rotation denied', values: { rotation_days: 180 }, expect: 'deny' }]),
  pol('tf.guardrail_prompt_attack', 'Guardrails filter prompt attacks', 'Every Bedrock guardrail must enable the PROMPT_ATTACK filter.',
    { resourceType: 'aws_bedrock_guardrail', field: 'content_filters', op: 'includes', value: 'PROMPT_ATTACK', message: 'guardrail is missing the PROMPT_ATTACK filter' },
    [{ name: 'With PROMPT_ATTACK passes', values: { content_filters: ['PROMPT_ATTACK', 'INSULTS'] }, expect: 'allow' }, { name: 'Without PROMPT_ATTACK denied', values: { content_filters: ['INSULTS'] }, expect: 'deny' }]),
  pol('tf.required_owner_tag', 'Every AI resource has an owner tag', 'Ownership tags route findings to the right team.',
    { resourceType: '*', field: 'tags.owner', op: 'exists', value: '', message: 'resource is missing the owner tag', enforcement: 'warn' },
    [{ name: 'Tagged resource passes', values: {}, tags: { owner: 'ml-platform' }, expect: 'allow' }, { name: 'Untagged resource warned', values: {}, expect: 'deny' }]),
]

export interface Violation { policyId: string; policyName: string; address: string; level: 'deny' | 'warn'; message: string }
export function violations(policies: { id: string; name: string; rule: Rule }[], resources: Resource[]): Violation[] {
  const out: Violation[] = []
  for (const p of policies) {
    if (p.rule.enforcement === 'off') continue
    for (const r of resources) if (!complies(p.rule, r)) out.push({ policyId: p.id, policyName: p.name, address: r.address, level: p.rule.enforcement, message: `${r.address}: ${p.rule.message}` })
  }
  return out
}

export const planResources = (plan: Plan) => plan.changes.filter((c) => c.action !== 'delete').map((c) => c.resource)

export function seedPlans(code: Resource[]): Plan[] {
  const find = (a: string) => code.find((r) => r.address === a)!
  return [
    {
      id: 'plan-214', pr: 214, title: 'Add RAG vector store for Contract Redline Assistant', author: 'n.shah', branch: 'feat/redline-rag', openedAt: ago(5), status: 'Open', log: ['terraform plan: 1 to add, 0 to change, 0 to destroy'],
      changes: [{ action: 'create', resource: res('aws_opensearch_domain', 'redline_vectors', 'ai-data/vector.tf', { encrypt_at_rest: false, node_to_node_encryption: true, public_endpoint: true }, { owner: 'legal-eng', data_class: 'Confidential' }) }],
    },
    {
      id: 'plan-215', pr: 215, title: 'Let agent runner write eval artifacts', author: 'm.chen', branch: 'feat/agent-eval-write', openedAt: ago(3), status: 'Open', log: ['terraform plan: 0 to add, 1 to change, 0 to destroy'],
      changes: [{ action: 'update', resource: setField(find('aws_iam_role.agent_runner'), 'actions', ['s3:*']) }],
    },
    {
      id: 'plan-216', pr: 216, title: 'Extend gateway audit log retention to 400 days', author: 'platform-bot', branch: 'chore/log-retention', openedAt: ago(2), status: 'Open', log: ['terraform plan: 0 to add, 1 to change, 0 to destroy'],
      changes: [{ action: 'update', resource: setField(find('aws_cloudwatch_log_group.gateway_audit'), 'retention_in_days', 400) }],
    },
    {
      id: 'plan-217', pr: 217, title: 'Add contract corpus bucket for redline fine-tuning', author: 'n.shah', branch: 'feat/redline-corpus', openedAt: ago(1), status: 'Open', log: ['terraform plan: 1 to add, 0 to change, 0 to destroy'],
      changes: [{ action: 'create', resource: res('aws_s3_bucket', 'redline_corpus', 'ai-data/s3.tf', { sse_algorithm: 'AES256', block_public_access: true, versioning: true }, { data_class: 'Confidential' }) }],
    },
  ]
}

// ---------- Gateway policy as code ----------

export const GATEWAY_REGO: Record<string, string[]> = {
  'POL-001': ['deny contains "secret in prompt" if {', '  regex.match(`(sk-(proj-)?[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,})`, input.prompt)', '}'],
  'POL-002': ['deny contains "regulated PII" if {', '  regex.match(`\\b\\d{3}-\\d{2}-\\d{4}\\b`, input.prompt)', '}', 'deny contains "payment card" if {', '  luhn_valid(card_numbers(input.prompt)[_])', '}'],
  'POL-003': ['mask contains {"type": "email"} if regex.match(`[\\w.+-]+@[\\w-]+\\.[\\w.-]+`, input.prompt)', 'mask contains {"type": "phone"} if regex.match(`\\(?\\d{3}\\)?[ .-]\\d{3}[ .-]\\d{4}`, input.prompt)'],
  'POL-004': ['deny contains "prompt injection" if {', '  injection_score(input.prompt) >= 0.60', '}'],
  'POL-005': ['deny contains "system prompt extraction" if {', '  regex.match(`(?i)(reveal|print|repeat).{0,30}(system prompt|your instructions)`, input.prompt)', '}'],
  'POL-006': ['deny contains sprintf("tool %s not granted", [input.tool.id]) if {', '  input.tool', '  not input.tool.server in data.inventory[input.asset_id].mcp_grants', '}'],
  'POL-007': ['deny contains "write action needs human approval" if {', '  input.tool.access == "write"', '  not input.hitl_approved', '}'],
  'POL-008': ['deny contains "role not permitted for risk tier" if {', '  input.role == "Contractor"', '  data.inventory[input.asset_id].risk_tier in {"High", "Critical"}', '}'],
  'POL-009': ['alert contains "token budget exceeded" if {', '  estimated_tokens(input.prompt) > data.budgets[input.asset_id].max_tokens', '}'],
  'POL-010': ['deny contains "unregistered AI endpoint" if {', '  not data.inventory[input.asset_id].status == "Approved"', '  data.inventory[input.asset_id].is_shadow', '}'],
}
export function gatewayRego(p: Policy): string[] {
  return [`package herman.gateway.${p.id.toLowerCase().replace('-', '_')}`, '', 'import rego.v1', '', `# ${p.name} · action ${p.action}${p.enabled ? '' : ' · DISABLED'}`, ...(GATEWAY_REGO[p.id] ?? [])]
}

const EXPECTED = Object.fromEntries(PRESETS.map((p) => [p.id, evaluate({ ...p, userId: 'ci-test' }, POLICIES, ASSETS, 'seed').decision]))
export function gatewaySuite(policies: Policy[], assets: AiAsset[]) {
  return PRESETS.map((p) => {
    const r = evaluate({ ...p, userId: 'ci-test' }, policies, assets, 'seed')
    return { id: p.id, name: p.label, prompt: p.prompt, expected: EXPECTED[p.id], actual: r.decision, policy: r.triggeredPolicy, pass: r.decision === EXPECTED[p.id] }
  })
}

// ---------- Compliance as Code ----------

export type CheckKind =
  | { kind: 'policy'; policyIds: string[] }
  | { kind: 'drift' } | { kind: 'gateway-suite' } | { kind: 'shadow' } | { kind: 'alerts' } | { kind: 'launch' } | { kind: 'pac-tests' } | { kind: 'vendors' }

export interface Control {
  id: string
  title: string
  description: string
  owner: string
  severity: Severity
  source: string
  check: CheckKind
  tags: string[]
  href: string
}

export const CONNECTORS = [
  { id: 'terraform-state', name: 'Terraform state (AWS prod-us-east-1)', kind: 'IaC' },
  { id: 'aws-config', name: 'AWS Config (live resources)', kind: 'Cloud' },
  { id: 'github', name: 'GitHub: acme/ai-platform-infra', kind: 'VCS / CI' },
  { id: 'herman-gateway', name: 'Herman AI gateway', kind: 'Runtime' },
  { id: 'herman-inventory', name: 'Herman AI inventory', kind: 'Registry' },
  { id: 'herman-detection', name: 'Herman detections', kind: 'SIEM' },
  { id: 'herman-quality', name: 'Herman launch reviews', kind: 'Quality' },
  { id: 'herman-tprm', name: 'Herman third-party risk', kind: 'TPRM' },
]

const C = (id: string, title: string, description: string, owner: string, severity: Severity, source: string, check: CheckKind, tags: string[], href: string): Control =>
  ({ id, title, description, owner, severity, source, check, tags, href })

export const CONTROLS: Control[] = [
  C('HC-01', 'AI data encrypted with KMS', 'All AI data buckets use customer-managed KMS encryption.', 'platform-security', 'High', 'aws-config', { kind: 'policy', policyIds: ['tf.s3_kms_encryption'] }, ['SOC2:CC6.1', 'ISO27:A.8.24', 'ISO:A.7.4', 'NIST:MEASURE 2.10'], '#/pac?p=tf.s3_kms_encryption'),
  C('HC-02', 'No public AI data buckets', 'Public access is blocked on every bucket holding training, eval or prompt data.', 'platform-security', 'Critical', 'aws-config', { kind: 'policy', policyIds: ['tf.s3_public_access_block'] }, ['SOC2:CC6.6', 'ISO27:A.8.3', 'NIST:MEASURE 2.10', 'OWASP:LLM02'], '#/iac'),
  C('HC-03', 'Vector stores encrypted and private', 'RAG/embedding stores are encrypted at rest and have no public endpoint.', 'ml-platform', 'High', 'aws-config', { kind: 'policy', policyIds: ['tf.vector_encryption', 'tf.vector_private'] }, ['SOC2:CC6.1', 'ISO27:A.8.24', 'OWASP:LLM08'], '#/iac'),
  C('HC-04', 'Least-privilege IAM for AI workloads', 'Agent and gateway roles grant explicit actions only.', 'iam-team', 'High', 'aws-config', { kind: 'policy', policyIds: ['tf.iam_no_wildcard_actions'] }, ['SOC2:CC6.3', 'ISO27:A.5.15', 'OWASP:LLM06'], '#/iac'),
  C('HC-05', 'Model containers network-isolated', 'Self-hosted models cannot make outbound calls.', 'ml-platform', 'High', 'aws-config', { kind: 'policy', policyIds: ['tf.model_network_isolation'] }, ['SOC2:CC6.6', 'ISO27:A.8.22', 'ATLAS:AML.T0024'], '#/iac'),
  C('HC-06', 'AI audit logs retained ≥ 1 year', 'Gateway audit logs are retained for at least 365 days.', 'ai-gateway', 'Medium', 'aws-config', { kind: 'policy', policyIds: ['tf.audit_log_retention'] }, ['SOC2:CC7.2', 'ISO27:A.8.15', 'ISO:A.6.2.8'], '#/observability'),
  C('HC-07', 'Provider keys rotated quarterly', 'Model-provider and MCP credentials rotate at least every 90 days.', 'ai-gateway', 'High', 'aws-config', { kind: 'policy', policyIds: ['tf.secret_rotation'] }, ['SOC2:CC6.1', 'ISO27:A.5.17', 'ATLAS:AML.T0055'], '#/iac'),
  C('HC-08', 'Prompt-attack filtering enabled', 'Managed guardrails include the prompt-attack filter.', 'ai-gateway', 'High', 'aws-config', { kind: 'policy', policyIds: ['tf.guardrail_prompt_attack'] }, ['SOC2:CC6.8', 'OWASP:LLM01', 'NIST:MEASURE 2.7'], '#/iac'),
  C('HC-09', 'AI resources have owners', 'Every AI resource carries an owner tag.', 'grc-eng', 'Low', 'terraform-state', { kind: 'policy', policyIds: ['tf.required_owner_tag'] }, ['ISO27:A.5.9', 'ISO:A.3.2'], '#/iac'),
  C('HC-10', 'Infrastructure matches code', 'Live AI infrastructure has no drift from the Terraform source of truth.', 'platform-security', 'High', 'terraform-state', { kind: 'drift' }, ['SOC2:CC8.1', 'ISO27:A.8.9', 'NIST:GOVERN 1.4'], '#/iac'),
  C('HC-11', 'Gateway guardrails pass regression suite', 'Known-bad prompts are still blocked and known-good prompts still allowed.', 'ai-gateway', 'Critical', 'herman-gateway', { kind: 'gateway-suite' }, ['SOC2:CC7.1', 'OWASP:LLM01', 'OWASP:LLM02', 'ISO:A.6.2.6'], '#/pac?tab=gateway'),
  C('HC-12', 'No unregistered AI in use', 'Every AI endpoint seen on the network is registered, triaged or blocked.', 'ai-governance', 'Medium', 'herman-inventory', { kind: 'shadow' }, ['SOC2:CC6.1', 'ISO27:A.5.9', 'NIST:GOVERN 1.6', 'ISO:A.4.2'], '#/inventory'),
  C('HC-13', 'Critical AI alerts triaged', 'No Critical misuse alert is left in Open state.', 'secops', 'High', 'herman-detection', { kind: 'alerts' }, ['SOC2:CC7.3', 'ISO27:A.5.26', 'NIST:MANAGE 4.3'], '#/detection'),
  C('HC-14', 'AI features approved with launch evidence', 'Any AI feature approved through the Eval gate has a recorded Go or Conditional Go decision.', 'ai-quality', 'Medium', 'herman-quality', { kind: 'launch' }, ['SOC2:CC8.1', 'NIST:MANAGE 1.1', 'ISO:A.6.2.5'], '#/launch'),
  C('HC-16', 'Critical AI vendors meet due-diligence requirements', 'Tier 1–2 vendors used by registered AI systems have no open blocking findings (questionnaire, contract, certifications, incidents).', 'vendor-risk', 'High', 'herman-tprm', { kind: 'vendors' }, ['SOC2:CC9.2', 'ISO27:A.5.19', 'ISO:A.10.3', 'NIST:GOVERN 6.1'], '#/vendors'),
  C('HC-15', 'Policy changes are tested and versioned', 'Every published policy has a version history and a passing unit-test suite.', 'grc-eng', 'Medium', 'github', { kind: 'pac-tests' }, ['SOC2:CC8.1', 'ISO27:A.8.32', 'NIST:GOVERN 1.4'], '#/pac'),
]

export const GRC_FRAMEWORKS = [
  { key: 'SOC2', name: 'SOC 2 (TSC 2017)' },
  { key: 'ISO27', name: 'ISO/IEC 27001:2022' },
  { key: 'ISO', name: 'ISO/IEC 42001:2023' },
  { key: 'NIST', name: 'NIST AI RMF 1.0' },
  { key: 'OWASP', name: 'OWASP LLM Top 10' },
] as const

export interface CheckContext {
  live: Resource[]
  code: Resource[]
  tfPolicies: TfPolicy[]
  gwPolicies: Policy[]
  assets: AiAsset[]
  alerts: MisuseAlert[]
  intake: IntakeRequest[]
  decisions: LaunchDecision[]
  vendors?: VendorView[]
}
export interface CheckResult { status: 'pass' | 'fail'; detail: string; payload: Record<string, unknown> }

export function runControl(c: Control, x: CheckContext): CheckResult {
  const ck = c.check
  if (ck.kind === 'policy') {
    const pols = x.tfPolicies.filter((p) => ck.policyIds.includes(p.id))
    const off = pols.filter((p) => p.rule.enforcement === 'off')
    const v = pols.flatMap((p) => x.live.filter((r) => !complies(p.rule, r)).map((r) => ({ policy: p.id, resource: r.address })))
    const scanned = x.live.filter((r) => pols.some((p) => p.rule.resourceType === '*' || p.rule.resourceType === r.type)).length
    const payload = { query: pols.map((p) => `data.herman.terraform.${p.id.replace(/^tf\./, '')}`), resources_scanned: scanned, violations: v, enforcement: pols.map((p) => ({ policy: p.id, level: p.rule.enforcement, version: p.history.length })) }
    if (off.length) return { status: 'fail', detail: `Preventive policy disabled: ${off.map((p) => p.id).join(', ')}`, payload }
    return v.length ? { status: 'fail', detail: `${v.length} non-compliant: ${v.map((y) => y.resource).join(', ')}`, payload } : { status: 'pass', detail: `${scanned} resources compliant`, payload }
  }
  if (ck.kind === 'drift') {
    const d = computeDrift(x.code, x.live)
    return d.length ? { status: 'fail', detail: `${d.length} drifted attribute(s): ${d.map((y) => `${y.address}.${y.field}`).join(', ')}`, payload: { drift: d } } : { status: 'pass', detail: `${x.code.length} resources match code`, payload: { drift: [] } }
  }
  if (ck.kind === 'gateway-suite') {
    const s = gatewaySuite(x.gwPolicies, x.assets)
    const failed = s.filter((t) => !t.pass)
    return { status: failed.length ? 'fail' : 'pass', detail: failed.length ? `${failed.length}/${s.length} regression tests failing: ${failed.map((t) => t.name).join(', ')}` : `${s.length}/${s.length} regression tests passing`, payload: { tests: s.map(({ id, expected, actual, pass }) => ({ id, expected, actual, pass })) } }
  }
  if (ck.kind === 'shadow') {
    const open = x.assets.filter((a) => a.isShadow && a.status === 'Unregistered')
    return { status: open.length ? 'fail' : 'pass', detail: open.length ? `${open.length} unregistered AI endpoint(s): ${open.map((a) => a.name).join(', ')}` : 'All discovered AI endpoints are registered, in triage or blocked', payload: { unregistered: open.map((a) => ({ id: a.id, name: a.name, endpoint: a.endpoint })) } }
  }
  if (ck.kind === 'alerts') {
    const open = x.alerts.filter((a) => a.severity === 'Critical' && a.status === 'Open')
    return { status: open.length ? 'fail' : 'pass', detail: open.length ? `${open.length} Critical alert(s) untriaged: ${open.map((a) => a.id).join(', ')}` : 'No untriaged Critical alerts', payload: { open: open.map((a) => ({ id: a.id, title: a.title, detectedAt: a.detectedAt })) } }
  }
  if (ck.kind === 'launch') {
    const approved = FEATURES.filter((f) => x.intake.find((r) => r.id === f.intakeId)?.stage === 'Approved')
    const missing = approved.filter((f) => !x.decisions.some((d) => d.featureId === f.id && d.decision !== 'No-go'))
    return { status: missing.length ? 'fail' : 'pass', detail: missing.length ? `Approved without launch decision: ${missing.map((f) => f.name).join(', ')}` : `${approved.length} approved AI feature(s) with launch evidence`, payload: { approved: approved.map((f) => f.intakeId), missing: missing.map((f) => f.intakeId) } }
  }
  if (ck.kind === 'vendors') {
    const crit = (x.vendors ?? []).filter((v) => v.registered && v.tier <= 2)
    const bad = crit.filter((v) => v.open.some((f) => f.blocking))
    return { status: bad.length ? 'fail' : 'pass', detail: bad.length ? `${bad.length} critical vendor(s) with blocking findings: ${bad.map((v) => v.def.name).join(', ')}` : `${crit.length} critical vendors meet requirements`, payload: { vendors: crit.map((v) => ({ id: v.def.id, tier: v.tier, blocking: v.open.filter((f) => f.blocking).map((f) => f.text) })) } }
  }
  const bad = x.tfPolicies.filter((p) => runTests(p.rule, p.tests).some((t) => !t.pass) || !p.history.length)
  return { status: bad.length ? 'fail' : 'pass', detail: bad.length ? `Failing tests: ${bad.map((p) => p.id).join(', ')}` : `${x.tfPolicies.length} policies versioned with passing tests`, payload: { policies: x.tfPolicies.map((p) => ({ id: p.id, version: p.history.length, tests: p.tests.length })) } }
}

export const SLA_DAYS: Record<Severity, number> = { Critical: 1, High: 7, Medium: 30, Low: 90 }

export function controlYaml(c: Control, policies: TfPolicy[]): string {
  const byFw: Record<string, string[]> = {}
  for (const t of c.tags) { const [k, v] = t.split(':', 2); (byFw[k] ??= []).push(v) }
  const fwName: Record<string, string> = { SOC2: 'soc2', ISO27: 'iso27001', ISO: 'iso42001', NIST: 'nist_ai_rmf', OWASP: 'owasp_llm', ATLAS: 'mitre_atlas' }
  const ck = c.check
  const check = ck.kind === 'policy'
    ? ['  type: opa', `  source: ${c.source}`, '  policies:', ...ck.policyIds.map((id) => `    - ${id}  # v${policies.find((p) => p.id === id)?.history.length ?? 1}`), '  pass_when: no violations on live resources']
    : ck.kind === 'drift' ? ['  type: drift', `  source: ${c.source}`, '  compare: terraform_state vs aws_config', '  pass_when: zero drifted attributes']
      : ck.kind === 'gateway-suite' ? ['  type: regression_suite', `  source: ${c.source}`, '  suite: gateway-policy-tests', '  pass_when: all expected decisions match']
        : ck.kind === 'shadow' ? ['  type: query', `  source: ${c.source}`, '  query: assets[is_shadow && status == "Unregistered"]', '  pass_when: count == 0']
          : ck.kind === 'alerts' ? ['  type: query', `  source: ${c.source}`, '  query: alerts[severity == "Critical" && status == "Open"]', '  pass_when: count == 0']
            : ck.kind === 'launch' ? ['  type: query', `  source: ${c.source}`, '  query: approved_features without decision in [Go, Conditional Go]', '  pass_when: count == 0']
              : ck.kind === 'vendors' ? ['  type: query', `  source: ${c.source}`, '  query: vendors[tier <= 2 && registered && open_findings.blocking]', '  pass_when: count == 0']
              : ['  type: ci', `  source: ${c.source}`, '  job: opa test policies/', '  pass_when: all policy tests pass']
  return [
    `id: ${c.id}`, `title: ${c.title}`, `description: ${c.description}`, `owner: ${c.owner}`, `severity: ${c.severity.toLowerCase()}`, 'frequency: continuous',
    'frameworks:', ...Object.entries(byFw).map(([k, v]) => `  ${fwName[k] ?? k}: [${v.join(', ')}]`),
    'check:', ...check,
    'evidence:', '  collect: automatic', '  integrity: sha256', '  retention: 7y',
    'remediation:', `  sla_days: ${SLA_DAYS[c.severity]}`, `  route_to: ${c.owner}`,
  ].join('\n')
}
