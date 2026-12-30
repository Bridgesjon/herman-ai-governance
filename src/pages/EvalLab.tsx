import { useEffect, useMemo, useRef, useState } from 'react'
import { FlaskConical, Play, Scale, Users, ArrowRight, CheckCircle2, XCircle } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, PageHeader, TagList, cx } from '../components/ui'
import { FeatureTabs, Metric } from '../components/quality'
import { useQuality } from '../lib/qualityStore'
import { computeRun, feature, pct, routing, type FeatureId } from '../lib/quality'
import { timeAgo } from '../lib/util'

const TT = { background: '#0f172a', border: '1px solid #334155', borderRadius: 6, fontSize: 12 }

export default function EvalLab({ params }: { params: URLSearchParams }) {
  const fid = (params.get('f') as FeatureId) || 'triage'
  const f = feature(fid) ?? feature('triage')
  const { state, actions, goldenN } = useQuality()
  const runs = state.runs.filter((r) => r.featureId === f.id)
  const latest = runs[runs.length - 1]
  const [viewId, setViewId] = useState<string | null>(null)
  const viewRun = runs.find((r) => r.id === viewId) ?? latest
  const [version, setVersion] = useState(f.versions[f.versions.length - 1].id)
  const [progress, setProgress] = useState<number | null>(null)
  const [minConf, setMinConf] = useState(0.7)
  const timer = useRef<number | null>(null)
  const threshold = state.threshold[f.id]
  const bar = state.bars[f.id]
  const n = goldenN(f.id)

  const res = useMemo(() => (viewRun ? computeRun(viewRun, threshold) : null), [viewRun, threshold])
  const route = res ? routing(res.preds, minConf) : null
  const v = f.versions.find((x) => x.id === version)!
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current) }, [])

  const run = () => {
    setProgress(0)
    let i = 0
    timer.current = window.setInterval(() => {
      i += Math.max(1, Math.round(n / 18))
      if (i >= n) {
        window.clearInterval(timer.current!)
        setProgress(null)
        setViewId(actions.runEval(f.id, version))
      } else setProgress(i)
    }, 70)
  }

  const failures = res ? res.preds.filter((p) => !p.correct).slice(0, 6) : []
  const judgeDisagree = res ? res.preds.filter((p) => (p.judgeScore >= threshold) !== p.correct).slice(0, 4) : []

  return (
    <>
      <PageHeader icon={<FlaskConical className="h-5 w-5" />} title="Eval Lab"
        subtitle="Run prompt versions against human-verified golden sets, measure accuracy and agreement, and calibrate the LLM judge against human reviewers before anything ships."
        actions={<a href={`#/launch?f=${f.id}`} className="btn-secondary btn-xs">Launch readiness <ArrowRight className="h-3.5 w-3.5" /></a>} />
      <FeatureTabs page="evals" active={f.id} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card title="Run an evaluation" subtitle={f.task}>
          <div className="space-y-3">
            <div>
              <label className="label">Test set</label>
              <div className="flex items-center justify-between rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
                <span className="font-mono text-slate-200">{f.testSet}</span>
                <span className="text-xs text-slate-400">{n} human-verified items</span>
              </div>
              <a href={`#/labeling?f=${f.id}`} className="mt-1 inline-block text-[11px] text-sky-400 hover:underline">Grow the golden set from Labeling Ops →</a>
            </div>
            <div>
              <label className="label">Prompt version</label>
              <select className="input" value={version} onChange={(e) => setVersion(e.target.value)}>
                {f.versions.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.title}</option>)}
              </select>
              <pre className="mt-2 whitespace-pre-wrap rounded-md bg-slate-950 border border-slate-800 p-2 text-[11px] text-slate-400 font-mono leading-relaxed">{v.prompt}</pre>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Judge</span><span className="font-mono">{f.judge}</span></div>
            {progress !== null ? (
              <div>
                <div className="h-2 rounded bg-slate-800 overflow-hidden"><div className="h-full bg-sky-500 transition-all" style={{ width: `${(progress / n) * 100}%` }} /></div>
                <div className="mt-1 text-[11px] text-slate-500">Scoring {progress}/{n} items with model + judge…</div>
              </div>
            ) : (
              <button className="btn-primary w-full justify-center" onClick={run}><Play className="h-4 w-4" /> Run eval on {n} items</button>
            )}
          </div>
        </Card>

        <div className="xl:col-span-2 space-y-3">
          {res && viewRun && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <Badge tone="sky">{viewRun.id}</Badge> {f.name} · prompt <span className="font-mono text-slate-200">{viewRun.versionId}</span> · {viewRun.n} items · {timeAgo(viewRun.at)}
                {viewRun.id !== latest.id && <button className="text-sky-400 hover:underline" onClick={() => setViewId(null)}>view latest</button>}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Metric label="Accuracy" value={pct(res.accuracy, 1)} sub={`bar ≥ ${pct(bar.accuracy)}`} pass={res.accuracy >= bar.accuracy} />
                <Metric label="Macro F1" value={res.macroF1.toFixed(3)} sub={`bar ≥ ${bar.macroF1.toFixed(2)}`} pass={res.macroF1 >= bar.macroF1} />
                <Metric label="Cohen κ vs gold" value={res.kappaGold.toFixed(3)} sub="chance-corrected agreement" />
                <Metric label="Judge ↔ human κ" value={res.judge.kappa.toFixed(3)} sub={`threshold ${threshold.toFixed(2)} · bar ≥ ${bar.judgeKappa.toFixed(2)}`} pass={res.judge.kappa >= bar.judgeKappa} />
                <Metric label="p95 latency" value={`${res.latencyP95} ms`} sub={`bar ≤ ${bar.latencyP95} ms`} pass={res.latencyP95 <= bar.latencyP95} />
                <Metric label="Cost / 1k req" value={`$${res.costPer1k.toFixed(2)}`} sub={`bar ≤ $${bar.costPer1k.toFixed(2)}`} pass={res.costPer1k <= bar.costPer1k} />
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">Evidence for <TagList tags={['NIST:MEASURE 2.5', 'NIST:MEASURE 2.3', 'ISO:A.6.2.4']} /></div>
            </>
          )}
        </div>
      </div>

      {res && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
            <Card title="Per-class precision & recall" subtitle="Macro averages protect the rare, high-stakes classes">
              <table className="w-full">
                <thead><tr><th className="th">Class</th><th className="th text-right">Precision</th><th className="th text-right">Recall</th><th className="th text-right">F1</th><th className="th text-right">Support</th></tr></thead>
                <tbody>
                  {res.perClass.map((c) => (
                    <tr key={c.label}>
                      <td className="td text-slate-200">{c.label}</td>
                      <td className="td text-right tabular-nums">{c.precision.toFixed(2)}</td>
                      <td className={cx('td text-right tabular-nums', c.recall < 0.8 && 'text-rose-300')}>{c.recall.toFixed(2)}</td>
                      <td className="td text-right tabular-nums">{c.f1.toFixed(2)}</td>
                      <td className="td text-right tabular-nums text-slate-500">{c.support}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card title="Confusion matrix" subtitle="Rows = human gold label · columns = model prediction">
              <div className="overflow-x-auto">
                <table className="text-xs">
                  <thead><tr><th className="th" />{f.labels.map((l) => <th key={l} className="th text-center">{l}</th>)}</tr></thead>
                  <tbody>
                    {res.confusion.map((row, i) => {
                      const tot = row.reduce((a, b) => a + b, 0) || 1
                      return (
                        <tr key={i}>
                          <td className="td text-slate-300 whitespace-nowrap">{f.labels[i]}</td>
                          {row.map((c, j) => (
                            <td key={j} className="td text-center tabular-nums" style={{ background: i === j ? `rgba(16,185,129,${(c / tot) * 0.5})` : c ? `rgba(244,63,94,${0.12 + (c / tot) * 0.6})` : undefined }}>{c}</td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
            <Card className="xl:col-span-2" title={<span className="flex items-center gap-2"><Scale className="h-4 w-4 text-violet-300" /> LLM judge calibration</span>}
              subtitle="Human reviewers graded every output pass/fail. Tune the judge's pass threshold until it agrees with them."
              actions={<button className="btn-primary btn-xs" disabled={Math.abs(res.bestThreshold - threshold) < 0.001} onClick={() => actions.applyThreshold(f.id, res.bestThreshold)}>Apply best ({res.bestThreshold.toFixed(2)})</button>}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-slate-400 mb-1">Judge ↔ human κ by threshold</div>
                  <div className="h-44">
                    <ResponsiveContainer>
                      <LineChart data={res.judgeCurve} margin={{ left: -20, right: 8, top: 5 }}>
                        <CartesianGrid stroke="#1e293b" />
                        <XAxis dataKey="t" stroke="#64748b" fontSize={10} />
                        <YAxis stroke="#64748b" fontSize={10} domain={[-0.2, 1]} />
                        <Tooltip contentStyle={TT} />
                        <ReferenceLine y={bar.judgeKappa} stroke="#f59e0b" strokeDasharray="4 4" />
                        <ReferenceLine x={+threshold.toFixed(2)} stroke="#38bdf8" />
                        <Line dataKey="kappa" stroke="#a78bfa" strokeWidth={2} dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-1">Judge score distribution by human verdict</div>
                  <div className="h-44">
                    <ResponsiveContainer>
                      <BarChart data={res.hist} margin={{ left: -20, right: 8, top: 5 }}>
                        <CartesianGrid stroke="#1e293b" />
                        <XAxis dataKey="bin" stroke="#64748b" fontSize={10} />
                        <YAxis stroke="#64748b" fontSize={10} allowDecimals={false} />
                        <Tooltip contentStyle={TT} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="pass" name="Human: pass" stackId="a" fill="#10b981" />
                        <Bar dataKey="fail" name="Human: fail" stackId="a" fill="#f43f5e" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
              <div className="mt-3">
                <label className="label">Judge pass threshold: <span className="font-mono text-slate-200">{threshold.toFixed(2)}</span></label>
                <input type="range" min={0.1} max={0.9} step={0.05} value={threshold} onChange={(e) => actions.setThreshold(f.id, +e.target.value)} className="w-full accent-violet-500" />
                <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                  <div className="rounded bg-slate-950 p-2"><div className="text-slate-500">κ</div><div className={cx('font-semibold', res.judge.kappa >= bar.judgeKappa ? 'text-emerald-300' : 'text-rose-300')}>{res.judge.kappa.toFixed(3)}</div></div>
                  <div className="rounded bg-slate-950 p-2"><div className="text-slate-500">Raw agreement</div><div className="font-semibold text-slate-200">{pct(res.judge.agreement, 1)}</div></div>
                  <div className="rounded bg-slate-950 p-2"><div className="text-slate-500">False pass (risky)</div><div className="font-semibold text-rose-300">{res.judge.falsePass}</div></div>
                  <div className="rounded bg-slate-950 p-2"><div className="text-slate-500">False fail (noisy)</div><div className="font-semibold text-amber-300">{res.judge.falseFail}</div></div>
                </div>
              </div>
            </Card>

            <Card title={<span className="flex items-center gap-2"><Users className="h-4 w-4 text-sky-300" /> Human-in-the-loop routing</span>} subtitle="Send low-confidence cases to people; automate the rest">
              <label className="label">Auto-handle when confidence ≥ <span className="font-mono text-slate-200">{minConf.toFixed(2)}</span></label>
              <input type="range" min={0.3} max={0.95} step={0.05} value={minConf} onChange={(e) => setMinConf(+e.target.value)} className="w-full accent-sky-500" />
              {route && (
                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-slate-400">Automated</span><span className="font-semibold text-slate-100">{pct(route.autoRate)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Accuracy on automated</span><span className={cx('font-semibold', route.autoAcc >= bar.accuracy ? 'text-emerald-300' : 'text-rose-300')}>{pct(route.autoAcc, 1)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Routed to human review</span><span className="font-semibold text-amber-300">{route.toHuman} / {res.preds.length}</span></div>
                  <div className="h-2 rounded bg-slate-800 overflow-hidden flex"><div className="bg-sky-500" style={{ width: pct(route.autoRate) }} /><div className="bg-amber-500 flex-1" /></div>
                  <p className="text-[11px] text-slate-500">Raising the bar sends more hard cases to people and lifts accuracy on what is automated.</p>
                  <TagList tags={['NIST:MAP 3.5']} />
                </div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card title="Error analysis" subtitle="Misclassified gold items and judge/human disagreements">
              <div className="space-y-2">
                {failures.map((p) => (
                  <div key={p.idx} className="rounded-md border border-slate-800 bg-slate-950 p-2 text-xs">
                    <div className="text-slate-200">{p.text}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5"><Badge tone="green">gold: {p.gold}</Badge><Badge tone="red">model: {p.pred}</Badge><Badge>conf {p.confidence.toFixed(2)}</Badge>{p.hard && <Badge tone="amber">hard case</Badge>}</div>
                  </div>
                ))}
                {judgeDisagree.length > 0 && <div className="pt-2 text-[11px] uppercase tracking-wider text-slate-500">Judge disagrees with human</div>}
                {judgeDisagree.map((p) => (
                  <div key={`j${p.idx}`} className="rounded-md border border-violet-500/20 bg-slate-950 p-2 text-xs flex items-start gap-2">
                    {p.correct ? <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" /> : <XCircle className="h-4 w-4 text-rose-400 shrink-0" />}
                    <div><div className="text-slate-300">{p.text}</div><div className="text-slate-500">Human: {p.correct ? 'pass' : 'fail'} · judge score {p.judgeScore.toFixed(2)} → {p.judgeScore >= threshold ? 'pass' : 'fail'}</div></div>
                  </div>
                ))}
              </div>
            </Card>
            <Card title="Run history" subtitle="Compare prompt versions on the same golden set">
              <table className="w-full">
                <thead><tr><th className="th">Run</th><th className="th">Prompt</th><th className="th text-right">Items</th><th className="th text-right">Acc</th><th className="th text-right">F1</th><th className="th text-right">Judge κ</th><th className="th">When</th></tr></thead>
                <tbody>
                  {[...runs].reverse().map((r) => {
                    const m = computeRun(r, threshold)
                    return (
                      <tr key={r.id} className={cx('cursor-pointer hover:bg-slate-800/40', r.id === viewRun?.id && 'bg-sky-500/5')} onClick={() => setViewId(r.id)}>
                        <td className="td font-mono text-xs text-sky-300">{r.id}</td>
                        <td className="td font-mono text-xs">{r.versionId}</td>
                        <td className="td text-right tabular-nums">{r.n}</td>
                        <td className={cx('td text-right tabular-nums', m.accuracy >= bar.accuracy ? 'text-emerald-300' : 'text-rose-300')}>{pct(m.accuracy, 1)}</td>
                        <td className="td text-right tabular-nums">{m.macroF1.toFixed(3)}</td>
                        <td className="td text-right tabular-nums">{m.judge.kappa.toFixed(2)}</td>
                        <td className="td text-xs text-slate-500">{timeAgo(r.at)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
