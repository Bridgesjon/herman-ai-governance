import { useState } from 'react'
import { Target, Download, ArrowRight, CheckCircle2, XCircle, CircleDot, TrendingDown } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, PageHeader, cx, type Tone } from '../components/ui'
import { Metric } from '../components/quality'
import { CodeBlock } from '../components/code'
import { useGrc } from '../lib/grcStore'
import { useRisk, type RiskView } from '../lib/useRisk'
import { LEC_POINTS, objectiveYaml, usd } from '../lib/fair'
import { download, timeAgo, toCsv } from '../lib/util'

const TREAT_TONE: Record<RiskView['treatment'], Tone> = { 'No open gaps': 'green', Proposed: 'sky', Accepted: 'violet', Mitigating: 'amber', Rejected: 'slate', Expired: 'red', 'Re-review': 'orange' }
const X_BINS = [0.1, 0.5, 2, 5, Infinity]
const X_LABELS = ['< 0.1', '0.1–0.5', '0.5–2', '2–5', '> 5']
const Y_BINS = [100_000, 500_000, 1_000_000, 3_000_000, Infinity]
const Y_LABELS = ['< $100k', '$100k–500k', '$500k–1M', '$1M–3M', '> $3M']
const bin = (bins: number[], v: number) => bins.findIndex((b) => v < b)
const CELL = ['bg-emerald-500/10', 'bg-emerald-500/10', 'bg-emerald-500/10', 'bg-amber-500/10', 'bg-amber-500/15', 'bg-orange-500/15', 'bg-orange-500/20', 'bg-rose-500/20', 'bg-rose-500/25']

function HeatMap({ risks, sel, onSel }: { risks: RiskView[]; sel: string; onSel: (id: string) => void }) {
  const lmPerEvent = (r: RiskView) => ((r.o.lm.min + r.o.lm.ml + r.o.lm.max) / 3) * r.lmFactor
  return (
    <div className="flex gap-2">
      <div className="grid h-fit gap-1 w-20 shrink-0 text-right text-[10px] text-slate-500">{[...Y_LABELS].reverse().map((l) => <div key={l} className="h-16 flex items-center justify-end">{l}</div>)}</div>
      <div className="flex-1">
        <div className="grid grid-cols-5 gap-1">
          {[4, 3, 2, 1, 0].flatMap((y) => [0, 1, 2, 3, 4].map((x) => {
            const here = risks.filter((r) => bin(X_BINS, r.residual.lef) === x && bin(Y_BINS, lmPerEvent(r)) === y)
            const ghosts = risks.filter((r) => r.gaps.length && bin(X_BINS, r.inherent.lef) === x && bin(Y_BINS, lmPerEvent(r)) === y)
            return (
              <div key={`${x}-${y}`} className={cx('h-16 rounded p-1 flex flex-wrap content-start gap-1', CELL[x + y])}>
                {ghosts.map((r) => <span key={'g' + r.o.id} title={`${r.o.riskId} inherent (no controls)`} className="rounded border border-dashed border-slate-600 px-1 text-[10px] text-slate-500">{r.o.riskId}</span>)}
                {here.map((r) => (
                  <button key={r.o.id} onClick={() => onSel(r.o.riskId)} title={`${r.o.riskId} · ${usd(r.residual.mean)}/yr`}
                    className={cx('rounded px-1 text-[10px] font-semibold ring-1', r.out ? 'bg-rose-600 text-white ring-rose-300/50' : 'bg-slate-800 text-slate-100 ring-slate-600', sel === r.o.riskId && 'ring-2 ring-sky-400')}>{r.o.riskId}</button>
                ))}
              </div>
            )
          }))}
        </div>
        <div className="mt-1 grid grid-cols-5 gap-1 text-center text-[10px] text-slate-500">{X_LABELS.map((l) => <div key={l}>{l}</div>)}</div>
        <div className="mt-1 text-center text-[10px] text-slate-500">Loss event frequency (events / year) → · ↑ loss per event</div>
      </div>
    </div>
  )
}

function Treatment({ r }: { r: RiskView }) {
  const { state, actions } = useGrc()
  const [rationale, setRationale] = useState('')
  const [days, setDays] = useState(90)
  const [signoff, setSignoff] = useState(false)
  const log = state.riskDecisions.filter((d) => d.riskId === r.o.riskId)
  const decide = (decision: 'Accept' | 'Mitigate' | 'Reject') => {
    actions.decideRisk({
      riskId: r.o.riskId, decision, owner: r.o.owner, gapSig: r.gapSig, ale: Math.round(r.residual.mean), execSignoff: signoff,
      rationale: rationale || (decision === 'Mitigate' ? `Fix ${r.fixes[0]?.s.label ?? 'open gaps'} first (−${usd(r.fixes[0]?.reduction ?? 0)}/yr)` : decision === 'Accept' ? 'Residual risk accepted by owner' : 'Not a valid risk for this objective'),
      expiresAt: decision === 'Reject' ? undefined : new Date(Date.now() + days * 86400_000).toISOString(),
    })
    setRationale(''); setSignoff(false)
  }
  const needsSignoff = r.out
  return (
    <Card title="Treatment decision" subtitle={`Owner ${r.o.owner} · status ${r.treatment}`}>
      {!r.gaps.length ? <div className="flex items-center gap-2 text-xs text-emerald-300"><CheckCircle2 className="h-4 w-4" /> No implementation gaps against this objective; nothing to decide.</div> : (
        <>
          {r.treatment === 'Re-review' && <div className="mb-2 rounded-md bg-orange-500/10 px-3 py-2 text-xs text-orange-200 ring-1 ring-orange-500/30">The evidence changed since the last decision ({r.decision?.id}). The owner needs to review it again.</div>}
          {r.treatment === 'Expired' && <div className="mb-2 rounded-md bg-rose-500/10 px-3 py-2 text-xs text-rose-200 ring-1 ring-rose-500/30">The last acceptance expired. Decide again.</div>}
          <textarea className="input text-xs" rows={2} placeholder="Rationale" value={rationale} onChange={(e) => setRationale(e.target.value)} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-400">Review in</label>
            <select className="input !w-auto !py-1 text-xs" value={days} onChange={(e) => setDays(+e.target.value)}>{[30, 90, 180].map((d) => <option key={d} value={d}>{d} days</option>)}</select>
            {needsSignoff && <label className="flex items-center gap-1.5 text-xs text-amber-200"><input type="checkbox" checked={signoff} onChange={(e) => setSignoff(e.target.checked)} /> Executive sign-off (residual is above appetite)</label>}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button className="btn btn-xs justify-center bg-violet-600 hover:bg-violet-500 text-white" disabled={needsSignoff && !signoff} title={needsSignoff && !signoff ? 'Accepting a risk above appetite needs executive sign-off' : undefined} onClick={() => decide('Accept')}>Accept</button>
            <button className="btn btn-xs justify-center bg-amber-600 hover:bg-amber-500 text-white" onClick={() => decide('Mitigate')}>Mitigate</button>
            <button className="btn btn-xs justify-center bg-slate-700 hover:bg-slate-600 text-white" onClick={() => decide('Reject')}>Reject</button>
          </div>
        </>
      )}
      {log.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Decision log</div>
          {log.map((d) => (
            <div key={d.id} className="rounded-md border border-slate-800 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-slate-500">{d.id}</span><Badge tone={d.decision === 'Accept' ? 'violet' : d.decision === 'Mitigate' ? 'amber' : 'slate'}>{d.decision}</Badge><span className="text-slate-500">ALE {usd(d.ale)} · {timeAgo(d.at)}{d.expiresAt ? ` · review by ${new Date(d.expiresAt).toLocaleDateString()}` : ''}{d.execSignoff ? ' · exec sign-off' : ''}</span></div>
              <div className="mt-1 text-slate-300">{d.rationale}</div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

export default function Risk({ params }: { params: URLSearchParams }) {
  const risks = useRisk()
  const { actions } = useGrc()
  const [sel, setSel] = useState(params.get('r') ?? risks.find((r) => r.out)?.o.riskId ?? 'RSK-01')
  const r = risks.find((x) => x.o.riskId === sel) ?? risks[0]
  const residual = risks.reduce((a, x) => a + x.residual.mean, 0)
  const inherent = risks.reduce((a, x) => a + x.inherent.mean, 0)
  const out = risks.filter((x) => x.out)
  const pending = risks.filter((x) => ['Proposed', 'Re-review', 'Expired'].includes(x.treatment))
  const fixes = risks.flatMap((x) => x.fixes.map((f) => ({ ...f, risk: x }))).sort((a, b) => b.reduction - a.reduction).slice(0, 7)
  const appetiteLabel = usd(LEC_POINTS.find((p) => p >= r.appetite) ?? LEC_POINTS[LEC_POINTS.length - 1])
  const lec = LEC_POINTS.map((x, i) => ({ loss: usd(x), Residual: +(r.residual.exceed[i] * 100).toFixed(1), Inherent: +(r.inherent.exceed[i] * 100).toFixed(1) }))

  const exportCsv = () => download('risk-register.csv', toCsv(risks.map((x) => ({
    risk: x.o.riskId, objective: x.o.title, system: x.o.system, owner: x.o.owner, scenario: x.o.scenario, gaps: x.gaps.map((g) => g.key).join('; '),
    vulnerability: x.vuln.toFixed(2), lef_per_year: x.residual.lef.toFixed(2), residual_ale: Math.round(x.residual.mean), residual_p90: Math.round(x.residual.p90), inherent_ale: Math.round(x.inherent.mean), appetite: x.appetite, within_appetite: !x.out, treatment: x.treatment,
  }))), 'text/csv')

  return (
    <>
      <PageHeader icon={<Target className="h-5 w-5" />} title="Objectives & Risk"
        subtitle="Risk is generated, not workshopped: each business objective is defined as code, linked to the controls, policies and evals Herman already measures, and quantified with a FAIR-style Monte Carlo model. When the implementation stops supporting an objective, the risk and its dollar estimate update automatically."
        actions={<button className="btn-secondary btn-xs" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> Risk register CSV</button>} />

      <div className="mb-6 grid grid-cols-2 md:grid-cols-5 gap-3">
        <Metric label="Residual annual loss" value={usd(residual)} sub="mean ALE across objectives" pass={out.length ? false : true} />
        <Metric label="Inherent annual loss" value={usd(inherent)} sub="if no controls worked" />
        <Metric label="Reduced by controls" value={usd(inherent - residual)} sub={`${Math.round((1 - residual / inherent) * 100)}% risk reduction`} />
        <Metric label="Out of appetite" value={`${out.length}/${risks.length}`} sub="residual ALE > appetite" pass={out.length ? false : true} />
        <Metric label="Awaiting owner decision" value={pending.length} sub="proposed, changed or expired" pass={pending.length ? false : null} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 mb-6">
        <Card className="xl:col-span-3" title="Risk heat map" subtitle="Solid = residual today · dashed = inherent with no controls · red = above appetite">
          <HeatMap risks={risks} sel={r.o.riskId} onSel={setSel} />
        </Card>
        <Card className="xl:col-span-2" title={<span className="flex items-center gap-2"><TrendingDown className="h-4 w-4 text-sky-400" /> Highest-value fixes</span>} subtitle="Expected annual loss removed by closing each gap" bodyClass="p-0">
          {fixes.map((f) => (
            <a key={f.risk.o.id + f.s.key} href={f.s.href} className="flex items-center gap-3 border-t border-slate-800 px-4 py-2.5 first:border-t-0 hover:bg-slate-800/30">
              <div className="flex-1 min-w-0">
                <div className="truncate text-sm text-slate-200">{f.s.label}</div>
                <div className="text-[11px] text-slate-500">{f.risk.o.riskId} · {f.risk.o.title}</div>
              </div>
              <span className="text-sm font-semibold tabular-nums text-emerald-300">−{usd(f.reduction)}/yr</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
            </a>
          ))}
          {!fixes.length && <div className="p-4 text-xs text-slate-500">No open gaps.</div>}
        </Card>
      </div>

      <Card className="mb-6" title="Generated risk register" subtitle="One risk per objective. Its gaps come from live implementation evidence" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Risk</th><th className="th">Objective</th><th className="th">Gaps</th><th className="th text-right">Residual ALE</th><th className="th text-right">P90</th><th className="th text-right">Appetite</th><th className="th">Treatment</th></tr></thead>
            <tbody>
              {risks.map((x) => (
                <tr key={x.o.id} onClick={() => setSel(x.o.riskId)} className={cx('cursor-pointer hover:bg-slate-800/30', sel === x.o.riskId && 'bg-sky-500/5')}>
                  <td className="td font-mono text-xs">{x.o.riskId}</td>
                  <td className="td"><div className="text-sm text-slate-200">{x.o.title}</div><div className="text-[11px] text-slate-500">{x.o.system} · {x.o.category}</div></td>
                  <td className="td">{x.gaps.length ? <div className="flex flex-wrap gap-1">{x.gaps.map((g) => <Badge key={g.key} tone={g.gap < 1 ? 'amber' : 'red'}>{g.key}</Badge>)}</div> : <Badge tone="green">none</Badge>}</td>
                  <td className={cx('td text-right tabular-nums text-sm', x.out ? 'text-rose-300' : 'text-slate-200')}>{usd(x.residual.mean)}</td>
                  <td className="td text-right tabular-nums text-xs text-slate-400">{usd(x.residual.p90)}</td>
                  <td className="td text-right tabular-nums text-xs text-slate-400">{usd(x.appetite)}</td>
                  <td className="td"><Badge tone={TREAT_TONE[x.treatment]}>{x.treatment}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-3 flex items-center gap-2"><span className="font-mono text-sm text-slate-500">{r.o.riskId}</span><h2 className="text-lg font-semibold text-white">{r.o.scenario}</h2></div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card title="Objective as code" subtitle={`objectives/${r.o.id.toLowerCase()}.yaml`}>
          <CodeBlock lines={objectiveYaml(r.o, r.appetite).split('\n').map((text) => ({ text }))} className="max-h-96" />
          <div className="mt-3">
            <label className="label">Risk appetite: max annual loss (set by leadership)</label>
            <input type="number" step={50000} className="input" value={r.appetite} onChange={(e) => actions.setAppetite(r.o.id, Math.max(0, +e.target.value))} />
          </div>
        </Card>

        <Card title="Implementation evidence" subtitle="Signals Herman measures for this objective. Each gap raises vulnerability" bodyClass="p-0">
          {r.signals.map((s) => {
            const fix = r.fixes.find((f) => f.s.key === s.key)
            return (
              <a key={s.key} href={s.href} className="flex items-start gap-2 border-t border-slate-800 px-4 py-2.5 first:border-t-0 hover:bg-slate-800/30">
                {s.gap === 0 ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : s.gap < 1 ? <CircleDot className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />}
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-slate-200">{s.label}</div>
                  <div className="text-[11px] text-slate-500 truncate">{s.detail}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">weight {s.signal.weight}</div>
                  {fix && <div className="text-xs font-semibold text-emerald-300">−{usd(fix.reduction)}/yr</div>}
                </div>
              </a>
            )
          })}
          {r.regUnmet.map((g) => (
            <a key={g.obId} href={`#/regintel?r=${g.regId}`} className="flex items-start gap-2 border-t border-slate-800 px-4 py-2.5 hover:bg-slate-800/30">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <div className="flex-1 min-w-0">
                <div className="text-sm text-slate-200">{g.regId} {g.citation} <span className="text-[11px] text-violet-300">regulatory {g.status.toLowerCase()}</span></div>
                <div className="text-[11px] text-slate-500 truncate">{g.text}</div>
              </div>
              <div className="text-[11px] text-slate-500">+10% loss</div>
            </a>
          ))}
          <div className="border-t border-slate-800 px-4 py-2 text-[11px] text-slate-500">Vulnerability = {r.vuln.toFixed(2)} (baseline 0.04 + weighted gaps) · inherent {r.inherentVuln.toFixed(2)}</div>
        </Card>

        <Card title="FAIR analysis" subtitle="3,000 Monte Carlo years · triangular TEF and loss magnitude · Poisson loss events">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md bg-slate-950/60 p-2 ring-1 ring-slate-800"><div className="text-slate-500">Threat events / yr</div><div className="font-mono text-slate-200">{r.o.tef.min} · {r.o.tef.ml} · {r.o.tef.max}</div></div>
            <div className="rounded-md bg-slate-950/60 p-2 ring-1 ring-slate-800"><div className="text-slate-500">Loss per event</div><div className="font-mono text-slate-200">{usd(r.o.lm.min * r.lmFactor)} · {usd(r.o.lm.ml * r.lmFactor)} · {usd(r.o.lm.max * r.lmFactor)}</div>{r.lmFactor > 1 && <div className="text-[10px] text-violet-300">×{r.lmFactor.toFixed(1)} regulatory exposure (fines, notification)</div>}</div>
            <div className="rounded-md bg-slate-950/60 p-2 ring-1 ring-slate-800"><div className="text-slate-500">Loss events / yr</div><div className="font-mono text-slate-200">{r.residual.lef.toFixed(2)} <span className="text-slate-500">(inherent {r.inherent.lef.toFixed(2)})</span></div></div>
            <div className={cx('rounded-md p-2 ring-1', r.out ? 'bg-rose-500/10 ring-rose-500/30' : 'bg-emerald-500/10 ring-emerald-500/30')}><div className="text-slate-400">Residual ALE · P90</div><div className="font-mono text-slate-100">{usd(r.residual.mean)} · {usd(r.residual.p90)}</div></div>
          </div>
          <div className="mt-3 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={lec} margin={{ left: -20, right: 8, top: 4 }}>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis dataKey="loss" tick={{ fill: '#64748b', fontSize: 10 }} interval={1} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} unit="%" domain={[0, 100]} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 12 }} formatter={(v) => `${v}% chance of exceeding`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine x={appetiteLabel} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'appetite', fill: '#f59e0b', fontSize: 10, position: 'top' }} />
                <Line type="monotone" dataKey="Inherent" stroke="#64748b" strokeDasharray="4 4" dot={false} />
                <Line type="monotone" dataKey="Residual" stroke="#38bdf8" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Loss exceedance curve: the probability that annual loss exceeds each amount.</p>
        </Card>
      </div>
      <Treatment key={r.o.riskId} r={r} />
    </>
  )
}
