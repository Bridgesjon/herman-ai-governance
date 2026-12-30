import { useMemo, useState } from 'react'
import { Rocket, CheckCircle2, XCircle, CircleDashed, Download, ArrowRight } from 'lucide-react'
import { Badge, Card, PageHeader, StageBadge, TagList, cx, type Tone } from '../components/ui'
import { FeatureTabs } from '../components/quality'
import { useStore } from '../lib/store'
import { useQuality } from '../lib/qualityStore'
import { FEATURES, assessLaunch, computeRun, feature, pct, type FeatureId, type LaunchCall, type QualityBar } from '../lib/quality'
import { download, timeAgo } from '../lib/util'

const CALL_TONE: Record<LaunchCall, Tone> = { Go: 'green', 'Conditional Go': 'amber', 'No-go': 'red' }
const EDITABLE: Partial<Record<keyof QualityBar, { step: number; pctFmt?: boolean }>> = {
  accuracy: { step: 0.01, pctFmt: true }, macroF1: { step: 0.01 }, judgeKappa: { step: 0.05 }, labelKappa: { step: 0.05 },
  spotAcc: { step: 0.05, pctFmt: true }, goldenN: { step: 20 }, latencyP95: { step: 100 }, costPer1k: { step: 0.1 },
}

function useAssessment(fid: FeatureId) {
  const { state: gov } = useStore()
  const { state } = useQuality()
  return useMemo(() => {
    const f = feature(fid)
    const runs = state.runs.filter((r) => r.featureId === fid)
    const runRec = runs[runs.length - 1] ?? null
    const threshold = state.threshold[fid]
    const run = runRec ? computeRun(runRec, threshold) : null
    const accepted = state.batches.filter((b) => b.featureId === fid && b.status === 'Accepted')
    const stage = gov.intake.find((r) => r.id === f.intakeId)?.stage
    return { f, runRec, run, stage, threshold, ...assessLaunch(f, state.bars[fid], run, runRec?.n ?? 0, threshold, accepted[accepted.length - 1] ?? null, stage) }
  }, [fid, state, gov.intake])
}

function CallBadge({ fid }: { fid: FeatureId }) {
  const a = useAssessment(fid)
  return <Badge tone={CALL_TONE[a.recommendation]} className="ml-1">{a.recommendation}</Badge>
}

export default function Launch({ params }: { params: URLSearchParams }) {
  const fid = (FEATURES.some((x) => x.id === params.get('f')) ? params.get('f') : 'copy') as FeatureId
  const { state, actions } = useQuality()
  const a = useAssessment(fid)
  const { f, run, runRec, stage } = a
  const bar = state.bars[fid]
  const defaultRationale = a.recommendation === 'Go'
    ? `All quality bars met on ${runRec?.id}.`
    : a.recommendation === 'Conditional Go'
      ? `Blocking bars met. Ship with conditions: ${a.softFail.map((r) => r.label).join('; ')}.`
      : `Blocking gaps: ${a.blockingFail.map((r) => r.label).join('; ')}.`
  const [rationale, setRationale] = useState('')
  const decisions = state.decisions.filter((d) => d.featureId === fid)

  const exportMemo = () => {
    const lines = [
      `# Launch review: ${f.name} (${f.intakeId})`, '', `Owner: ${f.owner}`, `Evidence run: ${runRec?.id ?? 'none'} · prompt ${runRec?.versionId ?? '-'} · ${runRec?.n ?? 0} gold items`,
      `Recommendation: **${a.recommendation}**`, '', '| Criterion | Target | Evidence | Result | Blocking |', '|---|---|---|---|---|',
      ...a.rows.map((r) => `| ${r.label} | ${r.target} | ${r.value} | ${r.pass === true ? 'PASS' : r.pass === false ? 'FAIL' : 'MISSING'} | ${r.blocking ? 'yes' : 'no'} |`),
      '', `Framework evidence: ${Array.from(new Set(a.rows.flatMap((r) => r.tags))).join(', ')}`,
      '', '## Decisions', ...decisions.map((d) => `- ${d.at} ${d.id}: ${d.decision} (recommended ${d.recommended}) — ${d.rationale}`),
    ]
    download(`launch-review-${f.id}.md`, lines.join('\n'), 'text/markdown')
  }

  const decide = (call: LaunchCall) => {
    if (!runRec) return
    actions.recordDecision(fid, call, a.recommendation, rationale || defaultRationale, runRec.id)
    setRationale('')
  }

  return (
    <>
      <PageHeader icon={<Rocket className="h-5 w-5" />} title="Launch Readiness"
        subtitle={'Agree up front on what "good enough to launch" means, measure every AI feature against it, and bring the evidence and a go/no-go recommendation to the decision.'}
        actions={<button className="btn-secondary btn-xs" onClick={exportMemo}><Download className="h-3.5 w-3.5" /> Export launch memo</button>} />
      <FeatureTabs page="launch" active={fid} extra={(id) => <CallBadge fid={id} />} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card className="xl:col-span-2" title="Quality bar vs. evidence" subtitle={`Latest evidence: ${runRec ? `${runRec.id} · prompt ${runRec.versionId} · ${runRec.n} items · ${timeAgo(runRec.at)}` : 'no eval run yet'}`} bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Criterion</th><th className="th">Target</th><th className="th text-right">Evidence</th><th className="th">Result</th><th className="th">Source</th></tr></thead>
              <tbody>
                {a.rows.map((r) => {
                  const ed = r.key !== 'redteam' ? EDITABLE[r.key] : undefined
                  return (
                    <tr key={r.key}>
                      <td className="td">
                        <div className="text-sm text-slate-200">{r.label} {r.blocking ? <Badge tone="slate">blocking</Badge> : <Badge tone="sky">advisory</Badge>}</div>
                        <div className="mt-1"><TagList tags={r.tags} /></div>
                      </td>
                      <td className="td">
                        {ed && r.key !== 'redteam' ? (
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-slate-500">{r.target.slice(0, 1)}</span>
                            <input type="number" step={ed.step} className="input !w-24 !py-1 text-xs" value={bar[r.key as keyof QualityBar]}
                              onChange={(e) => actions.setBar(fid, r.key as keyof QualityBar, +e.target.value)} />
                          </div>
                        ) : <span className="text-xs text-slate-400">{r.target}</span>}
                      </td>
                      <td className="td text-right tabular-nums text-sm">{r.key === 'redteam' && stage ? <StageBadge stage={stage} /> : r.value}</td>
                      <td className="td">
                        {r.pass === true ? <span className="flex items-center gap-1 text-xs text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Pass</span>
                          : r.pass === false ? <span className="flex items-center gap-1 text-xs text-rose-300"><XCircle className="h-4 w-4" /> Fail</span>
                            : <span className="flex items-center gap-1 text-xs text-slate-500"><CircleDashed className="h-4 w-4" /> Missing</span>}
                      </td>
                      <td className="td"><a href={r.href} className="text-xs text-sky-400 hover:underline whitespace-nowrap">{r.source} →</a></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card title="Recommendation">
            <div className={cx('rounded-lg p-4 text-center ring-1 ring-inset', a.recommendation === 'Go' ? 'bg-emerald-500/10 ring-emerald-500/30' : a.recommendation === 'No-go' ? 'bg-rose-500/10 ring-rose-500/30' : 'bg-amber-500/10 ring-amber-500/30')}>
              <div className={cx('text-3xl font-bold', a.recommendation === 'Go' ? 'text-emerald-300' : a.recommendation === 'No-go' ? 'text-rose-300' : 'text-amber-300')}>{a.recommendation}</div>
              <div className="mt-1 text-xs text-slate-400">{a.rows.filter((r) => r.pass).length}/{a.rows.length} criteria met · {a.blockingFail.length} blocking gaps</div>
            </div>
            {(a.blockingFail.length > 0 || a.softFail.length > 0) && (
              <div className="mt-3 space-y-1">
                <div className="text-[11px] uppercase tracking-wider text-slate-500">To reach Go</div>
                {[...a.blockingFail, ...a.softFail].map((r) => (
                  <a key={r.key} href={r.href} className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-sky-300"><ArrowRight className="h-3 w-3 shrink-0" />{r.label}: {r.value} (target {r.target})</a>
                ))}
              </div>
            )}
            {run && <div className="mt-3 text-[11px] text-slate-500">Accuracy {pct(run.accuracy, 1)} · judge κ {run.judge.kappa.toFixed(2)} @ {a.threshold.toFixed(2)}</div>}
          </Card>

          <Card title="Record the decision" subtitle={`Intake ${f.intakeId}${stage ? ` is in ${stage}` : ''}`}>
            <textarea className="input text-xs" rows={3} placeholder={defaultRationale} value={rationale} onChange={(e) => setRationale(e.target.value)} />
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['Go', 'Conditional Go', 'No-go'] as LaunchCall[]).map((c) => (
                <button key={c} disabled={!runRec} onClick={() => decide(c)}
                  className={cx('btn btn-xs justify-center', c === 'Go' ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : c === 'No-go' ? 'bg-rose-600/90 hover:bg-rose-500 text-white' : 'bg-amber-600 hover:bg-amber-500 text-white', c === a.recommendation && 'ring-2 ring-white/60')}>{c}</button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">A Go or Conditional Go moves the intake request out of the Eval gate and adds the system to the AI inventory.</p>
            <div className="mt-2"><TagList tags={['NIST:MANAGE 1.1', 'ISO:A.6.2.5']} /></div>
          </Card>
        </div>
      </div>

      <Card title="Decision log" subtitle="Audit trail of launch calls with the evidence run they relied on" bodyClass="p-0">
        <table className="w-full">
          <thead><tr><th className="th">Decision</th><th className="th">Feature</th><th className="th">Call</th><th className="th">Recommended</th><th className="th">Evidence</th><th className="th">Rationale</th><th className="th">When</th></tr></thead>
          <tbody>
            {state.decisions.map((d) => (
              <tr key={d.id}>
                <td className="td font-mono text-xs">{d.id}</td>
                <td className="td text-sm">{feature(d.featureId).name}</td>
                <td className="td"><Badge tone={CALL_TONE[d.decision]}>{d.decision}</Badge></td>
                <td className="td"><Badge tone={CALL_TONE[d.recommended]}>{d.recommended}</Badge>{d.decision !== d.recommended && <span className="ml-1 text-[11px] text-amber-300">override</span>}</td>
                <td className="td font-mono text-xs text-sky-300">{d.runId}</td>
                <td className="td text-xs text-slate-400 max-w-md">{d.rationale}</td>
                <td className="td text-xs text-slate-500">{timeAgo(d.at)}</td>
              </tr>
            ))}
            {!state.decisions.length && <tr><td colSpan={7} className="td text-center text-xs text-slate-500">No launch decisions recorded yet.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  )
}
