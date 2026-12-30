import { useState } from 'react'
import { Landmark, RefreshCw, Download, Sparkles, CheckCircle2, XCircle, CircleDashed, CalendarClock, ListPlus, Wand2 } from 'lucide-react'
import { Badge, Card, PageHeader, cx, type Tone } from '../components/ui'
import { Metric } from '../components/quality'
import { useGrc } from '../lib/grcStore'
import { useReg, type RegView } from '../lib/useReg'
import { CONTROLS } from '../lib/grc'
import { daysUntil, type Assessment, type Jurisdiction, type ObStatus } from '../lib/regintel'
import { download, timeAgo, toCsv } from '../lib/util'

const A_TONE: Record<Assessment, Tone> = { New: 'sky', Applicable: 'violet', 'Not applicable': 'slate', Monitor: 'amber' }
const S_TONE: Record<ObStatus, Tone> = { Covered: 'green', Failing: 'red', Gap: 'orange', 'N/A': 'slate' }
const J_LABEL: Record<Jurisdiction, string> = { EU: 'EU', 'US-Federal': 'US', 'US-CO': 'US-CO', 'US-NY': 'US-NY', 'US-CA': 'US-CA', UK: 'UK', Global: 'Global' }

function When({ iso }: { iso: string }) {
  const d = daysUntil(iso)
  return <span className={cx('text-[11px]', d < 0 ? 'text-slate-500' : d <= 180 ? 'text-amber-300' : 'text-slate-400')}>{d < 0 ? `in effect since ${iso}` : `effective ${iso} · in ${d}d`}</span>
}

function Detail({ r }: { r: RegView }) {
  const { actions } = useGrc()
  const [owner, setOwner] = useState(r.a.owner)
  const [due, setDue] = useState(r.a.due)
  const [note, setNote] = useState(r.a.note)
  const effDays = daysUntil(r.u.effective)
  const taskDue = new Date(Date.now() + Math.max(7, Math.min(60, effDays)) * 86400_000).toISOString()
  const ctl = (id: string) => CONTROLS.find((c) => c.id === id)
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2" title={<span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-violet-400" /> Herman AI analysis</span>} subtitle={`${r.u.regulator} · ${r.u.source}`}>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <Badge tone="sky">{J_LABEL[r.u.jurisdiction]}</Badge><Badge>{r.u.type}</Badge><When iso={r.u.effective} /><span className="text-[11px] text-slate-500">· published {timeAgo(r.published)}</span>
          </div>
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Summary</div>
          <p className="mt-1 text-sm text-slate-300">{r.u.summary}</p>
          <div className="mt-3 text-[11px] uppercase tracking-wider text-slate-500">Why it matters to you · relevance {r.rel.score}/100</div>
          <p className="mt-1 text-sm text-slate-300">{r.u.whyRelevant}</p>
          <div className="mt-2 flex flex-wrap gap-1">{r.rel.matched.slice(0, 10).map((a) => <a key={a.id} href="#/inventory" className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300 hover:text-sky-300">{a.name}</a>)}{r.rel.matched.length > 10 && <span className="text-[11px] text-slate-500">+{r.rel.matched.length - 10} more</span>}</div>
          <p className="mt-3 text-[10px] text-slate-600">Demo content: summaries and obligations are illustrative and simplified, not legal advice. Verify against the official source.</p>
        </Card>

        <Card title="Impact assessment" subtitle="Decide applicability, assign an owner and a deadline">
          <div className="grid grid-cols-2 gap-2">
            {(['Applicable', 'Not applicable', 'Monitor'] as Assessment[]).map((a) => (
              <button key={a} onClick={() => actions.assessReg(r.u.id, { assessment: a, owner: owner || 'GRC · K. Iyer', due, note })}
                className={cx('btn btn-xs justify-center ring-1', r.a.assessment === a ? 'bg-violet-500/20 text-violet-200 ring-violet-500/40' : 'bg-slate-900 text-slate-300 ring-slate-700 hover:bg-slate-800')}>{a}</button>
            ))}
            <div className="flex items-center justify-center"><Badge tone={A_TONE[r.a.assessment]}>{r.a.assessment}</Badge></div>
          </div>
          <div className="mt-3 space-y-2">
            <div><label className="label">Owner</label><input className="input" value={owner} placeholder="e.g. Legal · N. Shah" onChange={(e) => setOwner(e.target.value)} /></div>
            <div><label className="label">Compliance due date</label><input type="date" className="input" value={due} max={r.u.effective} onChange={(e) => setDue(e.target.value)} /></div>
            <div><label className="label">Assessment note</label><textarea className="input text-xs" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
            <button className="btn-secondary btn-xs" onClick={() => actions.assessReg(r.u.id, { owner, due, note })}>Save</button>
          </div>
        </Card>
      </div>

      <Card title={`Obligations · ${r.covered}/${r.total} covered`} subtitle="Extracted from the text and mapped to Herman controls, gateway policies and objectives" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Obligation</th><th className="th">Mapped controls & policies</th><th className="th">Objectives</th><th className="th">Status</th><th className="th">Action</th></tr></thead>
            <tbody>
              {r.obligations.map(({ o, mapped, failingControls, disabled, status }) => (
                <tr key={o.id}>
                  <td className="td max-w-md"><div className="text-xs text-slate-500 font-mono">{o.id} · {o.citation}</div><div className="text-sm text-slate-200">{o.text}</div></td>
                  <td className="td">
                    <div className="flex flex-wrap gap-1">
                      {mapped.map((c) => <a key={c} href={`#/compliance?c=${c}`} title={ctl(c)?.title}><Badge tone={failingControls.includes(c) ? 'red' : 'green'}>{c}</Badge></a>)}
                      {o.policies.map((p) => <a key={p} href={`#/pac?tab=gateway&p=${p}`}><Badge tone={disabled.includes(p) ? 'red' : 'green'}>{p}</Badge></a>)}
                      {!mapped.length && !o.policies.length && <span className="text-[11px] text-slate-500">no control</span>}
                    </div>
                    {o.suggest && !mapped.includes(o.suggest.control) && (
                      <div className="mt-1.5 rounded-md bg-violet-500/10 px-2 py-1.5 text-[11px] text-violet-200 ring-1 ring-violet-500/30">
                        <div className="flex items-center gap-1"><Wand2 className="h-3 w-3" /> Suggested: {o.suggest.control} {ctl(o.suggest.control)?.title} ({Math.round(o.suggest.confidence * 100)}%)</div>
                        <div className="text-violet-300/70">{o.suggest.why}</div>
                        <button className="mt-1 btn-xs btn bg-violet-600 hover:bg-violet-500 text-white" onClick={() => actions.mapObligation(o.id, o.suggest!.control)}>Accept mapping</button>
                      </div>
                    )}
                  </td>
                  <td className="td"><div className="flex flex-wrap gap-1">{o.objectives.map((id) => <a key={id} href={`#/risk?r=RSK-${id.slice(4)}`}><Badge tone="violet">{id}</Badge></a>)}</div></td>
                  <td className="td"><Badge tone={S_TONE[status]}>{status}</Badge></td>
                  <td className="td">{(status === 'Gap' || status === 'Failing') && <button className="btn-secondary btn-xs whitespace-nowrap" onClick={() => actions.openRegTask(o.id, `${r.u.id} ${o.citation}: ${o.text}`, status === 'Gap' ? 'High' : 'Medium', taskDue)}><ListPlus className="h-3.5 w-3.5" /> Open task</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-800 px-4 py-2 text-[11px] text-slate-500">Unmet obligations on Applicable changes add regulatory exposure (fines, notification costs) to the linked objectives' loss estimates on Objectives & Risk. Tasks appear in the Compliance as Code remediation queue.</p>
      </Card>
    </div>
  )
}

export default function RegIntel({ params }: { params: URLSearchParams }) {
  const regs = useReg()
  const { actions } = useGrc()
  const [jur, setJur] = useState<'all' | Jurisdiction>('all')
  const [sel, setSel] = useState(params.get('r') ?? regs[0]?.u.id)
  const r = regs.find((x) => x.u.id === sel) ?? regs[0]
  const shown = regs.filter((x) => jur === 'all' || x.u.jurisdiction === jur)
  const fresh = regs.filter((x) => x.a.assessment === 'New')
  const applicableObs = regs.filter((x) => x.applicable).flatMap((x) => x.obligations)
  const covered = applicableObs.filter((x) => x.status === 'Covered').length
  const horizon = [...regs].filter((x) => x.a.assessment !== 'Not applicable').sort((a, b) => a.u.effective.localeCompare(b.u.effective))
  const upcoming180 = regs.filter((x) => { const d = daysUntil(x.u.effective); return d >= 0 && d <= 180 && x.a.assessment !== 'Not applicable' })

  const exportCsv = () => download('regulatory-obligations.csv', toCsv(regs.flatMap((x) => x.obligations.map((o) => ({
    regulation: x.u.id, title: x.u.title, jurisdiction: x.u.jurisdiction, effective: x.u.effective, assessment: x.a.assessment, owner: x.a.owner, due: x.a.due,
    obligation: o.o.id, citation: o.o.citation, text: o.o.text, controls: o.mapped.join('; '), policies: o.o.policies.join('; '), status: o.status,
  })))), 'text/csv')

  return (
    <>
      <PageHeader icon={<Landmark className="h-5 w-5" />} title="Regulatory Intelligence"
        subtitle="Monitor AI regulation and standards, let Herman summarize each change and extract obligations, map them to the controls and policies you already run, and route gaps to owners before the effective date."
        actions={<>
          <button className="btn-secondary btn-xs" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> Obligations CSV</button>
          <button className="btn-primary btn-xs" onClick={actions.pullRegUpdate}><RefreshCw className="h-3.5 w-3.5" /> Check for updates</button>
        </>} />

      <div className="mb-6 grid grid-cols-2 md:grid-cols-5 gap-3">
        <Metric label="Changes tracked" value={regs.length} sub={`${new Set(regs.map((x) => x.u.jurisdiction)).size} jurisdictions`} />
        <Metric label="Awaiting triage" value={fresh.length} sub="new changes to assess" pass={fresh.length ? false : null} />
        <Metric label="Applicable obligations" value={applicableObs.length} sub="from Applicable changes" />
        <Metric label="Obligation coverage" value={`${applicableObs.length ? Math.round((covered / applicableObs.length) * 100) : 100}%`} sub={`${covered}/${applicableObs.length} with passing controls`} pass={covered === applicableObs.length} />
        <Metric label="Deadlines in 180 days" value={upcoming180.length} sub="effective dates ahead" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card className="xl:col-span-2" title="Regulatory change feed" subtitle="Sorted by publication · relevance scored against your AI inventory"
          actions={<select className="input !w-auto !py-1 text-xs" value={jur} onChange={(e) => setJur(e.target.value as typeof jur)}>
            <option value="all">All jurisdictions</option>{(Object.keys(J_LABEL) as Jurisdiction[]).map((j) => <option key={j} value={j}>{j}</option>)}
          </select>} bodyClass="p-0">
          <div className="max-h-[520px] overflow-y-auto">
            {shown.map((x) => (
              <button key={x.u.id} onClick={() => setSel(x.u.id)} className={cx('block w-full border-t border-slate-800 px-4 py-3 text-left first:border-t-0 hover:bg-slate-800/30', sel === x.u.id && 'bg-sky-500/5')}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] text-slate-500">{x.u.id}</span><Badge tone="sky">{J_LABEL[x.u.jurisdiction]}</Badge><Badge>{x.u.type}</Badge><Badge tone={A_TONE[x.a.assessment]}>{x.a.assessment}</Badge>
                  <span className="ml-auto text-[11px] text-slate-500">{timeAgo(x.published)}</span>
                </div>
                <div className="mt-1 text-sm text-slate-100">{x.u.title}</div>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <When iso={x.u.effective} />
                  <span className="flex items-center gap-1 text-[11px] text-slate-500">relevance <span className="inline-block h-1.5 w-16 rounded bg-slate-800"><span className={cx('block h-1.5 rounded', x.rel.score >= 70 ? 'bg-rose-500' : x.rel.score >= 45 ? 'bg-amber-500' : 'bg-sky-500')} style={{ width: `${x.rel.score}%` }} /></span> {x.rel.score}</span>
                  <span className="text-[11px] text-slate-500">{x.covered}/{x.total} obligations covered</span>
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card title={<span className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-sky-400" /> Compliance horizon</span>} subtitle="Effective dates for changes you haven't ruled out" bodyClass="p-0">
          <div className="max-h-[520px] overflow-y-auto">
            {horizon.map((x) => {
              const d = daysUntil(x.u.effective)
              const icon = x.covered === x.total ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : x.applicable ? <XCircle className="h-4 w-4 text-rose-400" /> : <CircleDashed className="h-4 w-4 text-slate-500" />
              return (
                <button key={x.u.id} onClick={() => setSel(x.u.id)} className={cx('flex w-full items-start gap-3 border-t border-slate-800 px-4 py-2.5 text-left first:border-t-0 hover:bg-slate-800/30', d < 0 && 'opacity-60')}>
                  <div className="w-20 shrink-0 text-right"><div className="font-mono text-xs text-slate-300">{x.u.effective}</div><div className={cx('text-[10px]', d < 0 ? 'text-slate-500' : d <= 180 ? 'text-amber-300' : 'text-slate-500')}>{d < 0 ? 'in effect' : `in ${d} days`}</div></div>
                  {icon}
                  <div className="min-w-0 flex-1"><div className="truncate text-xs text-slate-200">{x.u.title}</div><div className="text-[10px] text-slate-500">{x.u.jurisdiction} · {x.covered}/{x.total} covered{x.a.owner ? ` · ${x.a.owner}` : ''}</div></div>
                </button>
              )
            })}
          </div>
        </Card>
      </div>

      {r && <><div className="mb-3 flex items-center gap-2"><span className="font-mono text-sm text-slate-500">{r.u.id}</span><h2 className="text-lg font-semibold text-white">{r.u.title}</h2></div><Detail key={r.u.id + r.a.assessment} r={r} /></>}
    </>
  )
}
