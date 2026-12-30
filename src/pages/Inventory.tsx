import { useState } from 'react'
import { Boxes, Search, Radar, ShieldBan, ArrowRightCircle, Ban, RotateCcw, FlaskConical, Loader2, ChevronDown, ChevronRight, Globe } from 'lucide-react'
import { useStore, useDerived } from '../lib/store'
import { Badge, Card, Empty, PageHeader, RiskBadge, StatusBadge, cx, navigate } from '../components/ui'
import { timeAgo, fmtNum } from '../lib/util'
import type { AiAsset } from '../lib/types'

export default function Inventory({ params }: { params: URLSearchParams }) {
  const [tab, setTab] = useState(params.get('tab') === 'shadow' ? 'shadow' : 'registry')
  const d = useDerived()
  return (
    <>
      <PageHeader icon={<Boxes className="h-5 w-5" />} title="AI Inventory & Shadow AI Discovery"
        subtitle="Authoritative registry of every AI model, agent, SaaS copilot and MCP server — plus continuous discovery of unregistered AI usage from network and endpoint telemetry." />
      <div className="mb-4 flex gap-1 border-b border-slate-800">
        {[['registry', `Asset registry (${d.registered.length})`], ['shadow', `Shadow AI discovery (${d.shadowOpen.length} open)`]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={cx('px-4 py-2 text-sm border-b-2 -mb-px transition-colors', tab === id ? 'border-sky-400 text-sky-300' : 'border-transparent text-slate-400 hover:text-slate-200')}>{label}</button>
        ))}
      </div>
      {tab === 'registry' ? <Registry /> : <Shadow />}
    </>
  )
}

function Registry() {
  const { actions } = useStore()
  const d = useDerived()
  const [q, setQ] = useState('')
  const [type, setType] = useState('All')
  const [status, setStatus] = useState('All')
  const [risk, setRisk] = useState('All')
  const [open, setOpen] = useState<string | null>(null)
  const rows = d.registered.filter((a) =>
    (type === 'All' || a.type === type) && (status === 'All' || a.status === status) && (risk === 'All' || a.riskTier === risk) &&
    (!q || `${a.name} ${a.owner} ${a.provider} ${a.mcpTools.join(' ')}`.toLowerCase().includes(q.toLowerCase())))

  return (
    <Card bodyClass="p-0">
      <div className="flex flex-wrap gap-2 p-3 border-b border-slate-800">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
          <input className="input pl-8" placeholder="Search name, owner, provider, MCP…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {[['Type', type, setType, ['All', 'Model', 'Agent', 'SaaS Copilot', 'MCP Server', 'Plugin']], ['Status', status, setStatus, ['All', 'Approved', 'Under Review', 'Quarantined']], ['Risk', risk, setRisk, ['All', 'Low', 'Medium', 'High', 'Critical']]].map(([label, val, set, opts]) => (
          <select key={label as string} className="input w-auto" value={val as string} onChange={(e) => (set as (v: string) => void)(e.target.value)} aria-label={label as string}>
            {(opts as string[]).map((o) => <option key={o} value={o}>{label as string}: {o}</option>)}
          </select>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className="th w-6" /><th className="th">Asset</th><th className="th">Owner</th><th className="th">Risk tier</th><th className="th">Status</th><th className="th">Connected data / MCP</th><th className="th">Last seen</th><th className="th text-right">Actions</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <AssetRow key={a.id} a={a} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} actions={
                <div className="flex justify-end gap-1">
                  <button className="btn-ghost btn-xs" title="Test in gateway" onClick={() => navigate(`gateway?asset=${a.id}`)}><FlaskConical className="h-3.5 w-3.5" /></button>
                  {a.status === 'Quarantined'
                    ? <button className="btn-secondary btn-xs" onClick={() => actions.restore(a.id)}><RotateCcw className="h-3.5 w-3.5" /> Restore</button>
                    : <button className="btn-secondary btn-xs hover:!bg-rose-600/80" onClick={() => actions.quarantine(a.id)}><Ban className="h-3.5 w-3.5" /> Quarantine</button>}
                </div>
              } />
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="p-6"><Empty>No assets match these filters.</Empty></div>}
      </div>
    </Card>
  )
}

function AssetRow({ a, open, onToggle, actions }: { a: AiAsset; open: boolean; onToggle: () => void; actions: React.ReactNode }) {
  return (
    <>
      <tr className="hover:bg-slate-800/30 cursor-pointer" onClick={onToggle}>
        <td className="td text-slate-500">{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
        <td className="td">
          <div className="font-medium text-slate-100">{a.name}</div>
          <div className="text-xs text-slate-500">{a.type} · {a.provider}</div>
        </td>
        <td className="td text-slate-300 text-xs">{a.owner}</td>
        <td className="td"><RiskBadge tier={a.riskTier} /></td>
        <td className="td"><StatusBadge status={a.status} /></td>
        <td className="td">
          <div className="flex flex-wrap gap-1 max-w-[280px]">
            {a.dataSources.map((s) => <Badge key={s}>{s}</Badge>)}
            {a.mcpTools.map((m) => <Badge key={m} tone="sky">mcp:{m}</Badge>)}
          </div>
        </td>
        <td className="td text-xs text-slate-400 whitespace-nowrap">{timeAgo(a.lastSeen)}</td>
        <td className="td" onClick={(e) => e.stopPropagation()}>{actions}</td>
      </tr>
      {open && (
        <tr className="bg-slate-950/50">
          <td />
          <td colSpan={7} className="px-3 pb-4 pt-1">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div><div className="text-slate-500">Asset ID</div><div className="font-mono text-slate-300">{a.id}</div></div>
              <div><div className="text-slate-500">Data classification</div><div className="text-slate-300">{a.dataClassification ?? '—'}</div></div>
              <div><div className="text-slate-500">Scoped secret</div><div className="font-mono text-slate-300">vault://ai-gw/{a.id}/provider-key</div></div>
              <div><div className="text-slate-500">Approved MCP servers</div><div className="text-slate-300">{a.mcpTools.join(', ') || 'none (no tool use)'}</div></div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

function Shadow() {
  const { state, actions } = useStore()
  const d = useDerived()
  const [scanning, setScanning] = useState(false)
  const [lastFound, setLastFound] = useState<string | null>(null)
  const remediated = state.assets.filter((a) => a.id.startsWith('shd-') && a.status !== 'Unregistered')

  const scan = () => {
    setScanning(true)
    setTimeout(() => { const f = actions.discover(); setLastFound(f?.id ?? null); setScanning(false) }, 1400)
  }

  return (
    <div className="space-y-6">
      <div className="card p-4 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[260px]">
          <div className="text-sm font-semibold text-slate-100">Shadow AI simulator</div>
          <div className="text-xs text-slate-400">Correlates secure web gateway / CASB, DNS, VPC flow, EDR process and OAuth-grant telemetry against the registry to find AI endpoints that bypass the gateway.</div>
        </div>
        <button className="btn-primary" onClick={scan} disabled={scanning}>
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />} {scanning ? 'Scanning telemetry…' : 'Run discovery scan'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {d.shadowOpen.map((a) => (
          <div key={a.id} className={cx('card p-4 border-l-2 border-l-violet-500', lastFound === a.id && 'animate-slidein ring-1 ring-violet-500/50')}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2"><span className="font-medium text-slate-100">{a.name}</span>{lastFound === a.id && <Badge tone="violet">NEW</Badge>}</div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-slate-400"><Globe className="h-3 w-3" /> {a.endpoint}</div>
              </div>
              <RiskBadge tier={a.riskTier} />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
              <div><div className="text-slate-500">Detected via</div><div className="text-slate-300">{a.detectedVia}</div></div>
              <div><div className="text-slate-500">Users / hosts</div><div className="text-slate-300">{a.users} · {a.owner}</div></div>
              <div><div className="text-slate-500">Requests (24h)</div><div className="text-slate-300 tabular-nums">{fmtNum(a.requests24h ?? 0)}</div></div>
            </div>
            <div className="mt-4 flex gap-2">
              <button className="btn-secondary btn-xs" onClick={() => actions.shadowToIntake(a.id)}><ArrowRightCircle className="h-3.5 w-3.5" /> Move to intake triage</button>
              <button className="btn-danger btn-xs" onClick={() => actions.blockShadow(a.id)}><ShieldBan className="h-3.5 w-3.5" /> Block at gateway</button>
            </div>
          </div>
        ))}
        {d.shadowOpen.length === 0 && <div className="lg:col-span-2"><Empty>No open shadow AI detections. Run a discovery scan to look for more.</Empty></div>}
      </div>

      {remediated.length > 0 && (
        <Card title="Remediated shadow AI" subtitle="Detections that were blocked, sent to intake, or onboarded" bodyClass="p-0">
          <table className="w-full">
            <thead><tr><th className="th">Endpoint</th><th className="th">Detected via</th><th className="th">Outcome</th><th className="th">Updated</th></tr></thead>
            <tbody>
              {remediated.map((a) => (
                <tr key={a.id}>
                  <td className="td"><div className="text-slate-200">{a.name}</div><div className="font-mono text-xs text-slate-500">{a.endpoint}</div></td>
                  <td className="td text-xs text-slate-400">{a.detectedVia}</td>
                  <td className="td"><StatusBadge status={a.status} /></td>
                  <td className="td text-xs text-slate-400">{timeAgo(a.lastSeen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
