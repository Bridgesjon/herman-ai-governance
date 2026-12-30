import { useMemo } from 'react'
import { useStore } from './store'
import { useQuality } from './qualityStore'
import { useGrc } from './grcStore'
import { CONTROLS } from './grc'
import { FEATURES, assessLaunch, computeRun, type FeatureId, type LaunchCall } from './quality'
import { useReg } from './useReg'
import { OBJECTIVES, evalSignal, simulate, vulnOf, type Objective, type Sim, type SignalState } from './fair'

export interface RiskView {
  o: Objective
  appetite: number
  signals: SignalState[]
  gaps: SignalState[]
  vuln: number
  inherentVuln: number
  residual: Sim
  inherent: Sim
  fixes: { s: SignalState; reduction: number }[]
  regUnmet: { obId: string; regId: string; citation: string; text: string; status: string }[]
  lmFactor: number
  out: boolean
  gapSig: string
  treatment: 'No open gaps' | 'Proposed' | 'Accepted' | 'Mitigating' | 'Rejected' | 'Expired' | 'Re-review'
  decision?: ReturnType<typeof useGrc>['state']['riskDecisions'][number]
}

export function useRisk() {
  const gov = useStore()
  const q = useQuality()
  const grc = useGrc()
  const launch = useMemo(() => Object.fromEntries(FEATURES.map((f) => {
    const runs = q.state.runs.filter((r) => r.featureId === f.id)
    const runRec = runs[runs.length - 1]
    const th = q.state.threshold[f.id]
    const run = runRec ? computeRun(runRec, th) : null
    const accepted = q.state.batches.filter((b) => b.featureId === f.id && b.status === 'Accepted')
    const stage = gov.state.intake.find((r) => r.id === f.intakeId)?.stage
    return [f.id, assessLaunch(f, q.state.bars[f.id], run, runRec?.n ?? 0, th, accepted[accepted.length - 1] ?? null, stage).recommendation]
  })) as Record<FeatureId, LaunchCall>, [q.state, gov.state.intake])

  const reg = useReg()
  const title = (id: string) => CONTROLS.find((c) => c.id === id)?.title ?? id
  const sims = useMemo(() => OBJECTIVES.map((o) => {
    const signals = o.signals.map((s) => evalSignal(s, { controls: grc.current, launch, gw: gov.state.policies }, title))
    const regUnmet = reg.filter((r) => r.applicable).flatMap((r) => r.obligations.filter((x) => x.o.objectives.includes(o.id) && (x.status === 'Gap' || x.status === 'Failing')).map((x) => ({ obId: x.o.id, regId: r.u.id, citation: x.o.citation, text: x.o.text, status: x.status })))
    const lmFactor = 1 + Math.min(0.8, 0.1 * regUnmet.length)
    const om = { ...o, lm: { min: o.lm.min * lmFactor, ml: o.lm.ml * lmFactor, max: o.lm.max * lmFactor } }
    const vuln = vulnOf(signals)
    const inherentVuln = vulnOf(signals.map((s) => ({ ...s, gap: 1 })))
    const residual = simulate(om, vuln)
    const gaps = signals.filter((s) => s.gap > 0)
    const fixes = gaps.map((s) => ({ s, reduction: residual.mean - simulate(om, vulnOf(signals.map((x) => (x === s ? { ...x, gap: 0 } : x)))).mean })).sort((a, b) => b.reduction - a.reduction)
    return { o, signals, gaps, vuln, inherentVuln, residual, inherent: simulate(om, inherentVuln), fixes, regUnmet, lmFactor, gapSig: gaps.map((g) => `${g.key}:${g.gap}`).join(',') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [grc.current, launch, gov.state.policies, reg])

  return useMemo(() => sims.map((s): RiskView => {
    const appetite = grc.state.appetite[s.o.id] ?? s.o.appetite
    const decision = grc.state.riskDecisions.find((d) => d.riskId === s.o.riskId)
    const treatment: RiskView['treatment'] = !s.gaps.length ? 'No open gaps'
      : !decision ? 'Proposed'
        : decision.expiresAt && new Date(decision.expiresAt).getTime() < Date.now() ? 'Expired'
          : decision.gapSig !== s.gapSig ? 'Re-review'
            : decision.decision === 'Accept' ? 'Accepted' : decision.decision === 'Mitigate' ? 'Mitigating' : 'Rejected'
    return { ...s, appetite, out: s.residual.mean > appetite, decision, treatment }
  }), [sims, grc.state.appetite, grc.state.riskDecisions])
}
