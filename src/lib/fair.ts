import type { Policy } from './types'
import type { CheckResult } from './grc'
import { rng, type FeatureId, type LaunchCall } from './quality'

export type Signal =
  | { kind: 'control'; id: string; weight: number }
  | { kind: 'launch'; featureId: FeatureId; weight: number }
  | { kind: 'gateway'; id: string; weight: number }

export interface Range { min: number; ml: number; max: number }
export interface Objective {
  id: string
  riskId: string
  title: string
  system: string
  owner: string
  goal: string
  category: 'Confidentiality' | 'Integrity' | 'Quality' | 'Compliance' | 'Cost & availability'
  scenario: string
  exposure: string
  tef: Range
  lm: Range
  appetite: number
  signals: Signal[]
}

const O = (o: Objective) => o
export const OBJECTIVES: Objective[] = [
  O({ id: 'OBJ-01', riskId: 'RSK-01', title: 'Client contracts stay confidential', system: 'Contract Redline Assistant', owner: 'Legal · N. Shah', goal: 'Cut counsel review time 40% without exposing client contracts', category: 'Confidentiality',
    scenario: 'Confidential contract text is exposed through the redline RAG stack or AI data stores', exposure: 'Confidential data · 140 legal users · RAG over 38k contracts',
    tef: { min: 1, ml: 4, max: 12 }, lm: { min: 150_000, ml: 600_000, max: 3_000_000 }, appetite: 500_000,
    signals: [{ kind: 'control', id: 'HC-02', weight: 0.2 }, { kind: 'control', id: 'HC-03', weight: 0.25 }, { kind: 'control', id: 'HC-01', weight: 0.15 }, { kind: 'control', id: 'HC-10', weight: 0.1 }, { kind: 'launch', featureId: 'redline', weight: 0.1 }, { kind: 'gateway', id: 'POL-002', weight: 0.1 }, { kind: 'control', id: 'HC-16', weight: 0.1 }] }),
  O({ id: 'OBJ-02', riskId: 'RSK-02', title: 'Critical incidents are never under-prioritized', system: 'Incident Auto-Triage Agent', owner: 'SecOps · M. Chen', goal: 'Auto-triage 70% of alerts while catching every true Critical', category: 'Integrity',
    scenario: 'A real compromise is triaged as Medium/Benign and response is delayed', exposure: 'Internal data · 24/7 SOC queue · writes to ServiceNow',
    tef: { min: 2, ml: 6, max: 15 }, lm: { min: 50_000, ml: 250_000, max: 2_000_000 }, appetite: 750_000,
    signals: [{ kind: 'launch', featureId: 'triage', weight: 0.35 }, { kind: 'control', id: 'HC-05', weight: 0.15 }, { kind: 'control', id: 'HC-11', weight: 0.2 }, { kind: 'control', id: 'HC-13', weight: 0.15 }] }),
  O({ id: 'OBJ-03', riskId: 'RSK-03', title: 'Marketing never publishes unsubstantiated claims', system: 'Marketing Copy Generator', owner: 'Marketing · C. Diaz', goal: 'Ship 3× more campaign variants with zero claims violations', category: 'Compliance',
    scenario: 'Generated copy with a guarantee or unverified comparison is published', exposure: 'Public data · 60 marketers · external publication',
    tef: { min: 3, ml: 10, max: 25 }, lm: { min: 10_000, ml: 60_000, max: 750_000 }, appetite: 400_000,
    signals: [{ kind: 'launch', featureId: 'copy', weight: 0.4 }, { kind: 'control', id: 'HC-14', weight: 0.2 }, { kind: 'control', id: 'HC-11', weight: 0.1 }] }),
  O({ id: 'OBJ-04', riskId: 'RSK-04', title: 'AI agents act only within granted permissions', system: 'Agents & MCP tools', owner: 'Platform Security · A. Rivera', goal: 'Let agents use MCP tools without excessive agency', category: 'Integrity',
    scenario: 'An agent performs an unapproved write or uses an ungranted tool', exposure: '6 MCP servers · write scopes on Jira, ServiceNow, GitHub',
    tef: { min: 2, ml: 8, max: 20 }, lm: { min: 50_000, ml: 300_000, max: 2_500_000 }, appetite: 1_500_000,
    signals: [{ kind: 'control', id: 'HC-04', weight: 0.25 }, { kind: 'control', id: 'HC-11', weight: 0.2 }, { kind: 'gateway', id: 'POL-006', weight: 0.15 }, { kind: 'gateway', id: 'POL-007', weight: 0.15 }, { kind: 'control', id: 'HC-13', weight: 0.1 }] }),
  O({ id: 'OBJ-05', riskId: 'RSK-05', title: 'Sensitive data never leaves through unapproved AI', system: 'Enterprise AI usage', owner: 'CISO office · J. Park', goal: 'Enable AI for every employee with no unmanaged data egress', category: 'Confidentiality',
    scenario: 'Employees paste regulated or secret data into unapproved or unguarded AI tools', exposure: '4,200 employees · 12 registered tools · shadow AI discovery',
    tef: { min: 5, ml: 15, max: 40 }, lm: { min: 20_000, ml: 150_000, max: 1_500_000 }, appetite: 1_000_000,
    signals: [{ kind: 'control', id: 'HC-12', weight: 0.3 }, { kind: 'control', id: 'HC-02', weight: 0.1 }, { kind: 'gateway', id: 'POL-001', weight: 0.15 }, { kind: 'gateway', id: 'POL-002', weight: 0.15 }, { kind: 'gateway', id: 'POL-010', weight: 0.15 }, { kind: 'control', id: 'HC-06', weight: 0.05 }, { kind: 'control', id: 'HC-16', weight: 0.1 }] }),
  O({ id: 'OBJ-06', riskId: 'RSK-06', title: 'AI spend and availability stay within budget', system: 'AI gateway & providers', owner: 'AI Platform · S. Okafor', goal: 'Keep inference spend under plan with 99.9% gateway availability', category: 'Cost & availability',
    scenario: 'Runaway agents, leaked keys or unmanaged changes cause cost spikes or outages', exposure: '1.2M requests/day · 4 model providers',
    tef: { min: 4, ml: 12, max: 30 }, lm: { min: 5_000, ml: 40_000, max: 300_000 }, appetite: 250_000,
    signals: [{ kind: 'gateway', id: 'POL-009', weight: 0.3 }, { kind: 'control', id: 'HC-07', weight: 0.15 }, { kind: 'control', id: 'HC-10', weight: 0.15 }, { kind: 'control', id: 'HC-06', weight: 0.05 }] }),
]

export const BASE_VULN = 0.04

export interface SignalContext { controls: Record<string, CheckResult>; launch: Record<FeatureId, LaunchCall>; gw: Policy[] }
export interface SignalState { signal: Signal; key: string; label: string; detail: string; gap: number; href: string }

export function evalSignal(s: Signal, x: SignalContext, controlTitle: (id: string) => string): SignalState {
  if (s.kind === 'control') {
    const r = x.controls[s.id]
    return { signal: s, key: s.id, label: `${s.id} ${controlTitle(s.id)}`, detail: r?.detail ?? 'not evaluated', gap: r?.status === 'pass' ? 0 : 1, href: `#/compliance?c=${s.id}` }
  }
  if (s.kind === 'launch') {
    const call = x.launch[s.featureId]
    return { signal: s, key: `launch:${s.featureId}`, label: `Launch readiness (${s.featureId})`, detail: `Current recommendation: ${call}`, gap: call === 'Go' ? 0 : call === 'Conditional Go' ? 0.5 : 1, href: `#/launch?f=${s.featureId}` }
  }
  const p = x.gw.find((g) => g.id === s.id)
  return { signal: s, key: s.id, label: `${s.id} ${p?.name ?? ''}`, detail: p?.enabled ? 'Enforced at the AI gateway' : 'Disabled at the AI gateway', gap: p?.enabled ? 0 : 1, href: `#/pac?tab=gateway&p=${s.id}` }
}

export const vulnOf = (states: { signal: Signal; gap: number }[]) => Math.min(0.95, BASE_VULN + states.reduce((a, s) => a + s.signal.weight * s.gap, 0))

function tri(r: () => number, { min, ml, max }: Range) {
  const u = r()
  const c = (ml - min) / (max - min)
  return u < c ? min + Math.sqrt(u * (max - min) * (ml - min)) : max - Math.sqrt((1 - u) * (max - min) * (max - ml))
}
function poisson(r: () => number, lambda: number) {
  const L = Math.exp(-lambda)
  let k = 0, p = 1
  do { k++; p *= r() } while (p > L)
  return k - 1
}

export const LEC_POINTS = [10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000]

export interface Sim { mean: number; p50: number; p90: number; lef: number; exceed: number[] }
export function simulate(o: Objective, vuln: number, n = 3000): Sim {
  const r = rng(o.id)
  const losses = new Float64Array(n)
  let events = 0
  for (let i = 0; i < n; i++) {
    const k = poisson(r, tri(r, o.tef) * vuln)
    events += k
    let s = 0
    for (let j = 0; j < k; j++) s += tri(r, o.lm)
    losses[i] = s
  }
  const sorted = Array.from(losses).sort((a, b) => a - b)
  const mean = sorted.reduce((a, b) => a + b, 0) / n
  return { mean, p50: sorted[Math.floor(n * 0.5)], p90: sorted[Math.floor(n * 0.9)], lef: events / n, exceed: LEC_POINTS.map((x) => sorted.filter((v) => v > x).length / n) }
}

export const usd = (x: number) => (x >= 1_000_000 ? `$${(x / 1_000_000).toFixed(x >= 10_000_000 ? 0 : 1)}M` : x >= 1000 ? `$${Math.round(x / 1000)}k` : `$${Math.round(x)}`)

export function objectiveYaml(o: Objective, appetite: number) {
  const sig = (s: Signal) => s.kind === 'control' ? `control: ${s.id}` : s.kind === 'launch' ? `launch_readiness: ${s.featureId}` : `gateway_policy: ${s.id}`
  return [
    `id: ${o.id}`, `objective: ${o.title}`, `system: ${o.system}`, `owner: ${o.owner}`, `business_goal: ${o.goal}`, `category: ${o.category.toLowerCase()}`,
    'risk_appetite:', `  max_annual_loss_usd: ${appetite}`,
    'loss_scenario:', `  description: ${o.scenario}`, `  exposure: ${o.exposure}`,
    '  threat_event_frequency_per_year: {min: ' + o.tef.min + ', most_likely: ' + o.tef.ml + ', max: ' + o.tef.max + '}',
    '  loss_magnitude_usd: {min: ' + o.lm.min + ', most_likely: ' + o.lm.ml + ', max: ' + o.lm.max + '}',
    'depends_on:  # implementation evidence captured by Herman',
    ...o.signals.map((s) => `  - ${sig(s)}  # weight ${s.weight}`),
  ].join('\n')
}
