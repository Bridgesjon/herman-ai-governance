import type { AiAsset, DataClass, Severity } from './types'
import { DEFAULT_RESPONSE, assess, fmtA, type Answer, type AssessmentResult, type Profile } from './assessment'

export type { Answer }

export type VendorCategory = 'Model provider' | 'Cloud AI platform' | 'SaaS AI' | 'Developer tools' | 'Labeling vendor'
export type DdqStatus = 'Not sent' | 'Sent' | 'In progress' | 'Received' | 'Reviewed'
export interface Cert { name: string; expires: string }
export interface Contract { dpa: boolean; noTraining: boolean; aiAddendum: boolean; breachHours: number | null }
export interface VendorState { ddq: DdqStatus; answers?: Record<string, Answer>; sentAt?: string; assessedAt?: string; certs: Cert[]; contract: Contract; subprocessors: string[] }
export interface VendorDef { id: string; name: string; category: VendorCategory; services: string; matches: string[]; labelingId?: string; fictional?: boolean; defaults: VendorState; response: Record<string, Answer> }
export interface VendorEvent { id: string; vendorId: string; at: string; type: 'Security incident' | 'Certification lapsed' | 'Certification renewed' | 'Model change' | 'Subprocessor added'; severity: Severity; text: string; status: 'Open' | 'Reviewed' }

const day = 86400_000
const iso = (d: number) => new Date(Date.now() + d * day).toISOString()
const date = (d: number) => iso(d).slice(0, 10)
const GOOD: Record<string, Answer> = DEFAULT_RESPONSE
const full: Contract = { dpa: true, noTraining: true, aiAddendum: true, breachHours: 72 }
const none: Contract = { dpa: false, noTraining: false, aiAddendum: false, breachHours: null }
const ATLAS: Record<string, Answer> = { ...GOOD, train: true, optout: false, isolation: false, retention: 180, zdr: false, breach: 120, breachContract: true, subproc: false, subprocNda: false, aims: false, offshore: true, offshoreControls: false, vdi: false, incidents12: true, incidentRca: false }
const reviewed = (daysAgo: number, answers: Record<string, Answer>) => ({ ddq: 'Reviewed' as DdqStatus, answers, assessedAt: iso(-daysAgo), sentAt: iso(-daysAgo - 20) })

export const VENDOR_DEFS: VendorDef[] = [
  { id: 'VEN-01', name: 'Anthropic', category: 'Model provider', services: 'Claude models via API for agents and assistants', matches: ['Anthropic'], response: GOOD,
    defaults: { ...reviewed(120, GOOD), certs: [{ name: 'SOC 2 Type II', expires: date(200) }, { name: 'ISO/IEC 42001', expires: date(300) }], contract: full, subprocessors: ['Google Cloud', 'AWS'] } },
  { id: 'VEN-02', name: 'OpenAI', category: 'Model provider', services: 'GPT models via API; consumer ChatGPT seen in shadow AI', matches: ['OpenAI'], response: { ...GOOD, aims: false, modelNotice: 90 },
    defaults: { ...reviewed(300, { ...GOOD, aims: false, modelNotice: 90 }), certs: [{ name: 'SOC 2 Type II', expires: date(45) }], contract: { ...full, aiAddendum: false }, subprocessors: ['Microsoft Azure', 'Snowflake'] } },
  { id: 'VEN-03', name: 'Google', category: 'Model provider', services: 'Gemini models and Vertex AI', matches: ['Google'], response: GOOD,
    defaults: { ...reviewed(200, GOOD), certs: [{ name: 'SOC 2 Type II', expires: date(150) }, { name: 'ISO/IEC 42001', expires: date(250) }], contract: full, subprocessors: ['Google Cloud'] } },
  { id: 'VEN-04', name: 'Microsoft', category: 'Cloud AI platform', services: 'Microsoft 365 Copilot and Azure OpenAI', matches: ['Microsoft', 'Azure'], response: GOOD,
    defaults: { ...reviewed(90, GOOD), certs: [{ name: 'SOC 2 Type II', expires: date(220) }, { name: 'ISO/IEC 27001', expires: date(400) }], contract: full, subprocessors: ['Microsoft Azure'] } },
  { id: 'VEN-05', name: 'Amazon Web Services', category: 'Cloud AI platform', services: 'Bedrock, SageMaker and AI data infrastructure', matches: ['AWS'], response: GOOD,
    defaults: { ...reviewed(150, GOOD), certs: [{ name: 'SOC 2 Type II', expires: date(180) }, { name: 'ISO/IEC 27001', expires: date(320) }], contract: full, subprocessors: [] } },
  { id: 'VEN-06', name: 'GitHub', category: 'Developer tools', services: 'Copilot Enterprise and code hosting for AI agents', matches: ['GitHub'], response: { ...GOOD, aims: false },
    defaults: { ...reviewed(400, { ...GOOD, aims: false }), certs: [{ name: 'SOC 2 Type II', expires: date(120) }], contract: full, subprocessors: ['Microsoft Azure'] } },
  { id: 'VEN-07', name: 'Notion', category: 'SaaS AI', services: 'Notion AI over the product wiki (under review)', matches: ['Notion'], response: { ...GOOD, retention: 30, aims: false },
    defaults: { ddq: 'Sent', sentAt: iso(-21), certs: [{ name: 'SOC 2 Type II', expires: date(100) }], contract: { ...full, noTraining: false, aiAddendum: false }, subprocessors: ['AWS', 'Anthropic', 'OpenAI'] } },
  { id: 'VEN-08', name: 'Northwind Labeling', category: 'Labeling vendor', services: 'Triple-labeling of eval and golden-set data', matches: [], labelingId: 'northwind', fictional: true, response: { ...GOOD, retention: 90, aims: false, zdr: false },
    defaults: { ...reviewed(180, { ...GOOD, retention: 90, aims: false, zdr: false }), certs: [{ name: 'SOC 2 Type II', expires: date(-10) }], contract: { ...full, breachHours: 48 }, subprocessors: ['AWS'] } },
  { id: 'VEN-09', name: 'Atlas Data Ops', category: 'Labeling vendor', services: 'Overflow labeling capacity for contracts and incidents', matches: [], labelingId: 'atlas', fictional: true, response: ATLAS,
    defaults: { ddq: 'Received', sentAt: iso(-25), answers: ATLAS, certs: [{ name: 'SOC 2 Type II', expires: date(120) }], contract: { ...full, noTraining: false, aiAddendum: false, breachHours: null }, subprocessors: ['Undisclosed offshore annotation partner'] } },
  { id: 'VEN-10', name: 'Otter.ai', category: 'SaaS AI', services: 'Meeting transcription found via shadow AI discovery', matches: ['Otter.ai'], response: { ...GOOD, aims: false, residency: false },
    defaults: { ddq: 'Not sent', certs: [], contract: none, subprocessors: [] } },
  { id: 'VEN-11', name: 'DeepSeek', category: 'Model provider', services: 'API traffic found via shadow AI discovery', matches: ['DeepSeek'], response: { ...GOOD, retention: 365, zdr: false, soc2: false, soc2alt: false, aims: false, residency: false, breach: 168, breachContract: false, train: true, optout: false, subproc: false, subprocNda: false },
    defaults: { ddq: 'Not sent', certs: [], contract: none, subprocessors: [] } },
  { id: 'VEN-12', name: 'Hugging Face', category: 'Model provider', services: 'Inference endpoint found via shadow AI discovery', matches: ['Hugging Face'], response: { ...GOOD, aims: false },
    defaults: { ddq: 'Not sent', certs: [], contract: none, subprocessors: ['AWS'] } },
]

export const SEED_EVENTS: VendorEvent[] = [
  { id: 'VE-101', vendorId: 'VEN-09', at: iso(-2), type: 'Security incident', severity: 'High', text: 'Vendor disclosed unauthorized access to a shared annotation workspace (fictional demo event).', status: 'Open' },
  { id: 'VE-100', vendorId: 'VEN-08', at: iso(-10), type: 'Certification lapsed', severity: 'Medium', text: 'SOC 2 Type II report on file expired; no bridge letter provided.', status: 'Open' },
]

export const EVENT_POOL: (Omit<VendorEvent, 'id' | 'at' | 'status'> & { effect?: (s: VendorState) => VendorState; autoClose?: boolean })[] = [
  { vendorId: 'VEN-02', type: 'Model change', severity: 'Medium', text: 'Retirement notice for a model version used by registered agents (illustrative). Plan migration and re-run evals before the date.' },
  { vendorId: 'VEN-07', type: 'Subprocessor added', severity: 'Low', text: 'Subprocessor list updated with an additional LLM provider (illustrative).', effect: (s) => ({ ...s, subprocessors: [...s.subprocessors, 'Additional LLM provider'] }) },
  { vendorId: 'VEN-01', type: 'Certification renewed', severity: 'Low', text: 'Updated SOC 2 Type II report received and filed.', effect: (s) => ({ ...s, certs: s.certs.map((c) => (c.name === 'SOC 2 Type II' ? { ...c, expires: date(365) } : c)) }), autoClose: true },
  { vendorId: 'VEN-08', type: 'Security incident', severity: 'High', text: 'Vendor reported a phishing compromise of one annotator account (fictional demo event).' },
  { vendorId: 'VEN-06', type: 'Model change', severity: 'Low', text: 'New model options enabled in Copilot; review data handling terms (illustrative).' },
]

export interface Finding { key: string; severity: Severity; source: 'Due diligence' | 'Contract' | 'Certification' | 'Monitoring' | 'Inventory'; text: string; blocking: boolean; excepted?: string; eventId?: string; cert?: string; clause?: keyof Contract }
export interface VendorView {
  def: VendorDef
  st: VendorState
  assets: AiAsset[]
  shadow: AiAsset[]
  batches: number
  dataMax: DataClass | null
  inherent: number
  tier: 1 | 2 | 3 | 4
  findings: Finding[]
  open: Finding[]
  residual: number
  rating: Severity
  certStatus: 'Valid' | 'Expiring' | 'Expired' | 'None'
  events: VendorEvent[]
  visible: boolean
  registered: boolean
  profile: Profile
  assessment: AssessmentResult | null
}

const DATA_W: Record<DataClass, number> = { Public: 5, Internal: 15, Confidential: 30, Restricted: 40 }
const CAT_W: Record<VendorCategory, number> = { 'Model provider': 15, 'Cloud AI platform': 15, 'SaaS AI': 5, 'Developer tools': 10, 'Labeling vendor': 20 }
const ORDER: DataClass[] = ['Public', 'Internal', 'Confidential', 'Restricted']
const SEV_W: Record<Severity, number> = { Critical: 0.45, High: 0.3, Medium: 0.12, Low: 0.04 }

const AI_SUBPROCESSORS = ['Anthropic', 'OpenAI', 'LLM']
export const daysFrom = (d: string) => Math.round((new Date(d).getTime() - Date.now()) / day)

export function vendorViews(states: Record<string, VendorState>, assets: AiAsset[], batches: { vendorId: string }[], events: VendorEvent[], exceptions: Record<string, string>): VendorView[] {
  return VENDOR_DEFS.map((def) => {
    const st = states[def.id] ?? def.defaults
    const linked = assets.filter((a) => def.matches.some((m) => a.provider.startsWith(m)))
    const shadow = linked.filter((a) => a.isShadow && a.status === 'Unregistered')
    const reg = linked.filter((a) => !shadow.includes(a))
    const nb = def.labelingId ? batches.filter((b) => b.vendorId === def.labelingId).length : 0
    const classes = [...linked.map((a) => a.dataClassification ?? 'Internal'), ...(nb ? ['Confidential' as DataClass] : [])]
    const dataMax = classes.length ? classes.reduce((m, c) => (ORDER.indexOf(c) > ORDER.indexOf(m) ? c : m)) : null
    const inherent = Math.min(100, (dataMax ? DATA_W[dataMax] : 0) + Math.min(20, 4 * (linked.length + nb)) + (linked.some((a) => a.riskTier === 'High' || a.riskTier === 'Critical') ? 15 : 0) + CAT_W[def.category] + (shadow.length ? 10 : 0))
    const tier = (inherent >= 70 ? 1 : inherent >= 50 ? 2 : inherent >= 30 ? 3 : 4) as VendorView['tier']
    const registered = reg.length > 0 || nb > 0
    const profile: Profile = {
      tier, category: def.category, dataMax, aiModels: def.category !== 'Labeling vendor', humanWorkforce: def.category === 'Labeling vendor',
      agentAccess: linked.some((a) => a.type === 'Agent' && a.mcpTools.length > 0), subprocessors: st.subprocessors.length,
      aiSubprocessors: st.subprocessors.some((x) => AI_SUBPROCESSORS.some((n) => x.includes(n))),
    }
    const assessment = st.answers ? assess(profile, st.answers) : null
    const f: Finding[] = []
    if (st.ddq === 'Not sent') f.push({ key: `${def.id}:ddq`, severity: tier <= 2 ? 'High' : 'Medium', source: 'Due diligence', text: 'No AI due-diligence questionnaire on file', blocking: registered && tier <= 2 })
    if (st.ddq === 'Sent') f.push({ key: `${def.id}:ddq`, severity: 'Medium', source: 'Due diligence', text: `Questionnaire outstanding (sent ${-daysFrom(st.sentAt!)} days ago)`, blocking: false })
    if (st.ddq === 'Received') f.push({ key: `${def.id}:ddq`, severity: 'Medium', source: 'Due diligence', text: 'Questionnaire received; review not completed', blocking: false })
    if (st.ddq === 'In progress') f.push({ key: `${def.id}:ddq`, severity: 'Medium', source: 'Due diligence', text: 'Assessment in progress; not yet submitted', blocking: false })
    if (st.ddq === 'Reviewed' && assessment) {
      for (const r of assessment.results) {
        if (r.status === 'fail') f.push({ key: `${def.id}:q:${r.q.id}`, severity: r.q.blocking ? 'High' : 'Low', source: 'Due diligence', text: `${r.q.text} Answered ${fmtA(r.q, r.answer)}; requirement ${r.q.requirement}.`, blocking: r.q.blocking })
      }
      if (assessment.unanswered.length) f.push({ key: `${def.id}:unanswered`, severity: 'Medium', source: 'Due diligence', text: `${assessment.unanswered.length} adaptive question(s) unanswered after scope changed`, blocking: false })
      if (st.assessedAt && daysFrom(st.assessedAt) < -365) f.push({ key: `${def.id}:reassess`, severity: 'Medium', source: 'Due diligence', text: `Annual reassessment overdue (last ${-daysFrom(st.assessedAt)} days ago)`, blocking: false })
    }
    if (registered || st.ddq !== 'Not sent') {
      if (!st.contract.dpa) f.push({ key: `${def.id}:c:dpa`, severity: 'High', source: 'Contract', text: 'No data processing agreement', blocking: true, clause: 'dpa' })
      if (!st.contract.noTraining) f.push({ key: `${def.id}:c:noTraining`, severity: 'High', source: 'Contract', text: 'Contract does not prohibit training on your data', blocking: true, clause: 'noTraining' })
      if (st.contract.breachHours === null || st.contract.breachHours > 72) f.push({ key: `${def.id}:c:breachHours`, severity: 'Medium', source: 'Contract', text: `Breach notice ${st.contract.breachHours === null ? 'not specified' : `${st.contract.breachHours}h`} in contract (need ≤ 72h)`, blocking: false, clause: 'breachHours' })
      if (!st.contract.aiAddendum) f.push({ key: `${def.id}:c:aiAddendum`, severity: 'Low', source: 'Contract', text: 'No AI addendum (model change notice, output ownership, AI incident terms)', blocking: false, clause: 'aiAddendum' })
    }
    const soc2 = st.certs.find((c) => c.name === 'SOC 2 Type II')
    const certStatus: VendorView['certStatus'] = !soc2 ? 'None' : daysFrom(soc2.expires) < 0 ? 'Expired' : daysFrom(soc2.expires) < 60 ? 'Expiring' : 'Valid'
    for (const c of st.certs) {
      const d = daysFrom(c.expires)
      if (d < 0) f.push({ key: `${def.id}:cert:${c.name}`, severity: c.name === 'SOC 2 Type II' ? 'High' : 'Medium', source: 'Certification', text: `${c.name} expired ${-d} days ago`, blocking: c.name === 'SOC 2 Type II', cert: c.name })
      else if (d < 60) f.push({ key: `${def.id}:cert:${c.name}`, severity: 'Low', source: 'Certification', text: `${c.name} expires in ${d} days`, blocking: false, cert: c.name })
    }
    const evs = events.filter((e) => e.vendorId === def.id)
    for (const e of evs) if (e.status === 'Open') f.push({ key: `${def.id}:ev:${e.id}`, severity: e.severity, source: 'Monitoring', text: `${e.type}: ${e.text}`, blocking: e.severity === 'High' || e.severity === 'Critical', eventId: e.id })
    if (shadow.length) f.push({ key: `${def.id}:shadow`, severity: 'Medium', source: 'Inventory', text: `${shadow.length} unregistered AI usage(s): ${shadow.map((a) => a.name).join(', ')}`, blocking: false })
    const findings = f.map((x) => (exceptions[x.key] && daysFrom(exceptions[x.key]) >= 0 ? { ...x, excepted: exceptions[x.key] } : x))
    const open = findings.filter((x) => !x.excepted)
    const weakness = Math.min(1, open.reduce((a, x) => a + SEV_W[x.severity], 0))
    const residual = Math.round(inherent * (0.25 + 0.75 * weakness))
    const rating: Severity = residual >= 60 ? 'Critical' : residual >= 40 ? 'High' : residual >= 20 ? 'Medium' : 'Low'
    return { def, st, assets: linked, shadow, batches: nb, dataMax, inherent, tier, findings, open, residual, rating, certStatus, events: evs, visible: linked.length > 0 || nb > 0 || st.ddq !== 'Not sent', registered, profile, assessment }
  })
}

export const initialVendorStates = () => Object.fromEntries(VENDOR_DEFS.map((v) => [v.id, v.defaults])) as Record<string, VendorState>
export const renewDate = () => date(365)
