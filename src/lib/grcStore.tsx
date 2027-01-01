import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Severity } from './types'
import { useStore } from './store'
import { useQuality } from './qualityStore'
import { sha256 } from './sha256'
import { PENDING_UPDATES, type RegState } from './regintel'
import { EVENT_POOL, SEED_EVENTS, VENDOR_DEFS, initialVendorStates, renewDate, vendorViews, type Answer, type Contract, type VendorEvent, type VendorState } from './tprm'
import {
  CONSOLE_CHANGES, CONTROLS, SEED_DRIFT, SEED_RESOURCES, SEED_TF_POLICIES, SLA_DAYS, fixResource, getField, planResources, runControl, seedPlans, setField, violations,
  type CheckResult, type Plan, type PolicyTest, type Resource, type Rule, type TfPolicy,
} from './grc'

export interface CheckRun { id: string; at: string; trigger: 'scheduled' | 'event' | 'manual' | 'seed'; results: Record<string, 'pass' | 'fail'> }
export interface Evidence { id: string; controlId: string; runId: string; at: string; status: 'pass' | 'fail'; detail: string; payload: string; sha256: string }
export interface Issue { id: string; controlId: string; title: string; severity: Severity; detail: string; openedAt: string; dueAt: string; status: 'Open' | 'Resolved'; resolvedAt?: string }
export interface RiskDecision { id: string; riskId: string; decision: 'Accept' | 'Mitigate' | 'Reject'; rationale: string; owner: string; at: string; expiresAt?: string; gapSig: string; ale: number; execSignoff: boolean }
export interface DriftMeta { actor: string; via: string; at: string }

interface GState {
  code: Resource[]
  live: Resource[]
  plans: Plan[]
  tfPolicies: TfPolicy[]
  driftMeta: Record<string, DriftMeta>
  runs: CheckRun[]
  evidence: Evidence[]
  issues: Issue[]
  consoleCursor: number
  nextPr: number
  appetite: Record<string, number>
  riskDecisions: RiskDecision[]
  regAssess: Record<string, RegState>
  regMap: Record<string, string[]>
  regPulled: { id: string; at: string }[]
  vendors: Record<string, VendorState>
  vendorEvents: VendorEvent[]
  vendorCursor: number
  vendorExceptions: Record<string, string>
}

const KEY = 'herman-grc-state-v1'
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()
const addDays = (iso: string, d: number) => new Date(new Date(iso).getTime() + d * 86400_000).toISOString()

function makeEvidence(controlId: string, runId: string, at: string, r: CheckResult, n: number): Evidence {
  const c = CONTROLS.find((x) => x.id === controlId)!
  const payload = JSON.stringify({ control: controlId, run: runId, collected_at: at, source: c.source, status: r.status, detail: r.detail, result: r.payload })
  return { id: `EV-${String(n).padStart(5, '0')}`, controlId, runId, at, status: r.status, detail: r.detail, payload, sha256: sha256(payload) }
}

const HISTORY_FAILS: Record<string, [number, number]> = { 'HC-12': [14, 6], 'HC-04': [10, 8], 'HC-06': [5, 4], 'HC-13': [3, 3] }

function initial(): GState {
  const live = SEED_RESOURCES.map((r) => (r.address === SEED_DRIFT.address ? setField(r, SEED_DRIFT.field, SEED_DRIFT.value) : r))
  const runs: CheckRun[] = []
  const evidence: Evidence[] = []
  const issues: Issue[] = []
  for (let d = 14; d >= 1; d--) {
    const id = `RUN-${String(1000 + 15 - d)}`
    const at = ago(d * 24)
    const results: CheckRun['results'] = {}
    for (const c of CONTROLS) {
      const f = HISTORY_FAILS[c.id]
      const status = f && d <= f[0] && d >= f[1] ? 'fail' : 'pass'
      results[c.id] = status
      evidence.push(makeEvidence(c.id, id, at, { status, detail: status === 'pass' ? 'Automated check passed' : 'Automated check failed', payload: { scheduled: true } }, evidence.length + 1))
    }
    runs.push({ id, at, trigger: 'seed', results })
  }
  for (const [cid, [from, to]] of Object.entries(HISTORY_FAILS)) {
    const c = CONTROLS.find((x) => x.id === cid)!
    const openedAt = ago(from * 24)
    issues.push({ id: `ISS-${300 + issues.length}`, controlId: cid, title: c.title, severity: c.severity, detail: 'Control failed scheduled check', openedAt, dueAt: addDays(openedAt, SLA_DAYS[c.severity]), status: 'Resolved', resolvedAt: ago((to - 1) * 24) })
  }
  return {
    code: SEED_RESOURCES, live, plans: seedPlans(SEED_RESOURCES), tfPolicies: SEED_TF_POLICIES,
    driftMeta: { [`${SEED_DRIFT.address}|${SEED_DRIFT.field}`]: { actor: SEED_DRIFT.actor, via: SEED_DRIFT.via, at: ago(3) } },
    runs, evidence: evidence.reverse(), issues, consoleCursor: 0, nextPr: 218, appetite: {},
    regAssess: {
      'REG-001': { assessment: 'Applicable', owner: 'Legal · N. Shah', due: '2026-07-15', note: 'Applies to customer-facing assistants and published marketing copy.' },
      'REG-002': { assessment: 'New', owner: '', due: '', note: '' },
      'REG-003': { assessment: 'Applicable', owner: 'GRC · K. Iyer', due: '2026-06-01', note: 'Triage and redline agents assessed as potentially high-risk.' },
      'REG-004': { assessment: 'Applicable', owner: 'CISO office · J. Park', due: '2025-01-31', note: 'NY-regulated subsidiary.' },
      'REG-005': { assessment: 'New', owner: '', due: '', note: '' },
      'REG-006': { assessment: 'Applicable', owner: 'AI Quality · M. Chen', due: '2025-03-31', note: 'Adopted as internal GenAI baseline.' },
      'REG-007': { assessment: 'Applicable', owner: 'GRC · K. Iyer', due: '2027-02-15', note: 'Surveillance audit with BSI.' },
      'REG-008': { assessment: 'New', owner: '', due: '', note: '' },
      'REG-009': { assessment: 'Monitor', owner: 'GRC · K. Iyer', due: '', note: 'Voluntary; benchmark only.' },
    },
    regMap: {}, regPulled: [],
    vendors: initialVendorStates(), vendorEvents: SEED_EVENTS, vendorCursor: 0, vendorExceptions: {},
    riskDecisions: [{ id: 'RD-101', riskId: 'RSK-04', decision: 'Accept', rationale: 'Residual agent risk within appetite; HITL on all write scopes. Revisit after MCP v2 rollout.', owner: 'Platform Security · A. Rivera', at: ago(24 * 20), expiresAt: addDays(ago(24 * 20), 90), gapSig: 'HC-13:1', ale: 1_050_000, execSignoff: false }],
  }
}

function load(): GState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...initial(), ...(JSON.parse(raw) as Partial<GState>) }
  } catch { /* ignore */ }
  return initial()
}

function useGrcValue() {
  const gov = useStore()
  const quality = useQuality()
  const toast = gov.actions.toast
  const [state, setState] = useState<GState>(load)
  const ref = useRef(state)
  ref.current = state
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)) }, [state])

  const vendors = useMemo(() => vendorViews(state.vendors, gov.state.assets, quality.state.batches, state.vendorEvents, state.vendorExceptions),
    [state.vendors, gov.state.assets, quality.state.batches, state.vendorEvents, state.vendorExceptions])
  const current = useMemo(() => {
    const ctx = { vendors, live: state.live, code: state.code, tfPolicies: state.tfPolicies, gwPolicies: gov.state.policies, assets: gov.state.assets, alerts: gov.state.alerts, intake: gov.state.intake, decisions: quality.state.decisions }
    return Object.fromEntries(CONTROLS.map((c) => [c.id, runControl(c, ctx)])) as Record<string, CheckResult>
  }, [state.live, state.code, state.tfPolicies, gov.state.policies, gov.state.assets, gov.state.alerts, gov.state.intake, quality.state.decisions, vendors])
  const currentRef = useRef(current)
  currentRef.current = current
  const signature = CONTROLS.map((c) => current[c.id].status).join('')

  const recordRun = (trigger: CheckRun['trigger']) => {
    const cur = currentRef.current
    setState((s) => {
      const id = `RUN-${1001 + s.runs.length}`
      const at = new Date().toISOString()
      const results = Object.fromEntries(CONTROLS.map((c) => [c.id, cur[c.id].status])) as CheckRun['results']
      const base = s.evidence.length ? parseInt(s.evidence[0].id.slice(3)) : 0
      const ev = CONTROLS.map((c, i) => makeEvidence(c.id, id, at, cur[c.id], base + i + 1)).reverse()
      let issues = s.issues
      for (const c of CONTROLS) {
        const open = issues.find((x) => x.controlId === c.id && x.status === 'Open')
        if (cur[c.id].status === 'fail' && !open) {
          issues = [{ id: `ISS-${300 + issues.length}`, controlId: c.id, title: c.title, severity: c.severity, detail: cur[c.id].detail, openedAt: at, dueAt: addDays(at, SLA_DAYS[c.severity]), status: 'Open' }, ...issues]
        } else if (cur[c.id].status === 'pass' && open) {
          issues = issues.map((x) => (x === open ? { ...x, status: 'Resolved', resolvedAt: at } : x))
        } else if (open) {
          issues = issues.map((x) => (x === open ? { ...x, detail: cur[c.id].detail } : x))
        }
      }
      return { ...s, runs: [...s.runs, { id, at, trigger, results }].slice(-80), evidence: [...ev, ...s.evidence].slice(0, 600), issues }
    })
  }

  // Event-driven: re-run controls whenever any control's status changes
  useEffect(() => {
    const last = ref.current.runs[ref.current.runs.length - 1]
    const lastSig = last ? CONTROLS.map((c) => last.results[c.id]).join('') : ''
    if (lastSig !== signature || last?.trigger === 'seed') recordRun('event')
  }, [signature])

  // Scheduled: continuous monitoring while the demo is live
  useEffect(() => {
    if (!gov.live) return
    const id = setInterval(() => recordRun('scheduled'), 60_000)
    return () => clearInterval(id)
  }, [gov.live])

  const planViolations = (p: Plan, policies = ref.current.tfPolicies) => violations(policies, planResources(p))

  const actions = {
    runChecks: () => { recordRun('manual'); toast(`Ran ${CONTROLS.length} control checks · evidence collected`, 'success') },
    applyPlan: (id: string) => {
      const p = ref.current.plans.find((x) => x.id === id)!
      const v = planViolations(p)
      if (v.some((x) => x.level === 'deny')) { toast(`PR #${p.pr} blocked by policy: ${v.filter((x) => x.level === 'deny').length} deny`, 'error'); return }
      const apply = (list: Resource[]) => {
        let out = [...list]
        for (const c of p.changes) {
          out = out.filter((r) => r.address !== c.resource.address)
          if (c.action !== 'delete') out.push(c.resource)
        }
        return out
      }
      setState((s) => ({ ...s, code: apply(s.code), live: apply(s.live), plans: s.plans.map((x) => (x.id === id ? { ...x, status: 'Applied', log: [...x.log, `policy check passed (${v.length} warnings)`, `merged to main and applied by terraform-cloud`] } : x)) }))
      toast(`PR #${p.pr} merged and applied`, 'success')
    },
    fixViolation: (planId: string, policyId: string, address: string) => {
      const pol = ref.current.tfPolicies.find((x) => x.id === policyId)!
      setState((s) => ({
        ...s,
        plans: s.plans.map((p) => (p.id !== planId ? p : {
          ...p,
          changes: p.changes.map((c) => (c.resource.address === address ? { ...c, resource: fixResource(pol.rule, c.resource) } : c)),
          log: [...p.log, `commit: fix(${policyId}): ${address} — ${pol.rule.field} remediated`],
        })),
      }))
      toast(`Committed fix for ${policyId} to PR`, 'success')
    },
    closePlan: (id: string) => setState((s) => ({ ...s, plans: s.plans.map((p) => (p.id === id ? { ...p, status: 'Closed', log: [...p.log, 'closed without merging'] } : p)) })),
    consoleChange: () => {
      const s = ref.current
      const ch = CONSOLE_CHANGES[s.consoleCursor % CONSOLE_CHANGES.length]
      setState((st) => ({
        ...st, consoleCursor: st.consoleCursor + 1,
        live: st.live.map((r) => (r.address === ch.address ? setField(r, ch.field, ch.value) : r)),
        driftMeta: { ...st.driftMeta, [`${ch.address}|${ch.field}`]: { actor: ch.actor, via: ch.via, at: new Date().toISOString() } },
      }))
      toast(`Out-of-band change: ${ch.actor} set ${ch.address}.${ch.field} via ${ch.via}`, 'warn')
    },
    revertDrift: (address: string, field: string) => {
      setState((s) => {
        const c = s.code.find((r) => r.address === address)!
        const meta = { ...s.driftMeta }
        delete meta[`${address}|${field}`]
        return { ...s, live: s.live.map((r) => (r.address === address ? setField(r, field, getField(c, field)) : r)), driftMeta: meta }
      })
      toast(`terraform apply: ${address}.${field} reverted to code`, 'success')
    },
    codifyDrift: (address: string, field: string) => {
      const pr = ref.current.nextPr
      setState((s) => {
        const l = s.live.find((r) => r.address === address)!
        const meta = { ...s.driftMeta }
        delete meta[`${address}|${field}`]
        return { ...s, nextPr: s.nextPr + 1, code: s.code.map((r) => (r.address === address ? setField(r, field, getField(l, field)) : r)), driftMeta: meta }
      })
      toast(`PR #${pr} merged: codified live value of ${address}.${field}`, 'info')
    },
    publishPolicy: (id: string, rule: Rule, tests: PolicyTest[], note: string) => {
      setState((s) => ({
        ...s,
        tfPolicies: s.tfPolicies.map((p) => (p.id !== id ? p : { ...p, rule, tests, history: [...p.history, { version: p.history.length + 1, at: new Date().toISOString(), note, author: 'you', rule }] })),
      }))
      const p = ref.current.tfPolicies.find((x) => x.id === id)!
      toast(`${id} v${p.history.length + 1} published to the policy bundle`, 'success')
    },
    setAppetite: (objectiveId: string, usd: number) => setState((s) => ({ ...s, appetite: { ...s.appetite, [objectiveId]: usd } })),
    decideRisk: (d: Omit<RiskDecision, 'id' | 'at'>) => {
      const id = `RD-${101 + ref.current.riskDecisions.length}`
      setState((s) => ({ ...s, riskDecisions: [{ ...d, id, at: new Date().toISOString() }, ...s.riskDecisions] }))
      toast(`${d.riskId} ${d.decision === 'Accept' ? 'accepted' : d.decision === 'Mitigate' ? 'set to mitigate' : 'rejected'} · ${id} logged`, d.decision === 'Reject' ? 'warn' : 'success')
    },
    assessReg: (id: string, patch: Partial<RegState>) => {
      setState((s) => ({ ...s, regAssess: { ...s.regAssess, [id]: { ...(s.regAssess[id] ?? { assessment: 'New', owner: '', due: '', note: '' }), ...patch } } }))
      if (patch.assessment) toast(`${id} marked ${patch.assessment}`, 'success')
    },
    mapObligation: (obId: string, control: string) => {
      setState((s) => ({
        ...s, regMap: { ...s.regMap, [obId]: Array.from(new Set([...(s.regMap[obId] ?? []), control])) },
        issues: s.issues.map((i) => (i.controlId === obId && i.status === 'Open' ? { ...i, status: 'Resolved', resolvedAt: new Date().toISOString() } : i)),
      }))
      toast(`${obId} mapped to ${control}`, 'success')
    },
    openRegTask: (obId: string, title: string, severity: Severity, dueAt: string) => {
      if (ref.current.issues.some((i) => i.controlId === obId && i.status === 'Open')) { toast(`${obId} already has an open task`, 'info'); return }
      const id = `ISS-${300 + ref.current.issues.length}`
      setState((s) => ({ ...s, issues: [{ id, controlId: obId, title, severity, detail: 'Regulatory obligation has no passing control', openedAt: new Date().toISOString(), dueAt, status: 'Open' }, ...s.issues] }))
      toast(`${id} opened in the remediation queue`, 'success')
    },
    pullRegUpdate: () => {
      const next = PENDING_UPDATES[ref.current.regPulled.length]
      if (!next) { toast('Feed is up to date: no new regulatory changes', 'info'); return }
      setState((s) => ({ ...s, regPulled: [...s.regPulled, { id: next.id, at: new Date().toISOString() }], regAssess: { ...s.regAssess, [next.id]: { assessment: 'New', owner: '', due: '', note: '' } } }))
      toast(`New regulatory change: ${next.title}`, 'warn')
    },
    sendDdq: (id: string) => {
      setState((s) => ({ ...s, vendors: { ...s.vendors, [id]: { ...s.vendors[id], ddq: 'Sent', sentAt: new Date().toISOString(), answers: undefined } } }))
      toast(`AI due-diligence questionnaire sent to ${VENDOR_DEFS.find((v) => v.id === id)!.name}`, 'success')
    },
    receiveDdq: (id: string) => {
      const def = VENDOR_DEFS.find((v) => v.id === id)!
      setState((s) => ({ ...s, vendors: { ...s.vendors, [id]: { ...s.vendors[id], ddq: 'Received', answers: def.response } } }))
      toast(`${def.name} answered the adaptive assessment`, 'info')
    },
    setAnswer: (id: string, qid: string, value: Answer | undefined) => {
      setState((s) => {
        const v = s.vendors[id]
        const answers = { ...(v.answers ?? {}) }
        if (value === undefined) delete answers[qid]
        else answers[qid] = value
        return { ...s, vendors: { ...s.vendors, [id]: { ...v, answers, ddq: v.ddq === 'Received' ? 'Received' : 'In progress' } } }
      })
    },
    startAssessment: (id: string) => {
      setState((s) => ({ ...s, vendors: { ...s.vendors, [id]: { ...s.vendors[id], ddq: 'In progress', answers: {} } } }))
      toast('Internal assessment started', 'info')
    },
    reviewDdq: (id: string) => {
      setState((s) => ({ ...s, vendors: { ...s.vendors, [id]: { ...s.vendors[id], ddq: 'Reviewed', assessedAt: new Date().toISOString() } } }))
      toast('Review completed; findings updated', 'success')
    },
    renewCert: (id: string, cert: string) => {
      setState((s) => ({ ...s, vendors: { ...s.vendors, [id]: { ...s.vendors[id], certs: s.vendors[id].certs.map((c) => (c.name === cert ? { ...c, expires: renewDate() } : c)) } } }))
      toast(`Updated ${cert} report received and filed`, 'success')
    },
    amendContract: (id: string, clause: keyof Contract) => {
      setState((s) => ({ ...s, vendors: { ...s.vendors, [id]: { ...s.vendors[id], contract: { ...s.vendors[id].contract, [clause]: clause === 'breachHours' ? 72 : true } } } }))
      toast('Contract amendment signed', 'success')
    },
    reviewVendorEvent: (eventId: string) => {
      setState((s) => ({ ...s, vendorEvents: s.vendorEvents.map((e) => (e.id === eventId ? { ...e, status: 'Reviewed' } : e)) }))
      toast(`${eventId} reviewed and closed`, 'success')
    },
    vendorException: (key: string, days: number) => {
      setState((s) => ({ ...s, vendorExceptions: { ...s.vendorExceptions, [key]: new Date(Date.now() + days * 86400_000).toISOString() } }))
      toast(`Exception granted for ${days} days`, 'warn')
    },
    vendorScan: () => {
      const s0 = ref.current
      const ev = EVENT_POOL[s0.vendorCursor % EVENT_POOL.length]
      const id = `VE-${102 + s0.vendorCursor}`
      setState((s) => ({
        ...s, vendorCursor: s.vendorCursor + 1,
        vendors: ev.effect ? { ...s.vendors, [ev.vendorId]: ev.effect(s.vendors[ev.vendorId]) } : s.vendors,
        vendorEvents: [{ id, vendorId: ev.vendorId, at: new Date().toISOString(), type: ev.type, severity: ev.severity, text: ev.text, status: ev.autoClose ? 'Reviewed' : 'Open' }, ...s.vendorEvents],
      }))
      toast(`${VENDOR_DEFS.find((v) => v.id === ev.vendorId)!.name}: ${ev.type}`, ev.severity === 'High' ? 'error' : 'info')
    },
    reset: () => { localStorage.removeItem(KEY); setState(initial()) },
  }

  return { state, current, actions, planViolations, vendors }
}

type Grc = ReturnType<typeof useGrcValue>
const Ctx = createContext<Grc | null>(null)

export function GrcProvider({ children }: { children: ReactNode }) {
  const v = useGrcValue()
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

export function useGrc() {
  const v = useContext(Ctx)
  if (!v) throw new Error('GrcProvider missing')
  return v
}
