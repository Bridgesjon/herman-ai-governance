import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from './store'
import {
  BASE_GOLDEN, DEFAULT_BAR, FEATURES, feature, majority, makeBatch, makeItem, spotSample, vendor,
  type Batch, type Criterion, type EvalRun, type FeatureId, type Guideline, type LaunchCall, type LaunchDecision, type QualityBar,
} from './quality'

interface QState {
  runs: EvalRun[]
  threshold: Record<FeatureId, number>
  guidelines: Record<FeatureId, Guideline>
  batches: Batch[]
  verified: Record<FeatureId, number>
  promoted: Record<FeatureId, number>
  bars: Record<FeatureId, QualityBar>
  decisions: LaunchDecision[]
  labelCursor: Record<FeatureId, number>
}

const KEY = 'herman-quality-state-v1'
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()

const DEFINITIONS: Record<FeatureId, Record<string, [string, string]>> = {
  triage: {
    Critical: ['Active compromise or credential theft on any host, or ransomware indicators.', 'If the host is a domain controller, always Critical even when the signal is weak.'],
    High: ['Likely malicious activity without confirmed impact (C2 beacons, privilege changes, mass exfil).', 'Privilege change inside an approved change window with a ticket → Medium.'],
    Medium: ['Suspicious but common activity that needs a look within 24h.', 'Repeated failed logins from corporate VPN stay Medium unless followed by a success.'],
    Benign: ['Known, approved activity with an owner or ticket attached.', 'Scanner traffic is Benign only if the source IP is on the approved scanner list.'],
  },
  redline: {
    Acceptable: ['Clause matches the playbook standard position.', 'Minor wording differences with the same legal effect are Acceptable.'],
    'Needs redline': ['Clause deviates from the playbook but a fallback position exists.', 'Liability caps below 12 months of fees always need a redline.'],
    'Escalate to counsel': ['Clause hits a counsel criterion: uncapped liability, reverse indemnity, unilateral changes.', 'When in doubt between redline and escalate, escalate.'],
  },
  copy: {
    'On-brand': ['Plain, specific, substantiated claims in the brand voice.', 'Product names must use the registered mark on first mention.'],
    'Needs edit': ['Style or formatting issue that a copy editor can fix without Legal.', 'Superlatives (#1, best) are Needs edit unless backed by a cited source.'],
    'Policy violation': ['Guarantees, unapproved logos or unverified competitor comparisons.', 'Any absolute compliance or security guarantee is a violation.'],
  },
}

function seedGuideline(f: FeatureId, version: number): Guideline {
  return {
    version, updatedAt: ago(24 * (8 - version)),
    criteria: feature(f).labels.map((label) => ({ label, definition: DEFINITIONS[f][label][0], edgeCases: DEFINITIONS[f][label][1] })),
    changelog: version > 1 ? [`v${version}: added edge-case rules after vendor disagreement review`, 'v1: initial rubric drafted with SMEs'] : ['v1: initial rubric drafted with SMEs'],
  }
}

function seedAccepted(b: Batch): Batch {
  const f = feature(b.featureId)
  const spots = new Set(spotSample(b).map((i) => i.idx))
  return {
    ...b, status: 'Accepted',
    items: b.items.map((it) => {
      const gold = makeItem(f, it.idx).gold
      return {
        ...it,
        adjudicated: new Set(it.labels).size > 1 ? gold : undefined,
        spot: spots.has(it.idx) ? (majority(it.labels) === gold ? 'agree' : 'disagree') : undefined,
      }
    }),
  }
}

const per = <T,>(fn: (f: FeatureId) => T) => Object.fromEntries(FEATURES.map((f) => [f.id, fn(f.id)])) as Record<FeatureId, T>

function initial(): QState {
  return {
    runs: [
      { id: 'RUN-101', featureId: 'triage', versionId: 'v1', n: BASE_GOLDEN, at: ago(120) },
      { id: 'RUN-102', featureId: 'triage', versionId: 'v2', n: BASE_GOLDEN, at: ago(46) },
      { id: 'RUN-103', featureId: 'redline', versionId: 'v2', n: BASE_GOLDEN, at: ago(98) },
      { id: 'RUN-104', featureId: 'redline', versionId: 'v3', n: BASE_GOLDEN, at: ago(22) },
      { id: 'RUN-105', featureId: 'copy', versionId: 'v1', n: BASE_GOLDEN, at: ago(70) },
      { id: 'RUN-106', featureId: 'copy', versionId: 'v2', n: BASE_GOLDEN, at: ago(6) },
    ],
    threshold: per(() => 0.65),
    guidelines: { triage: seedGuideline('triage', 2), redline: seedGuideline('redline', 2), copy: seedGuideline('copy', 1) },
    batches: [
      seedAccepted(makeBatch('LB-201', 'triage', 'northwind', 1, 40, 0, ago(150))),
      makeBatch('LB-202', 'triage', 'atlas', 2, 40, 40, ago(20)),
      seedAccepted(makeBatch('LB-203', 'redline', 'sme', 1, 40, 0, ago(130))),
      makeBatch('LB-204', 'redline', 'atlas', 2, 40, 40, ago(9)),
      seedAccepted(makeBatch('LB-205', 'copy', 'sme', 1, 40, 0, ago(60))),
    ],
    verified: { triage: 320, redline: 410, copy: 150 },
    promoted: per(() => 0),
    bars: per(() => ({ ...DEFAULT_BAR })),
    decisions: [],
    labelCursor: { triage: 80, redline: 80, copy: 40 },
  }
}

function load(): QState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as QState
  } catch { /* ignore */ }
  return initial()
}

function useQualityValue() {
  const { state: gov, actions: govActions } = useStore()
  const { toast } = govActions
  const [state, setState] = useState<QState>(load)
  const ref = useRef(state)
  ref.current = state
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)) }, [state])

  const nextId = (prefix: string, list: { id: string }[], base: number) => `${prefix}-${base + list.length + 1}`
  const goldenN = (f: FeatureId) => BASE_GOLDEN + state.promoted[f]

  const actions = {
    runEval: (featureId: FeatureId, versionId: string) => {
      const s = ref.current
      const run: EvalRun = { id: nextId('RUN', s.runs, 100), featureId, versionId, n: BASE_GOLDEN + s.promoted[featureId], at: new Date().toISOString() }
      setState((x) => ({ ...x, runs: [...x.runs, run] }))
      toast(`${run.id}: ${feature(featureId).name} ${versionId} evaluated on ${run.n} gold items`, 'success')
      return run.id
    },
    setThreshold: (f: FeatureId, t: number) => setState((x) => ({ ...x, threshold: { ...x.threshold, [f]: t } })),
    applyThreshold: (f: FeatureId, t: number) => {
      setState((x) => ({ ...x, threshold: { ...x.threshold, [f]: t } }))
      toast(`Judge threshold for ${feature(f).name} calibrated to ${t.toFixed(2)}`, 'success')
    },
    saveGuideline: (f: FeatureId, criteria: Criterion[], note: string) => {
      setState((x) => {
        const g = x.guidelines[f]
        const version = g.version + 1
        return { ...x, guidelines: { ...x.guidelines, [f]: { version, criteria, updatedAt: new Date().toISOString(), changelog: [`v${version}: ${note || 'clarified reviewer criteria'}`, ...g.changelog] } } }
      })
      toast(`Guideline v${ref.current.guidelines[f].version + 1} published; new batches will use it`, 'success')
    },
    createBatch: (f: FeatureId, vendorId: string, size: number) => {
      const s = ref.current
      const id = nextId('LB', s.batches, 200)
      const b = makeBatch(id, f, vendorId, s.guidelines[f].version, size, s.labelCursor[f], new Date().toISOString())
      setState((x) => ({ ...x, batches: [...x.batches, b], labelCursor: { ...x.labelCursor, [f]: x.labelCursor[f] + size } }))
      toast(`${id} sent to ${vendor(vendorId).name} (${size} items, guideline v${s.guidelines[f].version})`, 'info')
      return id
    },
    adjudicate: (batchId: string, idx: number, label: string) =>
      setState((x) => ({ ...x, batches: x.batches.map((b) => (b.id === batchId ? { ...b, items: b.items.map((i) => (i.idx === idx ? { ...i, adjudicated: label } : i)) } : b)) })),
    spotCheck: (batchId: string, idx: number, spot: 'agree' | 'disagree') =>
      setState((x) => ({ ...x, batches: x.batches.map((b) => (b.id === batchId ? { ...b, items: b.items.map((i) => (i.idx === idx ? { ...i, spot } : i)) } : b)) })),
    acceptBatch: (batchId: string) => {
      const b = ref.current.batches.find((x) => x.id === batchId)!
      setState((x) => ({ ...x, batches: x.batches.map((y) => (y.id === batchId ? { ...y, status: 'Accepted' } : y)), verified: { ...x.verified, [b.featureId]: x.verified[b.featureId] + b.items.length } }))
      toast(`${batchId} accepted: ${b.items.length} human-verified labels added`, 'success')
    },
    returnBatch: (batchId: string) => {
      setState((x) => ({ ...x, batches: x.batches.map((y) => (y.id === batchId ? { ...y, status: 'Returned' } : y)) }))
      toast(`${batchId} returned to vendor for relabeling`, 'warn')
    },
    promote: (f: FeatureId, count: number) => {
      setState((x) => ({ ...x, promoted: { ...x.promoted, [f]: x.promoted[f] + count } }))
      toast(`${count} verified labels promoted to ${feature(f).testSet}; re-run evals to use them`, 'success')
    },
    setBar: (f: FeatureId, key: keyof QualityBar, value: number) => setState((x) => ({ ...x, bars: { ...x.bars, [f]: { ...x.bars[f], [key]: value } } })),
    recordDecision: (f: FeatureId, decision: LaunchCall, recommended: LaunchCall, rationale: string, runId: string) => {
      const s = ref.current
      const id = nextId('LD', s.decisions, 500)
      setState((x) => ({ ...x, decisions: [{ id, featureId: f, decision, recommended, rationale, runId, at: new Date().toISOString() }, ...x.decisions] }))
      const ft = feature(f)
      const req = gov.intake.find((r) => r.id === ft.intakeId)
      if (decision !== 'No-go' && req?.stage === 'Eval Gate') govActions.advanceIntake(ft.intakeId)
      else toast(`${id}: ${decision} recorded for ${ft.name}`, decision === 'No-go' ? 'warn' : 'success')
    },
    reset: () => { localStorage.removeItem(KEY); setState(initial()) },
  }
  return { state, actions, goldenN }
}

type QStore = ReturnType<typeof useQualityValue>
const Ctx = createContext<QStore | null>(null)

export function QualityProvider({ children }: { children: ReactNode }) {
  const v = useQualityValue()
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

export function useQuality() {
  const v = useContext(Ctx)
  if (!v) throw new Error('QualityProvider missing')
  return v
}
