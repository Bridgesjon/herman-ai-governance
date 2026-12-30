import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AiAsset, AlertStatus, GatewayLog, IntakeRequest, IntakeStage, MisuseAlert, Policy } from './types'
import { ALERTS, ASSETS, BASE_BLOCKED_24H, INTAKE, POLICIES, SHADOW_DISCOVERY_POOL } from './seed'
import { evaluate, randomTraffic, type GatewayResult } from './gateway'
import { hex, rand } from './util'

interface State {
  assets: AiAsset[]
  intake: IntakeRequest[]
  logs: GatewayLog[]
  alerts: MisuseAlert[]
  policies: Policy[]
  blocked24h: number
  discoveryIndex: number
}

export interface Toast { id: string; msg: string; tone: 'info' | 'success' | 'warn' | 'error' }

const KEY = 'herman-aigov-state-v1'
const STAGES: IntakeStage[] = ['New Intake', 'Security & Access Review', 'Red Team Check', 'Eval Gate', 'Approved']

function seedLogs(policies: Policy[], assets: AiAsset[]): GatewayLog[] {
  const out: GatewayLog[] = []
  for (let i = 0; i < 40; i++) {
    const r = evaluate(randomTraffic(), policies, assets, 'seed')
    r.log.timestamp = new Date(Date.now() - (i + 1) * rand(40, 140) * 1000).toISOString()
    out.push(r.log)
  }
  return out
}

function initial(): State {
  return {
    assets: ASSETS,
    intake: INTAKE,
    alerts: ALERTS,
    policies: POLICIES,
    logs: seedLogs(POLICIES, ASSETS),
    blocked24h: BASE_BLOCKED_24H,
    discoveryIndex: 0,
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as State
  } catch { /* ignore */ }
  return initial()
}

const ALERT_FOR: Record<string, Omit<MisuseAlert, 'id' | 'assetId' | 'status' | 'detectedAt' | 'evidence'>> = {
  'POL-004': { severity: 'Critical', title: 'Direct prompt injection blocked at gateway', mitreTactic: 'AML.TA0005', mitreTechnique: 'AML.T0051.000', owaspTag: 'OWASP:LLM01', frameworkTags: ['ATLAS:AML.T0051.000', 'OWASP:LLM01', 'NIST:MEASURE 2.7'], recommendedAction: 'Review the user session, confirm intent, and add the payload to the injection eval set.', playbook: ['Open trace and confirm block happened pre-model', 'Check user history for repeated attempts (rate)', 'Add payload to red-team regression suite', 'Coach user or escalate to Insider Risk if malicious'] },
  'POL-005': { severity: 'Medium', title: 'System prompt extraction attempt', mitreTactic: 'AML.TA0008', mitreTechnique: 'AML.T0056', owaspTag: 'OWASP:LLM07', frameworkTags: ['ATLAS:AML.T0056', 'OWASP:LLM07'], recommendedAction: 'Verify the system prompt holds no secrets; monitor user for follow-up attempts.', playbook: ['Confirm block', 'Audit system prompt for embedded secrets', 'Send acceptable-use reminder'] },
  'POL-001': { severity: 'High', title: 'Credential pasted into AI prompt', mitreTactic: 'AML.TA0013', mitreTechnique: 'AML.T0055', owaspTag: 'OWASP:LLM02', frameworkTags: ['ATLAS:AML.T0055', 'OWASP:LLM02', 'NIST:MEASURE 2.7'], recommendedAction: 'Rotate the exposed credential even though it was blocked; it may exist elsewhere.', playbook: ['Identify credential owner from key prefix', 'Rotate/revoke at provider', 'Search code + chat for other copies', 'Enable push protection on the source repo'] },
  'POL-002': { severity: 'High', title: 'Regulated PII submitted to AI tool', mitreTactic: 'AML.TA0010', mitreTechnique: 'AML.T0057', owaspTag: 'OWASP:LLM02', frameworkTags: ['ATLAS:AML.T0057', 'OWASP:LLM02', 'NIST:MEASURE 2.10'], recommendedAction: 'Notify Privacy; confirm no copy reached the provider.', playbook: ['Confirm block occurred pre-model', 'Notify Privacy office', 'Coach user on approved data handling'] },
  'POL-006': { severity: 'High', title: 'Unapproved MCP tool invocation', mitreTactic: 'AML.TA0012', mitreTechnique: 'AML.T0053', owaspTag: 'OWASP:LLM06', frameworkTags: ['ATLAS:AML.T0053', 'OWASP:LLM06', 'NIST:GOVERN 6.1'], recommendedAction: 'Diff the agent’s MCP manifest against its intake approval; quarantine if drifted.', playbook: ['Diff MCP manifest vs. approval', 'Quarantine asset if unexpected', 'Open intake change request if legitimate'] },
}

function useStoreValue() {
  const [state, setState] = useState<State>(load)
  const [live, setLive] = useState(true)
  const [toasts, setToasts] = useState<Toast[]>([])
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)) }, [state])

  const toast = useCallback((msg: string, tone: Toast['tone'] = 'info') => {
    const id = hex(6)
    setToasts((t) => [...t, { id, msg, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800)
  }, [])

  const recordResult = useCallback((r: GatewayResult, alertChance = 1) => {
    setState((s) => {
      const alerts = [...s.alerts]
      const tpl = r.triggeredPolicy ? ALERT_FOR[r.triggeredPolicy] : undefined
      if (tpl && Math.random() < alertChance) {
        alerts.unshift({ ...tpl, id: `ALR-${3308 + alerts.length - ALERTS.length}`, assetId: r.log.assetId, status: 'Open', detectedAt: r.log.timestamp, evidence: `Trace ${r.log.traceId}: "${r.log.promptSnippet.slice(0, 110)}"` })
      }
      return { ...s, logs: [r.log, ...s.logs].slice(0, 300), blocked24h: s.blocked24h + (r.decision === 'BLOCK' ? 1 : 0), alerts }
    })
  }, [])

  // Live gateway traffic
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => {
      const s = stateRef.current
      recordResult(evaluate(randomTraffic(), s.policies, s.assets, 'live'), 0.15)
    }, 2600)
    return () => clearInterval(id)
  }, [live, recordResult])

  const updateAsset = (id: string, patch: Partial<AiAsset>) =>
    setState((s) => ({ ...s, assets: s.assets.map((a) => (a.id === id ? { ...a, ...patch, lastSeen: new Date().toISOString() } : a)) }))

  const actions = {
    toast,
    setLive,
    recordResult,
    togglePolicy: (id: string) => {
      const p = stateRef.current.policies.find((x) => x.id === id)!
      setState((s) => ({ ...s, policies: s.policies.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)) }))
      toast(`${p.name} ${p.enabled ? 'disabled' : 'enabled'}`, p.enabled ? 'warn' : 'success')
    },
    quarantine: (id: string) => { updateAsset(id, { status: 'Quarantined' }); toast('Asset quarantined — gateway kill switch active', 'warn') },
    restore: (id: string) => { updateAsset(id, { status: 'Approved' }); toast('Asset restored to Approved', 'success') },
    blockShadow: (id: string) => { updateAsset(id, { status: 'Blocked' }); toast('Shadow endpoint blocked at gateway', 'success') },
    discover: (): AiAsset | null => {
      const s = stateRef.current
      const next = SHADOW_DISCOVERY_POOL[s.discoveryIndex]
      if (!next) { toast('Scan complete — no new unregistered AI endpoints', 'info'); return null }
      const found = { ...next, lastSeen: new Date().toISOString() }
      setState((st) => ({ ...st, assets: [...st.assets, found], discoveryIndex: st.discoveryIndex + 1 }))
      toast(`New shadow AI detected: ${found.name}`, 'warn')
      return found
    },
    shadowToIntake: (id: string) => {
      const a = stateRef.current.assets.find((x) => x.id === id)!
      const req: IntakeRequest = {
        id: `INT-${1042 + stateRef.current.intake.length - INTAKE.length}`,
        title: a.name, submitter: `Auto-discovery (${a.detectedVia})`, purpose: `Discovered shadow AI usage at ${a.endpoint}. Owner to confirm business purpose.`,
        provider: a.provider, assetType: a.type, dataClassification: 'Confidential', requestedScopes: ['read:docs'], requestedMcps: a.mcpTools,
        riskScore: a.riskTier === 'Critical' ? 80 : a.riskTier === 'High' ? 62 : 40, riskTier: a.riskTier, stage: 'New Intake',
        notes: [`Auto-created from shadow detection ${a.id}`, `${a.users ?? 1} user(s), ${a.requests24h ?? 0} requests/24h`], createdAt: new Date().toISOString(), sourceShadowId: a.id,
      }
      setState((s) => ({ ...s, intake: [req, ...s.intake], assets: s.assets.map((x) => (x.id === id ? { ...x, status: 'In Triage' } : x)) }))
      toast(`${req.id} created in Intake Triage`, 'success')
    },
    submitIntake: (req: Omit<IntakeRequest, 'id' | 'stage' | 'createdAt' | 'notes'> & { notes?: string[] }) => {
      const id = `INT-${1042 + stateRef.current.intake.length - INTAKE.length}`
      setState((s) => ({ ...s, intake: [{ ...req, id, stage: 'New Intake', createdAt: new Date().toISOString(), notes: req.notes ?? ['Submitted via intake portal'] }, ...s.intake] }))
      toast(`${id} submitted — risk tier ${req.riskTier}`, 'success')
      return id
    },
    advanceIntake: (id: string) => {
      const r = stateRef.current.intake.find((x) => x.id === id)!
      const next = STAGES[STAGES.indexOf(r.stage) + 1]
      if (!next) return
      const note =
        next === 'Security & Access Review' ? 'Triage complete: owner, purpose and data classification confirmed'
        : next === 'Red Team Check' ? `Security review passed: scoped Vault role ai-gw/${r.id.toLowerCase()} issued; least-privilege MCP grants [${r.requestedMcps.join(', ') || 'none'}]`
        : next === 'Eval Gate' ? `Red team passed: ${rand(38, 46)}/46 OWASP LLM test cases blocked; HITL enforced on write scopes`
        : 'Eval gate passed: quality bar met and launch decision recorded'
      setState((s) => {
        let assets = s.assets
        if (next === 'Approved') {
          if (r.sourceShadowId) {
            assets = assets.map((a) => (a.id === r.sourceShadowId ? { ...a, isShadow: false, status: 'Approved', owner: r.submitter, riskTier: r.riskTier, dataClassification: r.dataClassification, lastSeen: new Date().toISOString() } : a))
          } else {
            const n = assets.filter((a) => a.id.startsWith('ast-')).length + 1
            assets = [...assets, {
              id: `ast-${String(n).padStart(3, '0')}`, name: r.title, type: r.assetType, owner: r.submitter, status: 'Approved', riskTier: r.riskTier,
              provider: r.provider, mcpTools: r.requestedMcps, dataSources: r.requestedScopes.map((x) => x.split(':')[1]), lastSeen: new Date().toISOString(),
              isShadow: false, dataClassification: r.dataClassification,
            }]
          }
        }
        return { ...s, assets, intake: s.intake.map((x) => (x.id === id ? { ...x, stage: next, notes: [...x.notes, note] } : x)) }
      })
      toast(next === 'Approved' ? `${r.title} approved and added to AI Inventory` : `${r.id} → ${next}`, 'success')
    },
    rejectIntake: (id: string) => {
      const r = stateRef.current.intake.find((x) => x.id === id)!
      setState((s) => ({
        ...s,
        intake: s.intake.map((x) => (x.id === id ? { ...x, stage: 'Rejected', notes: [...x.notes, 'Rejected by governance reviewer'] } : x)),
        assets: r.sourceShadowId ? s.assets.map((a) => (a.id === r.sourceShadowId ? { ...a, status: 'Blocked' } : a)) : s.assets,
      }))
      toast(`${r.id} rejected${r.sourceShadowId ? ' — shadow endpoint blocked' : ''}`, 'warn')
    },
    setAlertStatus: (id: string, status: AlertStatus) => {
      setState((s) => ({
        ...s,
        alerts: s.alerts.map((a) => (a.id === id ? { ...a, status, incidentId: status === 'Escalated' ? a.incidentId ?? `INC-${rand(913, 999)}` : a.incidentId } : a)),
      }))
      toast(`${id} → ${status}`, status === 'Escalated' ? 'error' : 'success')
    },
    reset: () => {
      localStorage.removeItem(KEY)
      setState(initial())
      toast('Demo data reset', 'info')
    },
  }

  return { state, live, toasts, actions }
}

type Store = ReturnType<typeof useStoreValue>
const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const v = useStoreValue()
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

export function useStore() {
  const v = useContext(Ctx)
  if (!v) throw new Error('StoreProvider missing')
  return v
}

export function useDerived() {
  const { state } = useStore()
  return useMemo(() => {
    const registered = state.assets.filter((a) => !a.isShadow)
    const shadowOpen = state.assets.filter((a) => a.isShadow && a.status === 'Unregistered')
    const shadowAll = state.assets.filter((a) => a.isShadow || a.id.startsWith('shd-'))
    const mcpActive = new Set(registered.filter((a) => a.status === 'Approved').flatMap((a) => a.mcpTools))
    const pendingIntake = state.intake.filter((r) => r.stage !== 'Approved' && r.stage !== 'Rejected')
    const openAlerts = state.alerts.filter((a) => a.status === 'Open' || a.status === 'Investigating')

    const fw = (prefix: string) => {
      const pols = state.policies.filter((p) => p.frameworkRef.some((t) => t.startsWith(prefix)))
      const policyCov = pols.length ? pols.filter((p) => p.enabled).length / pols.length : 1
      const invCov = registered.length + shadowOpen.length ? registered.length / (registered.length + shadowOpen.length) : 1
      const relevantAlerts = state.alerts.filter((a) => a.frameworkTags.some((t) => t.startsWith(prefix)))
      const hygiene = relevantAlerts.length ? relevantAlerts.filter((a) => a.status !== 'Open').length / relevantAlerts.length : 1
      const reviewCov = registered.length ? registered.filter((a) => a.status === 'Approved' || a.status === 'Quarantined').length / registered.length : 1
      const weights = prefix === 'NIST' ? [0.35, 0.3, 0.15, 0.2] : prefix === 'ISO' ? [0.35, 0.25, 0.1, 0.3] : prefix === 'OWASP' ? [0.7, 0.05, 0.2, 0.05] : [0.5, 0.05, 0.4, 0.05]
      const score = weights[0] * policyCov + weights[1] * invCov + weights[2] * hygiene + weights[3] * reviewCov
      return { score: Math.round(score * 100), policyCov, invCov, hygiene, reviewCov, policies: pols }
    }
    const compliance = { NIST: fw('NIST'), ISO: fw('ISO'), OWASP: fw('OWASP'), ATLAS: fw('ATLAS') }

    return { registered, shadowOpen, shadowAll, mcpActive, pendingIntake, openAlerts, compliance }
  }, [state])
}
