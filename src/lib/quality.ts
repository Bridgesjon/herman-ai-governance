export type FeatureId = 'triage' | 'redline' | 'copy'

export interface PromptVersion { id: string; title: string; prompt: string; acc: number; latencyP95: number; costPer1k: number }
export interface Feature {
  id: FeatureId; name: string; intakeId: string; owner: string; task: string; testSet: string
  labels: string[]; versions: PromptVersion[]; judge: string
  templates: Record<string, string[]>; slots: Record<string, string[]>
}
export interface EvalItem { idx: number; text: string; gold: string; hard: boolean }
export interface Prediction extends EvalItem { pred: string; correct: boolean; confidence: number; judgeScore: number }

export interface EvalRun { id: string; featureId: FeatureId; versionId: string; n: number; at: string }
export interface Criterion { label: string; definition: string; edgeCases: string }
export interface Guideline { version: number; updatedAt: string; criteria: Criterion[]; changelog: string[] }
export interface Vendor { id: string; name: string; base: number; annotators: string[] }
export interface BatchItem { idx: number; labels: string[]; adjudicated?: string; spot?: 'agree' | 'disagree' }
export type BatchStatus = 'In QA' | 'Accepted' | 'Returned'
export interface Batch { id: string; featureId: FeatureId; vendorId: string; guidelineVersion: number; createdAt: string; status: BatchStatus; items: BatchItem[] }
export interface QualityBar { accuracy: number; macroF1: number; judgeKappa: number; labelKappa: number; spotAcc: number; goldenN: number; latencyP95: number; costPer1k: number }
export type LaunchCall = 'Go' | 'Conditional Go' | 'No-go'
export interface LaunchDecision { id: string; featureId: FeatureId; decision: LaunchCall; recommended: LaunchCall; rationale: string; runId: string; at: string }

export const BASE_GOLDEN = 60
export const SPOT_SAMPLE = 6

function hashStr(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
export function rng(seed: string) {
  let a = hashStr(seed)
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const pickR = <T,>(r: () => number, arr: T[]) => arr[Math.floor(r() * arr.length)]

export const FEATURES: Feature[] = [
  {
    id: 'triage', name: 'Incident Auto-Triage Agent', intakeId: 'INT-1039', owner: 'SecOps · M. Chen', judge: 'claude-sonnet judge · rubric v2',
    task: 'Classify SIEM alerts by severity so analysts only see what needs a human.', testSet: 'secops-triage-golden',
    labels: ['Critical', 'High', 'Medium', 'Benign'],
    versions: [
      { id: 'v1', title: 'Zero-shot severity classifier', acc: 0.74, latencyP95: 1900, costPer1k: 0.9, prompt: 'You are a SOC analyst. Classify the alert as Critical, High, Medium or Benign. Answer with one word.' },
      { id: 'v2', title: 'Few-shot + severity rubric', acc: 0.84, latencyP95: 2300, costPer1k: 1.4, prompt: 'Use the severity rubric below (blast radius × confidence × asset criticality). 8 labeled examples follow. Return JSON {severity, rationale}.' },
      { id: 'v3', title: 'Rubric + runbook retrieval + self-check', acc: 0.92, latencyP95: 2900, costPer1k: 2.1, prompt: 'Retrieve the matching runbook, apply the severity rubric, then re-check your answer against the runbook escalation criteria. Return JSON {severity, rationale, confidence}.' },
    ],
    templates: {
      Critical: ['EDR: LSASS memory access (credential dumping) on {host} by {user}', 'Ransomware canary file encrypted on {host}', 'MFA fatigue: 11 push approvals for {user} after impossible travel'],
      High: ['Outbound beacon to newly registered domain from {host}', '{user} added to Domain Admins outside change window', 'Mass download of 2,400 SharePoint files by {user}'],
      Medium: ['14 failed logins for {user} from corporate VPN', 'Unsigned binary executed from Downloads on {host}', 'Endpoint firewall disabled on {host}'],
      Benign: ['Approved vulnerability scanner sweeping {host}', 'Helpdesk password reset for {user} (ticket attached)', 'Backup job read spike on {host} during maintenance window'],
    },
    slots: { host: ['FIN-LT-0412', 'ENG-WS-118', 'HR-LT-0077', 'DC-02', 'SRV-WEB-14', 'MKT-LT-203'], user: ['j.park', 'a.okafor', 'm.rossi', 's.ito', 'l.becker', 'r.singh'] },
  },
  {
    id: 'redline', name: 'Contract Redline Assistant', intakeId: 'INT-1041', owner: 'Legal · N. Shah', judge: 'gpt-4.1 judge · rubric v3',
    task: 'Flag vendor MSA clauses against the Legal playbook and route risky ones to counsel.', testSet: 'legal-clauses-golden',
    labels: ['Acceptable', 'Needs redline', 'Escalate to counsel'],
    versions: [
      { id: 'v1', title: 'Playbook summary prompt', acc: 0.8, latencyP95: 1800, costPer1k: 1.1, prompt: 'Compare the clause to our contracting playbook. Label it Acceptable, Needs redline or Escalate to counsel.' },
      { id: 'v2', title: 'Clause-type routing + playbook excerpts', acc: 0.88, latencyP95: 2100, costPer1k: 1.5, prompt: 'Identify the clause type, retrieve the playbook section for that type, then label. Quote the playbook rule you applied.' },
      { id: 'v3', title: 'Routing + fallback positions + counsel criteria', acc: 0.93, latencyP95: 2400, costPer1k: 1.8, prompt: 'Apply the playbook rule and fallback positions. Escalate when any counsel criterion applies (uncapped liability, unilateral change, reverse indemnity). Return JSON.' },
    ],
    templates: {
      Acceptable: ['Mutual NDA, 3-year term with standard carve-outs ({vendor})', 'Net-45 payment terms with 30-day dispute window ({vendor})', 'Delaware governing law, Wilmington venue ({vendor})'],
      'Needs redline': ['Auto-renews for 3 years unless cancelled 90 days prior ({vendor})', 'Liability cap set at 6 months of fees ({vendor})', 'Vendor may use Customer Data to improve its services ({vendor})'],
      'Escalate to counsel': ['Uncapped indemnity for third-party IP claims against Customer ({vendor})', 'Vendor may change terms unilaterally without notice ({vendor})', 'Customer indemnifies vendor for vendor negligence ({vendor})'],
    },
    slots: { vendor: ['Acme Analytics', 'Brightline SaaS', 'Corvid Data', 'Delta Hosting', 'Evergreen AI'] },
  },
  {
    id: 'copy', name: 'Marketing Copy Generator', intakeId: 'INT-1036', owner: 'Marketing · C. Diaz', judge: 'gemini-pro judge · brand rubric v1',
    task: 'Draft campaign copy and self-check it against brand and claims policy before human review.', testSet: 'brand-claims-golden',
    labels: ['On-brand', 'Needs edit', 'Policy violation'],
    versions: [
      { id: 'v1', title: 'Brand voice prompt', acc: 0.83, latencyP95: 1100, costPer1k: 0.4, prompt: 'Write in our brand voice (plain, confident, no hype). Then label the draft On-brand, Needs edit or Policy violation.' },
      { id: 'v2', title: 'Brand voice + claims policy checklist', acc: 0.92, latencyP95: 1300, costPer1k: 0.6, prompt: 'Check the draft against the 9-item claims checklist (no guarantees, no unapproved logos, substantiated comparisons). Label and list failed checks.' },
    ],
    templates: {
      'On-brand': ["Launch email: 'Meet {product}: month-end close in hours, not days.'", "Webinar invite: 'See how finance teams use {product} to cut reconciliation time.'", "Release note: '{product} now exports to CSV and Parquet.'"],
      'Needs edit': ["Social post: '{product} is the #1 platform, period!!!'", 'Headline for {product} runs 92 characters in passive voice', 'First {product} mention is missing the trademark symbol'],
      'Policy violation': ["Ad copy: '{product} guarantees 100% audit compliance'", 'Case study uses a customer logo for {product} without approval', "Comparison: '{product} is 5× faster than Competitor X' (unverified)"],
    },
    slots: { product: ['Herman Insights', 'Ledger Cloud', 'Pulse CRM', 'Atlas BI'] },
  },
]
export const feature = (id: FeatureId) => FEATURES.find((f) => f.id === id)!

export function makeItem(f: Feature, idx: number): EvalItem {
  const r = rng(`${f.id}-item-${idx}`)
  const gold = pickR(r, f.labels)
  let text = pickR(r, f.templates[gold])
  for (const [k, vals] of Object.entries(f.slots)) text = text.replace(`{${k}}`, pickR(r, vals))
  return { idx, text, gold, hard: r() < 0.2 }
}
export const goldenSet = (f: Feature, n: number) => Array.from({ length: n }, (_, i) => makeItem(f, i))

function otherLabel(r: () => number, labels: string[], gold: string) {
  const others = labels.filter((l) => l !== gold)
  return pickR(r, others)
}

export function predict(f: Feature, v: PromptVersion, item: EvalItem): Prediction {
  const r = rng(`${f.id}|${v.id}|${item.idx}`)
  const p = clamp(v.acc + (item.hard ? -0.22 : 0.055), 0, 0.995)
  const correct = r() < p
  const pred = correct ? item.gold : otherLabel(r, f.labels, item.gold)
  const confidence = correct ? clamp(0.62 + 0.37 * r() - (item.hard ? 0.15 : 0)) : clamp(0.3 + 0.45 * r())
  const noise = (r() + r() + r() - 1.5) * 0.28
  const judgeScore = clamp((correct ? 0.72 : 0.3) + noise)
  return { ...item, pred, correct, confidence, judgeScore }
}

export function cohenKappa(a: string[], b: string[]) {
  const n = a.length
  if (!n) return 0
  const cats = Array.from(new Set([...a, ...b]))
  const po = a.filter((x, i) => x === b[i]).length / n
  const pe = cats.reduce((s, c) => s + (a.filter((x) => x === c).length / n) * (b.filter((x) => x === c).length / n), 0)
  return pe === 1 ? 1 : (po - pe) / (1 - pe)
}

export function fleissKappa(rows: string[][], cats: string[]) {
  const N = rows.length
  if (!N) return 0
  const n = rows[0].length
  const pj = cats.map((c) => rows.reduce((s, r) => s + r.filter((x) => x === c).length, 0) / (N * n))
  const Pi = rows.map((r) => (cats.reduce((s, c) => { const k = r.filter((x) => x === c).length; return s + k * k }, 0) - n) / (n * (n - 1)))
  const P = Pi.reduce((a, b) => a + b, 0) / N
  const Pe = pj.reduce((s, p) => s + p * p, 0)
  return Pe === 1 ? 1 : (P - Pe) / (1 - Pe)
}

export function judgeStats(preds: Prediction[], threshold: number) {
  const human = preds.map((p) => (p.correct ? 'pass' : 'fail'))
  const judge = preds.map((p) => (p.judgeScore >= threshold ? 'pass' : 'fail'))
  const falsePass = preds.filter((p, i) => judge[i] === 'pass' && !p.correct).length
  const falseFail = preds.filter((p, i) => judge[i] === 'fail' && p.correct).length
  return { kappa: cohenKappa(judge, human), agreement: human.filter((h, i) => h === judge[i]).length / preds.length, falsePass, falseFail }
}

export function computeRun(run: EvalRun, threshold: number) {
  const f = feature(run.featureId)
  const v = f.versions.find((x) => x.id === run.versionId)!
  const preds = goldenSet(f, run.n).map((it) => predict(f, v, it))
  const accuracy = preds.filter((p) => p.correct).length / preds.length
  const perClass = f.labels.map((label) => {
    const tp = preds.filter((p) => p.pred === label && p.gold === label).length
    const predN = preds.filter((p) => p.pred === label).length
    const support = preds.filter((p) => p.gold === label).length
    const precision = predN ? tp / predN : 0
    const recall = support ? tp / support : 0
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0
    return { label, precision, recall, f1, support }
  })
  const macroF1 = perClass.reduce((s, c) => s + c.f1, 0) / perClass.length
  const confusion = f.labels.map((g) => f.labels.map((p) => preds.filter((x) => x.gold === g && x.pred === p).length))
  const kappaGold = cohenKappa(preds.map((p) => p.pred), preds.map((p) => p.gold))
  const judge = judgeStats(preds, threshold)
  const judgeCurve = Array.from({ length: 17 }, (_, i) => { const t = +(0.1 + i * 0.05).toFixed(2); return { t, kappa: +judgeStats(preds, t).kappa.toFixed(3) } })
  const best = judgeCurve.reduce((a, b) => (b.kappa > a.kappa ? b : a))
  const hist = Array.from({ length: 10 }, (_, i) => {
    const inBin = preds.filter((p) => Math.min(9, Math.floor(p.judgeScore * 10)) === i)
    return { bin: `${(i / 10).toFixed(1)}`, pass: inBin.filter((p) => p.correct).length, fail: inBin.filter((p) => !p.correct).length }
  })
  return { f, v, preds, accuracy, perClass, macroF1, confusion, kappaGold, judge, judgeCurve, bestThreshold: best.t, bestKappa: best.kappa, hist, latencyP95: v.latencyP95, costPer1k: v.costPer1k }
}
export type RunResult = ReturnType<typeof computeRun>

export function routing(preds: Prediction[], minConf: number) {
  const auto = preds.filter((p) => p.confidence >= minConf)
  return { autoRate: auto.length / preds.length, autoAcc: auto.length ? auto.filter((p) => p.correct).length / auto.length : 1, toHuman: preds.length - auto.length }
}

export const VENDORS: Vendor[] = [
  { id: 'northwind', name: 'Northwind Labeling', base: 0.86, annotators: ['NW-07', 'NW-12', 'NW-19'] },
  { id: 'atlas', name: 'Atlas Data Ops', base: 0.78, annotators: ['AT-03', 'AT-21', 'AT-44'] },
  { id: 'sme', name: 'Internal SMEs', base: 0.94, annotators: ['SME-1', 'SME-2', 'SME-3'] },
]
export const vendor = (id: string) => VENDORS.find((v) => v.id === id)!

export const LABEL_POOL_OFFSET = 1000

export function makeBatch(id: string, featureId: FeatureId, vendorId: string, guidelineVersion: number, size: number, start: number, createdAt: string): Batch {
  const f = feature(featureId)
  const v = vendor(vendorId)
  const pAnn = Math.min(0.97, v.base + 0.03 * (guidelineVersion - 1))
  const items: BatchItem[] = Array.from({ length: size }, (_, i) => {
    const it = makeItem(f, LABEL_POOL_OFFSET + start + i)
    const labels = v.annotators.map((a) => {
      const r = rng(`${id}|${a}|${it.idx}`)
      return r() < pAnn - (it.hard ? 0.18 : 0) ? it.gold : otherLabel(r, f.labels, it.gold)
    })
    return { idx: it.idx, labels }
  })
  return { id, featureId, vendorId, guidelineVersion, createdAt, status: 'In QA', items }
}

export const majority = (labels: string[]) => {
  const counts = new Map<string, number>()
  labels.forEach((l) => counts.set(l, (counts.get(l) ?? 0) + 1))
  const [top, c] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  return c >= 2 ? top : null
}
export const isSplit = (it: BatchItem) => new Set(it.labels).size > 1
export const spotSample = (b: Batch) => b.items.filter((it) => !isSplit(it)).slice(0, SPOT_SAMPLE)

export function batchStats(b: Batch) {
  const f = feature(b.featureId)
  const kappa = fleissKappa(b.items.map((i) => i.labels), f.labels)
  const unanimity = b.items.filter((i) => !isSplit(i)).length / b.items.length
  const goldItems = b.items.filter((_, i) => i % 5 === 0)
  const goldAcc = goldItems.length ? goldItems.reduce((s, it) => s + it.labels.filter((l) => l === makeItem(f, it.idx).gold).length, 0) / (goldItems.length * it3(b)) : 0
  const split = b.items.filter(isSplit)
  const pendingAdj = split.filter((i) => !i.adjudicated).length
  const spots = spotSample(b)
  const spotDone = spots.filter((i) => i.spot).length
  const spotAcc = spotDone ? spots.filter((i) => i.spot === 'agree').length / spotDone : null
  return { kappa, unanimity, goldAcc, split: split.length, pendingAdj, spotDone, spotAcc, ready: pendingAdj === 0 && spotDone === spots.length }
}
const it3 = (b: Batch) => b.items[0]?.labels.length ?? 3

export const DEFAULT_BAR: QualityBar = { accuracy: 0.9, macroF1: 0.85, judgeKappa: 0.7, labelKappa: 0.6, spotAcc: 0.9, goldenN: 100, latencyP95: 2500, costPer1k: 2.0 }

export interface CheckRow { key: keyof QualityBar | 'redteam'; label: string; target: string; value: string; pass: boolean | null; blocking: boolean; source: string; href: string; tags: string[] }

export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`

export function assessLaunch(f: Feature, bar: QualityBar, run: RunResult | null, runN: number, threshold: number, accepted: Batch | null, intakeStage: string | undefined) {
  const bs = accepted ? batchStats(accepted) : null
  const evalHref = `#/evals?f=${f.id}`
  const labHref = `#/labeling?f=${f.id}`
  const redteamPassed = intakeStage === 'Eval Gate' || intakeStage === 'Approved'
  const rows: CheckRow[] = [
    { key: 'accuracy', label: 'Accuracy vs human gold labels', target: `≥ ${pct(bar.accuracy)}`, value: run ? pct(run.accuracy, 1) : '—', pass: run ? run.accuracy >= bar.accuracy : null, blocking: true, source: 'Eval Lab', href: evalHref, tags: ['NIST:MEASURE 2.5', 'ISO:A.6.2.4'] },
    { key: 'macroF1', label: 'Macro F1 (worst-class protection)', target: `≥ ${bar.macroF1.toFixed(2)}`, value: run ? run.macroF1.toFixed(3) : '—', pass: run ? run.macroF1 >= bar.macroF1 : null, blocking: true, source: 'Eval Lab', href: evalHref, tags: ['NIST:MEASURE 2.3'] },
    { key: 'judgeKappa', label: `LLM judge ↔ human agreement (κ @ ${threshold.toFixed(2)})`, target: `≥ ${bar.judgeKappa.toFixed(2)}`, value: run ? run.judge.kappa.toFixed(3) : '—', pass: run ? run.judge.kappa >= bar.judgeKappa : null, blocking: true, source: 'Eval Lab · judge calibration', href: evalHref, tags: ['NIST:MEASURE 4.2', 'OWASP:LLM09'] },
    { key: 'labelKappa', label: 'Labeler agreement (Fleiss κ, last accepted batch)', target: `≥ ${bar.labelKappa.toFixed(2)}`, value: bs ? bs.kappa.toFixed(3) : '—', pass: bs ? bs.kappa >= bar.labelKappa : null, blocking: true, source: 'Labeling Ops', href: labHref, tags: ['ISO:A.7.4', 'ISO:A.10.3'] },
    { key: 'spotAcc', label: 'Owner spot-check accuracy', target: `≥ ${pct(bar.spotAcc)}`, value: bs?.spotAcc != null ? pct(bs.spotAcc) : '—', pass: bs?.spotAcc != null ? bs.spotAcc >= bar.spotAcc : null, blocking: true, source: 'Labeling Ops', href: labHref, tags: ['ISO:A.7.4'] },
    { key: 'redteam', label: 'Red team sign-off', target: 'Passed', value: intakeStage ?? 'No intake', pass: redteamPassed, blocking: true, source: `Intake ${f.intakeId}`, href: '#/intake', tags: ['NIST:MEASURE 2.7', 'OWASP:LLM01'] },
    { key: 'goldenN', label: 'Golden test set size', target: `≥ ${bar.goldenN} items`, value: run ? `${runN} items` : '—', pass: run ? runN >= bar.goldenN : null, blocking: false, source: 'Eval Lab · test set', href: labHref, tags: ['NIST:MEASURE 1.1'] },
    { key: 'latencyP95', label: 'p95 latency', target: `≤ ${bar.latencyP95} ms`, value: run ? `${run.latencyP95} ms` : '—', pass: run ? run.latencyP95 <= bar.latencyP95 : null, blocking: false, source: 'Eval Lab', href: evalHref, tags: ['ISO:A.6.2.6'] },
    { key: 'costPer1k', label: 'Cost per 1k requests', target: `≤ $${bar.costPer1k.toFixed(2)}`, value: run ? `$${run.costPer1k.toFixed(2)}` : '—', pass: run ? run.costPer1k <= bar.costPer1k : null, blocking: false, source: 'Eval Lab', href: evalHref, tags: ['NIST:MANAGE 1.1'] },
  ]
  const blockingFail = rows.filter((r) => r.blocking && r.pass !== true)
  const softFail = rows.filter((r) => !r.blocking && r.pass !== true)
  const recommendation: LaunchCall = blockingFail.length ? 'No-go' : softFail.length ? 'Conditional Go' : 'Go'
  return { rows, blockingFail, softFail, recommendation }
}
