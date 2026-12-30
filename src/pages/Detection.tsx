import { useMemo, useState } from 'react'
import { Siren, Search, CheckCircle2, AlertOctagon, ListChecks } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useStore } from '../lib/store'
import { ATLAS_TACTICS, CONTROL_TEXT } from '../lib/frameworks'
import { AlertStatusBadge, Card, Empty, PageHeader, SeverityBadge, TagList, cx, navigate } from '../components/ui'
import { timeAgo } from '../lib/util'

export default function Detection({ params }: { params: URLSearchParams }) {
  const { state, actions } = useStore()
  const [status, setStatus] = useState('Active')
  const [sev, setSev] = useState('All')
  const [selected, setSelected] = useState<string | null>(params.get('alert'))
  const assetName = (id: string) => state.assets.find((a) => a.id === id)?.name ?? id

  const rows = state.alerts.filter((a) => (status === 'All' || (status === 'Active' ? a.status === 'Open' || a.status === 'Investigating' : a.status === status)) && (sev === 'All' || a.severity === sev))
  const alert = state.alerts.find((a) => a.id === selected) ?? rows[0]

  const byTactic = useMemo(() => {
    const m: Record<string, number> = {}
    state.alerts.forEach((a) => { const t = ATLAS_TACTICS[a.mitreTactic] ?? a.mitreTactic; m[t] = (m[t] ?? 0) + 1 })
    return Object.entries(m).map(([tactic, count]) => ({ tactic, count })).sort((a, b) => b.count - a.count)
  }, [state.alerts])

  const counts = (s: string) => state.alerts.filter((a) => a.status === s).length

  return (
    <>
      <PageHeader icon={<Siren className="h-5 w-5" />} title="Detection Engineering & Misuse Alerts"
        subtitle="Detections over gateway, MCP and egress telemetry, mapped to MITRE ATLAS tactics/techniques and the OWASP LLM Top 10, with response playbooks." />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <div className="grid grid-cols-2 gap-3">
          {[['Open', 'text-rose-300'], ['Investigating', 'text-amber-300'], ['Escalated', 'text-violet-300'], ['Resolved', 'text-emerald-300']].map(([s, c]) => (
            <button key={s} onClick={() => setStatus(s)} className={cx('card px-4 py-3 text-left hover:border-slate-700', status === s && 'ring-1 ring-sky-500/40')}>
              <div className="text-xs text-slate-500">{s}</div><div className={cx('text-2xl font-semibold tabular-nums', c)}>{counts(s)}</div>
            </button>
          ))}
        </div>
        <Card className="xl:col-span-2" title="Alerts by MITRE ATLAS tactic">
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byTactic} layout="vertical" margin={{ left: 40, right: 16 }}>
                <CartesianGrid stroke="#1e293b" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="tactic" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} width={110} />
                <Tooltip cursor={{ fill: '#1e293b' }} contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 6, fontSize: 12 }} />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>{byTactic.map((_, i) => <Cell key={i} fill={i === 0 ? '#fb7185' : '#f472b6aa'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Card className="xl:col-span-2" bodyClass="p-0">
          <div className="flex gap-2 p-3 border-b border-slate-800">
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">{['Active', 'All', 'Open', 'Investigating', 'Escalated', 'Resolved'].map((o) => <option key={o}>{o}</option>)}</select>
            <select className="input" value={sev} onChange={(e) => setSev(e.target.value)} aria-label="Severity">{['All', 'Critical', 'High', 'Medium', 'Low'].map((o) => <option key={o} value={o}>Severity: {o}</option>)}</select>
          </div>
          <ul className="divide-y divide-slate-800/80 max-h-[620px] overflow-y-auto">
            {rows.map((a) => (
              <li key={a.id}>
                <button onClick={() => setSelected(a.id)} className={cx('w-full text-left px-3 py-3 hover:bg-slate-800/40', alert?.id === a.id && 'bg-sky-500/5 border-l-2 border-sky-400')}>
                  <div className="flex items-center gap-2"><SeverityBadge sev={a.severity} /><span className="font-mono text-[11px] text-slate-500">{a.id}</span><span className="ml-auto"><AlertStatusBadge status={a.status} /></span></div>
                  <div className="mt-1 text-sm text-slate-200">{a.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{ATLAS_TACTICS[a.mitreTactic]} · {a.mitreTechnique} · {assetName(a.assetId)} · {timeAgo(a.detectedAt)}</div>
                </button>
              </li>
            ))}
            {rows.length === 0 && <li className="p-6"><Empty><Search className="h-4 w-4 inline mr-1" />No alerts match.</Empty></li>}
          </ul>
        </Card>

        <div className="xl:col-span-3">
          {alert ? (
            <Card title={<span className="flex items-center gap-2"><SeverityBadge sev={alert.severity} /> {alert.title}</span>} subtitle={<span className="font-mono">{alert.id} · detected {new Date(alert.detectedAt).toLocaleString()}</span>} actions={<AlertStatusBadge status={alert.status} />}>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs mb-4">
                <div><div className="text-slate-500">MITRE ATLAS tactic</div><div className="text-slate-200">{ATLAS_TACTICS[alert.mitreTactic]} <span className="font-mono text-slate-500">({alert.mitreTactic})</span></div></div>
                <div><div className="text-slate-500">ATLAS technique</div><div className="text-slate-200">{CONTROL_TEXT[`ATLAS:${alert.mitreTechnique}`]} <span className="font-mono text-slate-500">({alert.mitreTechnique})</span></div></div>
                <div><div className="text-slate-500">OWASP LLM Top 10</div><div className="text-slate-200">{CONTROL_TEXT[alert.owaspTag]}</div></div>
                <div><div className="text-slate-500">Affected asset</div><button className="text-sky-400 hover:underline" onClick={() => navigate('inventory')}>{assetName(alert.assetId)}</button></div>
                {alert.incidentId && <div><div className="text-slate-500">Incident</div><div className="font-mono text-violet-300">{alert.incidentId}</div></div>}
              </div>
              <div className="mb-4"><TagList tags={alert.frameworkTags} /></div>
              <div className="rounded-md bg-slate-950 border border-slate-800 p-3 mb-4">
                <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">Evidence</div>
                <p className="font-mono text-xs text-slate-300 break-words">{alert.evidence}</p>
              </div>
              <div className="mb-4">
                <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">Recommended action</div>
                <p className="text-sm text-slate-200">{alert.recommendedAction}</p>
              </div>
              <div className="mb-5">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-500 mb-2"><ListChecks className="h-3.5 w-3.5" /> Remediation playbook</div>
                <ol className="space-y-1.5">
                  {alert.playbook.map((p, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-300"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-mono">{i + 1}</span>{p}</li>
                  ))}
                </ol>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-4">
                <button className="btn-secondary" disabled={alert.status === 'Investigating'} onClick={() => actions.setAlertStatus(alert.id, 'Investigating')}><Search className="h-4 w-4" /> Investigating</button>
                <button className="btn bg-emerald-600 hover:bg-emerald-500 text-white" disabled={alert.status === 'Resolved'} onClick={() => actions.setAlertStatus(alert.id, 'Resolved')}><CheckCircle2 className="h-4 w-4" /> Resolve</button>
                <button className="btn-danger" disabled={alert.status === 'Escalated'} onClick={() => actions.setAlertStatus(alert.id, 'Escalated')}><AlertOctagon className="h-4 w-4" /> Escalate to incident</button>
              </div>
            </Card>
          ) : <Empty>No alert selected.</Empty>}
        </div>
      </div>
    </>
  )
}
