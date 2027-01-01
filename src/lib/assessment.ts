import type { DataClass } from './types'

export type Answer = boolean | number
export type SectionId = 'core' | 'data' | 'ai' | 'workforce' | 'agent' | 'fourth' | 'regulatory'

export interface Profile {
  tier: 1 | 2 | 3 | 4
  category: string
  dataMax: DataClass | null
  aiModels: boolean
  humanWorkforce: boolean
  agentAccess: boolean
  subprocessors: number
  aiSubprocessors: boolean
}

export interface AQuestion {
  id: string
  section: SectionId
  text: string
  kind: 'bool' | 'number'
  unit?: string
  requirement: string
  pass: (a: Answer) => boolean
  blocking: boolean
  weight: number
  minTier?: number
  when?: (p: Profile, a: Record<string, Answer>) => boolean
  followUpOf?: string
  mitigatedBy?: string
  evidence?: string
}

export const SECTIONS: { id: SectionId; title: string; why: (p: Profile) => string | null }[] = [
  { id: 'core', title: 'Security program', why: () => 'Baseline for every vendor' },
  { id: 'data', title: 'Data protection', why: (p) => (p.dataMax ? `Vendor handles ${p.dataMax} data` : null) },
  { id: 'ai', title: 'AI model governance', why: (p) => (p.aiModels ? 'Vendor provides or embeds AI models' : null) },
  { id: 'workforce', title: 'Human labeling workforce', why: (p) => (p.humanWorkforce ? 'Human annotators see your data' : null) },
  { id: 'agent', title: 'Agent & tool access', why: (p) => (p.agentAccess ? 'AI agents using this vendor have tool access' : null) },
  { id: 'fourth', title: 'Fourth parties', why: (p) => (p.subprocessors > 0 ? `${p.subprocessors} subprocessor(s)${p.aiSubprocessors ? ', including AI providers' : ''}` : null) },
  { id: 'regulatory', title: 'Regulatory commitments', why: (p) => (p.tier <= 2 ? `Tier ${p.tier} vendor: regulatory commitments required` : null) },
]

const yes = (a: Answer) => a === true
const no = (a: Answer) => a === false
const Q = (q: AQuestion) => q

export const BANK: AQuestion[] = [
  Q({ id: 'soc2', section: 'core', text: 'Do you have a current SOC 2 Type II report?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 3, mitigatedBy: 'soc2alt', evidence: 'SOC 2 Type II report' }),
  Q({ id: 'soc2alt', section: 'core', text: 'Do you have ISO 27001 or an independent penetration test from the last 12 months instead?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, followUpOf: 'soc2', when: (_, a) => a.soc2 === false, evidence: 'ISO 27001 certificate or pen test summary' }),
  Q({ id: 'sso', section: 'core', text: 'Is SSO with MFA enforced for all access to customer data?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2 }),
  Q({ id: 'pentest', section: 'core', text: 'Independent penetration test in the last 12 months?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, minTier: 2, evidence: 'Pen test executive summary' }),
  Q({ id: 'breach', section: 'core', text: 'Breach notification commitment', kind: 'number', unit: 'hours', requirement: '≤ 72 hours', pass: (a) => typeof a === 'number' && a <= 72, blocking: true, weight: 2, mitigatedBy: 'breachContract' }),
  Q({ id: 'breachContract', section: 'core', text: 'Will you commit to 72-hour breach notice in the contract?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 1, followUpOf: 'breach', when: (_, a) => typeof a.breach === 'number' && a.breach > 72 }),
  Q({ id: 'incidents12', section: 'core', text: 'Any security incident affecting customer data in the last 12 months?', kind: 'bool', requirement: 'No', pass: no, blocking: false, weight: 1, minTier: 2, mitigatedBy: 'incidentRca' }),
  Q({ id: 'incidentRca', section: 'core', text: 'Was a root-cause analysis shared and the issue remediated?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, followUpOf: 'incidents12', when: (_, a) => a.incidents12 === true, evidence: 'Incident RCA' }),
  Q({ id: 'subproc', section: 'core', text: 'Is your subprocessor list published with change notice?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, mitigatedBy: 'subprocNda' }),
  Q({ id: 'subprocNda', section: 'core', text: 'Will you disclose subprocessors under NDA with 30 days notice of changes?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 1, followUpOf: 'subproc', when: (_, a) => a.subproc === false }),

  Q({ id: 'train', section: 'data', text: 'Do you use customer data (prompts, outputs, labels) to train or improve models?', kind: 'bool', requirement: 'No', pass: no, blocking: true, weight: 3, mitigatedBy: 'optout' }),
  Q({ id: 'optout', section: 'data', text: 'Can training on your data be disabled contractually?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 3, followUpOf: 'train', when: (_, a) => a.train === true }),
  Q({ id: 'isolation', section: 'data', text: 'Is your data isolated from shared training corpora?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, followUpOf: 'train', when: (_, a) => a.train === true }),
  Q({ id: 'retention', section: 'data', text: 'Default retention of your data', kind: 'number', unit: 'days', requirement: '≤ 30 days', pass: (a) => typeof a === 'number' && a <= 30, blocking: true, weight: 3, mitigatedBy: 'zdr' }),
  Q({ id: 'zdr', section: 'data', text: 'Is a zero-data-retention option available for your account?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, followUpOf: 'retention', when: (_, a) => typeof a.retention === 'number' && a.retention > 30 }),
  Q({ id: 'encryption', section: 'data', text: 'Is your data encrypted at rest and in transit?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2 }),
  Q({ id: 'residency', section: 'data', text: 'Can your data be kept in US/EU regions?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, when: (p) => p.dataMax === 'Confidential' || p.dataMax === 'Restricted' }),
  Q({ id: 'deletion', section: 'data', text: 'Is deletion verified and certified at contract end?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, minTier: 3 }),

  Q({ id: 'modelNotice', section: 'ai', text: 'Advance notice before model or behavior changes', kind: 'number', unit: 'days', requirement: '≥ 30 days', pass: (a) => typeof a === 'number' && a >= 30, blocking: false, weight: 1 }),
  Q({ id: 'abuse', section: 'ai', text: 'Do you run abuse monitoring and red-teaming on your models?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1 }),
  Q({ id: 'promptLogs', section: 'ai', text: 'Are your prompts and outputs excluded from human review by vendor staff by default?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, minTier: 2 }),
  Q({ id: 'aims', section: 'ai', text: 'Are you ISO/IEC 42001 certified or in progress?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, minTier: 2, evidence: 'ISO 42001 certificate or roadmap' }),
  Q({ id: 'evals', section: 'ai', text: 'Do you publish system cards or evaluations for the models you serve?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, minTier: 1, evidence: 'Model or system card' }),
  Q({ id: 'indemnity', section: 'ai', text: 'Do you indemnify customers for IP claims on model outputs?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, minTier: 2 }),

  Q({ id: 'background', section: 'workforce', text: 'Are all annotators background-checked?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2 }),
  Q({ id: 'vdi', section: 'workforce', text: 'Do annotators work only in managed VDI with downloads and copy/paste disabled?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2 }),
  Q({ id: 'annotatorRetention', section: 'workforce', text: 'Do annotators keep any data after a batch is accepted?', kind: 'bool', requirement: 'No', pass: no, blocking: true, weight: 2 }),
  Q({ id: 'offshore', section: 'workforce', text: 'Are any annotators located outside the US/EU?', kind: 'bool', requirement: 'No', pass: no, blocking: false, weight: 1, mitigatedBy: 'offshoreControls' }),
  Q({ id: 'offshoreControls', section: 'workforce', text: 'Are offshore sites under the same controls and independently audited?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, followUpOf: 'offshore', when: (_, a) => a.offshore === true, evidence: 'Offshore site audit report' }),

  Q({ id: 'scopes', section: 'agent', text: 'Can access be limited to least-privilege scopes per integration?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2 }),
  Q({ id: 'writes', section: 'agent', text: 'Does the service take write actions in your systems?', kind: 'bool', requirement: 'No, or with controls', pass: no, blocking: false, weight: 1, mitigatedBy: 'hitl' }),
  Q({ id: 'hitl', section: 'agent', text: 'Can every write action require human approval?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, followUpOf: 'writes', when: (_, a) => a.writes === true }),
  Q({ id: 'actionLog', section: 'agent', text: 'Are all tool calls logged and exportable to your SIEM?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, followUpOf: 'writes', when: (_, a) => a.writes === true }),

  Q({ id: 'aiSubproc', section: 'fourth', text: 'Do AI subprocessors get the same no-training and retention terms?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: true, weight: 2, when: (p) => p.aiSubprocessors }),
  Q({ id: 'flowdown', section: 'fourth', text: 'Are your security requirements flowed down to every subprocessor?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1 }),

  Q({ id: 'euRole', section: 'regulatory', text: 'Have you declared your EU AI Act role and the obligations you cover?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1, when: (p) => p.aiModels }),
  Q({ id: 'dpia', section: 'regulatory', text: 'Will you support our impact assessments (DPIA / AI impact)?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1 }),
  Q({ id: 'auditRights', section: 'regulatory', text: 'Do you grant audit rights to us and our regulators?', kind: 'bool', requirement: 'Yes', pass: yes, blocking: false, weight: 1 }),
]

export const DEFAULT_RESPONSE: Record<string, Answer> = {
  soc2: true, soc2alt: true, sso: true, pentest: true, breach: 72, breachContract: true, incidents12: false, incidentRca: true, subproc: true, subprocNda: true,
  train: false, optout: true, isolation: true, retention: 30, zdr: true, encryption: true, residency: true, deletion: true,
  modelNotice: 60, abuse: true, promptLogs: true, aims: true, evals: true, indemnity: true,
  background: true, vdi: true, annotatorRetention: false, offshore: false, offshoreControls: true,
  scopes: true, writes: false, hitl: true, actionLog: true, aiSubproc: true, flowdown: true, euRole: true, dpia: true, auditRights: true,
}

export const fmtA = (q: AQuestion, a: Answer | undefined) => (a === undefined ? '—' : q.kind === 'number' ? `${a} ${q.unit ?? ''}`.trim() : a ? 'Yes' : 'No')

export function applicable(p: Profile, a: Record<string, Answer>) {
  const sections = SECTIONS.map((s) => ({ ...s, reason: s.why(p) }))
  const included = new Set(sections.filter((s) => s.reason).map((s) => s.id))
  const qs = BANK.filter((q) => included.has(q.section) && (q.minTier === undefined || p.tier <= q.minTier) && (!q.when || q.when(p, a)))
  return { sections, qs }
}

export type QStatus = 'pass' | 'fail' | 'mitigated' | 'unanswered'
export function assess(p: Profile, a: Record<string, Answer>) {
  const { sections, qs } = applicable(p, a)
  const results = qs.map((q) => {
    const ans = a[q.id]
    let status: QStatus = ans === undefined ? 'unanswered' : q.pass(ans) ? 'pass' : 'fail'
    if (status === 'fail' && q.mitigatedBy) {
      const m = BANK.find((x) => x.id === q.mitigatedBy)!
      if (a[m.id] !== undefined && m.pass(a[m.id])) status = 'mitigated'
    }
    return { q, answer: ans, status }
  })
  const credit = (s: QStatus) => (s === 'pass' ? 1 : s === 'mitigated' ? 0.7 : 0)
  const score = (rs: typeof results) => { const w = rs.reduce((t, r) => t + r.q.weight, 0); return w ? Math.round((100 * rs.reduce((t, r) => t + r.q.weight * credit(r.status), 0)) / w) : 100 }
  const bySection = sections.filter((s) => s.reason).map((s) => ({ id: s.id, title: s.title, score: score(results.filter((r) => r.q.section === s.id)), n: results.filter((r) => r.q.section === s.id).length }))
  return {
    sections, results, bySection, score: score(results),
    answered: results.filter((r) => r.status !== 'unanswered').length,
    followUps: results.filter((r) => r.q.followUpOf).length,
    blockingFails: results.filter((r) => r.status === 'fail' && r.q.blocking),
    advisoryFails: results.filter((r) => r.status === 'fail' && !r.q.blocking),
    mitigated: results.filter((r) => r.status === 'mitigated'),
    unanswered: results.filter((r) => r.status === 'unanswered'),
  }
}
export type AssessmentResult = ReturnType<typeof assess>
