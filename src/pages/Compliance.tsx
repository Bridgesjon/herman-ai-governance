import { useState } from 'react'
import { ClipboardList, Play, Download, FileJson, ShieldCheck, CheckCircle2, XCircle, Fingerprint, Plug, ArrowRight, Clock } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, PageHeader, SeverityBadge, TagList, cx } from '../components/ui'
import { CodeBlock } from '../components/code'
import { useGrc, type Evidence } from '../lib/grcStore'
import { CONNECTORS, CONTROLS, GRC_FRAMEWORKS, controlYaml } from '../lib/grc'
import { sha256 } from '../lib/sha256'
import { download, timeAgo, toCsv } from '../lib/util'

const uuid = (seed: string) => { const h = sha256(seed); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }

function Status({ s }: { s: 'pass' | 'fail' }) {
  return s === 'pass' ? <span className="inline-flex items-center gap-1 text-xs text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Pass</span> : <span className="inline-flex items-center gap-1 text-xs text-rose-300"><XCircle className="h-4 w-4" /> Fail</span>
}

export default function Compliance({ params }: { params: URLSearchParams }) {
  const { state, current, actions } = useGrc()
  const [sel, setSel] = useState(params.get('c') ?? CONTROLS.find((c) => current[c.id].status === 'fail')?.id ?? 'HC-01')
  const [evFilter, setEvFilter] = useState('all')
  const [verified, setVerified] = useState<Record<string, boolean>>({})
  const control = CONTROLS.find((c) => c.id === sel) ?? CONTROLS[0]
  const passing = CONTROLS.filter((c) => current[c.id].status === 'pass').length
  const openIssues = state.issues.filter((i) => i.status === 'Open')
  const lastRun = state.runs[state.runs.length - 1]
  const trend = state.runs.slice(-30).map((r) => ({ run: r.id, at: new Date(r.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), passing: Object.values(r.results).filter((x) => x === 'pass').length, failing: Object.values(r.results).filter((x) => x === 'fail').length }))
  const history = state.runs.slice(-20)
  const evidence = state.evidence.filter((e) => evFilter === 'all' || e.controlId === evFilter).slice(0, 25)
  const latestEv = state.evidence.find((e) => e.controlId === control.id)

  const verify = (e: Evidence) => setVerified((v) => ({ ...v, [e.id]: sha256(e.payload) === e.sha256 }))

  const exportOscal = () => {
    const at = new Date().toISOString()
    const latest = CONTROLS.map((c) => ({ c, ev: state.evidence.find((e) => e.controlId === c.id) }))
    const doc = {
      'assessment-results': {
        uuid: uuid('ar' + at),
        metadata: { title: 'Herman continuous control assessment', 'last-modified': at, version: lastRun?.id ?? '1', 'oscal-version': '1.1.2' },
        'import-ap': { href: 'herman://assessment-plans/ai-platform-continuous' },
        results: [{
          uuid: uuid('res' + at), title: `Automated run ${lastRun?.id}`, description: 'Controls evaluated automatically from Terraform state, AWS Config, AI gateway and Herman registries.', start: lastRun?.at ?? at,
          'reviewed-controls': { 'control-selections': [{ 'include-controls': CONTROLS.map((c) => ({ 'control-id': c.id.toLowerCase() })) }] },
          observations: latest.filter((x) => x.ev).map(({ c, ev }) => ({
            uuid: uuid('obs' + ev!.id), title: c.title, methods: ['AUTOMATED'], types: ['control-objective'], collected: ev!.at, description: ev!.detail,
            props: [{ name: 'sha256', value: ev!.sha256 }, { name: 'evidence-id', value: ev!.id }],
            'relevant-evidence': [{ href: `#${ev!.id}`, description: `Machine-collected evidence from ${c.source}` }],
          })),
          findings: latest.map(({ c, ev }) => ({
            uuid: uuid('find' + c.id + at), title: c.title, description: current[c.id].detail,
            target: { type: 'objective-id', 'target-id': c.id.toLowerCase(), status: { state: current[c.id].status === 'pass' ? 'satisfied' : 'not-satisfied' } },
            props: c.tags.map((t) => ({ name: 'framework-mapping', value: t })),
            'related-observations': ev ? [{ 'observation-uuid': uuid('obs' + ev.id) }] : [],
          })),
        }],
      },
    }
    download('herman-assessment-results.oscal.json', JSON.stringify(doc, null, 2), 'application/json')
  }

  return (
    <>
      <PageHeader icon={<ClipboardList className="h-5 w-5" />} title="Compliance as Code"
        subtitle="Controls are defined as code, mapped once to every framework, and tested continuously against live systems. Every check produces hashed evidence, failures open remediation issues automatically, and the whole assessment exports as OSCAL."
        actions={<>
          <button className="btn-secondary btn-xs" onClick={() => download('controls.yaml', CONTROLS.map((c) => controlYaml(c, state.tfPolicies)).join('\n---\n'), 'text/yaml')}><Download className="h-3.5 w-3.5" /> controls.yaml</button>
          <button className="btn-secondary btn-xs" onClick={exportOscal}><FileJson className="h-3.5 w-3.5" /> Export OSCAL</button>
          <button className="btn-primary btn-xs" onClick={actions.runChecks}><Play className="h-3.5 w-3.5" /> Run all checks</button>
        </>} />

      <div className="mb-6 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="card p-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Controls passing</div>
          <div className={cx('mt-1 text-xl font-semibold tabular-nums', passing === CONTROLS.length ? 'text-emerald-300' : 'text-white')}>{passing}/{CONTROLS.length}</div>
          <div className="text-[11px] text-slate-500">last run {lastRun ? timeAgo(lastRun.at) : '—'} · {lastRun?.trigger}</div>
        </div>
        {GRC_FRAMEWORKS.map((f) => {
          const cs = CONTROLS.filter((c) => c.tags.some((t) => t.startsWith(f.key + ':')))
          const ok = cs.filter((c) => current[c.id].status === 'pass').length
          const pct = cs.length ? Math.round((ok / cs.length) * 100) : 100
          return (
            <div key={f.key} className="card p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 truncate" title={f.name}>{f.name}</div>
              <div className={cx('mt-1 text-xl font-semibold tabular-nums', pct === 100 ? 'text-emerald-300' : pct >= 75 ? 'text-amber-300' : 'text-rose-300')}>{pct}%</div>
              <div className="mt-1 h-1.5 rounded bg-slate-800"><div className={cx('h-1.5 rounded', pct === 100 ? 'bg-emerald-500' : pct >= 75 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: `${pct}%` }} /></div>
              <div className="mt-1 text-[11px] text-slate-500">{ok}/{cs.length} mapped controls</div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 mb-6">
        <Card className="xl:col-span-3" title="Control library" subtitle="controls/*.yaml · each control is an automated test" bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Control</th><th className="th">Status</th><th className="th">Last 20 runs</th><th className="th">Frameworks</th></tr></thead>
              <tbody>
                {CONTROLS.map((c) => (
                  <tr key={c.id} onClick={() => setSel(c.id)} className={cx('cursor-pointer hover:bg-slate-800/30', sel === c.id && 'bg-sky-500/5')}>
                    <td className="td">
                      <div className="text-sm text-slate-200"><span className="font-mono text-xs text-slate-500 mr-1.5">{c.id}</span>{c.title}</div>
                      <div className="text-[11px] text-slate-500 max-w-md truncate">{current[c.id].detail}</div>
                    </td>
                    <td className="td"><Status s={current[c.id].status} /></td>
                    <td className="td">
                      <div className="flex gap-0.5">{history.map((r) => <span key={r.id} title={`${r.id} · ${r.results[c.id]}`} className={cx('h-4 w-1.5 rounded-sm', r.results[c.id] === 'pass' ? 'bg-emerald-500/70' : r.results[c.id] === 'fail' ? 'bg-rose-500/80' : 'bg-slate-700')} />)}</div>
                    </td>
                    <td className="td"><TagList tags={c.tags} max={3} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="xl:col-span-2" title={<span className="flex items-center gap-2"><span className="font-mono text-slate-500">{control.id}</span>{control.title}</span>} subtitle={`Owner ${control.owner} · source ${control.source}`}
          actions={<a href={control.href} className="btn-secondary btn-xs whitespace-nowrap">Go to source <ArrowRight className="h-3.5 w-3.5" /></a>}>
          <div className={cx('mb-3 rounded-md p-3 ring-1 ring-inset', current[control.id].status === 'pass' ? 'bg-emerald-500/5 ring-emerald-500/30' : 'bg-rose-500/5 ring-rose-500/30')}>
            <div className="flex items-center justify-between"><Status s={current[control.id].status} /><SeverityBadge sev={control.severity} /></div>
            <div className="mt-1 text-xs text-slate-300">{current[control.id].detail}</div>
          </div>
          <CodeBlock lines={controlYaml(control, state.tfPolicies).split('\n').map((text) => ({ text }))} className="max-h-80" />
          {latestEv && <div className="mt-3 text-[11px] text-slate-500">Latest evidence <span className="font-mono text-slate-300">{latestEv.id}</span> · sha256 <span className="font-mono text-slate-400">{latestEv.sha256.slice(0, 16)}…</span> · {timeAgo(latestEv.at)}</div>}
          <div className="mt-2"><TagList tags={control.tags} /></div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        <Card title="Continuous monitoring" subtitle="Controls re-run on every relevant change and every 60 seconds while live traffic is on">
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ left: -20, right: 8, top: 4 }}>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis dataKey="at" tick={{ fill: '#64748b', fontSize: 10 }} interval="preserveStartEnd" minTickGap={40} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} domain={[0, CONTROLS.length]} allowDecimals={false} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', fontSize: 12 }} />
                <Area type="stepAfter" dataKey="passing" stackId="1" stroke="#34d399" fill="#34d39933" />
                <Area type="stepAfter" dataKey="failing" stackId="1" stroke="#fb7185" fill="#fb718533" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CONNECTORS.map((c) => (
              <div key={c.id} className="flex items-center gap-2 rounded-md border border-slate-800 px-2.5 py-1.5">
                <Plug className="h-3.5 w-3.5 text-emerald-400" />
                <div className="min-w-0 flex-1"><div className="truncate text-xs text-slate-300">{c.name}</div><div className="text-[10px] text-slate-500">{c.kind} · synced {lastRun ? timeAgo(lastRun.at) : '—'}</div></div>
              </div>
            ))}
          </div>
        </Card>

        <Card title={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-sky-400" /> Remediation queue <Badge tone={openIssues.length ? 'red' : 'green'}>{openIssues.length} open</Badge></span>} subtitle="Opened automatically when a control fails; closed automatically when it passes again" bodyClass="p-0">
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full">
              <thead><tr><th className="th">Issue</th><th className="th">Severity</th><th className="th">SLA</th><th className="th">Status</th></tr></thead>
              <tbody>
                {[...openIssues, ...state.issues.filter((i) => i.status === 'Resolved')].slice(0, 20).map((i) => {
                  const due = new Date(i.dueAt).getTime() - Date.now()
                  return (
                    <tr key={i.id} className="cursor-pointer hover:bg-slate-800/30" onClick={() => setSel(i.controlId)}>
                      <td className="td">
                        <div className="text-xs text-slate-200"><span className="font-mono text-slate-500 mr-1">{i.id}</span>{i.controlId} · {i.title}</div>
                        <div className="text-[11px] text-slate-500 max-w-sm truncate">{i.detail}</div>
                      </td>
                      <td className="td"><SeverityBadge sev={i.severity} /></td>
                      <td className="td text-[11px] whitespace-nowrap">{i.status === 'Open' ? <span className={cx('inline-flex items-center gap-1', due < 0 ? 'text-rose-300' : 'text-slate-400')}><Clock className="h-3 w-3" />{due < 0 ? 'overdue' : `due in ${Math.max(1, Math.round(due / 3600_000))}h`}</span> : <span className="text-slate-500">closed {timeAgo(i.resolvedAt!)}</span>}</td>
                      <td className="td">{i.status === 'Open' ? <Badge tone="red">Open</Badge> : <Badge tone="green">Resolved</Badge>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title={<span className="flex items-center gap-2"><Fingerprint className="h-4 w-4 text-sky-400" /> Evidence locker</span>} subtitle={`${state.evidence.length} machine-collected records · each payload is SHA-256 hashed at collection so tampering is detectable`}
        actions={<div className="flex items-center gap-2">
          <select className="input !w-auto !py-1 text-xs" value={evFilter} onChange={(e) => setEvFilter(e.target.value)}>
            <option value="all">All controls</option>{CONTROLS.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.title}</option>)}
          </select>
          <button className="btn-secondary btn-xs" onClick={() => download('evidence.csv', toCsv(state.evidence.map(({ id, controlId, runId, at, status, detail, sha256 }) => ({ id, controlId, runId, at, status, detail, sha256 }))), 'text/csv')}><Download className="h-3.5 w-3.5" /> CSV</button>
        </div>} bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Evidence</th><th className="th">Control</th><th className="th">Run</th><th className="th">Result</th><th className="th">SHA-256</th><th className="th">Collected</th><th className="th">Integrity</th></tr></thead>
            <tbody>
              {evidence.map((e) => (
                <tr key={e.id}>
                  <td className="td font-mono text-xs">{e.id}</td>
                  <td className="td text-xs"><button className="text-sky-400 hover:underline" onClick={() => setSel(e.controlId)}>{e.controlId}</button></td>
                  <td className="td font-mono text-[11px] text-slate-500">{e.runId}</td>
                  <td className="td"><Status s={e.status} /></td>
                  <td className="td font-mono text-[11px] text-slate-400" title={e.sha256}>{e.sha256.slice(0, 20)}…</td>
                  <td className="td text-xs text-slate-500">{timeAgo(e.at)}</td>
                  <td className="td">{verified[e.id] === undefined ? <button className="btn-ghost btn-xs" onClick={() => verify(e)}>Verify</button> : verified[e.id] ? <Badge tone="green">hash verified</Badge> : <Badge tone="red">tampered</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
