import { Boxes, EyeOff, Plug, ShieldBan, ClipboardList, LayoutDashboard, ArrowRight, Radar, ClipboardCheck, ShieldCheck, Activity, Siren } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useStore, useDerived } from '../lib/store'
import { HOURLY } from '../lib/seed'
import { FRAMEWORKS, type FrameworkKey } from '../lib/frameworks'
import { Card, DecisionBadge, PageHeader, TagList, cx } from '../components/ui'
import { fmtNum, fmtTime } from '../lib/util'

function Kpi({ label, value, icon, tone, sub, href }: { label: string; value: string | number; icon: React.ReactNode; tone: string; sub: string; href: string }) {
  return (
    <a href={href} className="card p-4 hover:border-slate-700 transition-colors group">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <span className={cx('rounded-md p-1.5', tone)}>{icon}</span>
      </div>
      <div className="mt-2 text-2xl font-semibold text-white tabular-nums">{value}</div>
      <div className="mt-1 text-[11px] text-slate-500 group-hover:text-slate-400">{sub}</div>
    </a>
  )
}

const LOOP = [
  { icon: Radar, title: 'Discover', text: 'Find shadow AI from CASB, DNS, EDR & OAuth telemetry', href: '#/inventory?tab=shadow' },
  { icon: ClipboardCheck, title: 'Register', text: 'Intake, risk-score and red-team every AI tool & agent', href: '#/intake' },
  { icon: ShieldCheck, title: 'Enforce', text: 'Gateway guardrails, scoped secrets & MCP allowlists', href: '#/gateway' },
  { icon: Activity, title: 'Observe', text: 'End-to-end traces and audit evidence for every call', href: '#/observability' },
  { icon: Siren, title: 'Detect', text: 'ATLAS-mapped misuse detections with playbooks', href: '#/detection' },
]

export default function Overview() {
  const { state } = useStore()
  const d = useDerived()
  const assetName = (id: string) => state.assets.find((a) => a.id === id)?.name ?? id
  const feed = state.logs.slice(0, 14)

  return (
    <>
      <PageHeader icon={<LayoutDashboard className="h-5 w-5" />} title="Command Center"
        subtitle="One control plane for every AI model, agent, copilot and MCP tool in the enterprise: discover it, govern it, enforce policy at runtime, and prove it to auditors." />

      <div className="card mb-6 p-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          {LOOP.map((s, i) => (
            <a key={s.title} href={s.href} className="group relative flex items-start gap-3 rounded-md p-3 hover:bg-slate-800/50 transition-colors">
              <div className="rounded-md bg-sky-500/10 p-2 text-sky-400 ring-1 ring-sky-500/20"><s.icon className="h-4 w-4" /></div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 flex items-center gap-1"><span className="text-slate-500 font-mono text-xs">{i + 1}</span> {s.title}</div>
                <div className="text-xs text-slate-400 leading-snug">{s.text}</div>
              </div>
              {i < LOOP.length - 1 && <ArrowRight className="hidden md:block absolute -right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600" />}
            </a>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Kpi label="Registered AI assets" value={d.registered.length} icon={<Boxes className="h-4 w-4" />} tone="bg-sky-500/10 text-sky-400" sub={`${d.registered.filter((a) => a.status === 'Approved').length} approved · ${d.registered.filter((a) => a.status === 'Quarantined').length} quarantined`} href="#/inventory" />
        <Kpi label="Shadow AI detections" value={d.shadowOpen.length} icon={<EyeOff className="h-4 w-4" />} tone="bg-violet-500/10 text-violet-400" sub={`${d.shadowAll.length - d.shadowOpen.length} of ${d.shadowAll.length} remediated`} href="#/inventory?tab=shadow" />
        <Kpi label="Active MCP servers & skills" value={d.mcpActive.size} icon={<Plug className="h-4 w-4" />} tone="bg-emerald-500/10 text-emerald-400" sub={[...d.mcpActive].slice(0, 4).join(', ') + (d.mcpActive.size > 4 ? '…' : '')} href="#/gateway" />
        <Kpi label="Policy violations blocked (24h)" value={fmtNum(state.blocked24h)} icon={<ShieldBan className="h-4 w-4" />} tone="bg-rose-500/10 text-rose-400" sub="Live — increments on every gateway BLOCK" href="#/observability?decision=BLOCK" />
        <Kpi label="Pending intake triage" value={d.pendingIntake.length} icon={<ClipboardList className="h-4 w-4" />} tone="bg-amber-500/10 text-amber-400" sub={`${d.pendingIntake.filter((r) => r.riskTier === 'Critical' || r.riskTier === 'High').length} high/critical risk`} href="#/intake" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card className="xl:col-span-2" title="Gateway decisions · last 24h" subtitle="Requests through the AI gateway by enforcement outcome">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={HOURLY} margin={{ left: -10, right: 8, top: 8 }}>
                <defs>
                  {[['a', '#34d399'], ['m', '#fbbf24'], ['b', '#fb7185']].map(([k, c]) => (
                    <linearGradient key={k} id={`g${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.35} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="#1e293b" vertical={false} />
                <XAxis dataKey="hour" tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} axisLine={false} interval={3} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 6, fontSize: 12 }} />
                <Area type="monotone" dataKey="allowed" name="Allowed" stroke="#34d399" fill="url(#ga)" strokeWidth={2} />
                <Area type="monotone" dataKey="masked" name="Masked" stroke="#fbbf24" fill="url(#gm)" strokeWidth={2} />
                <Area type="monotone" dataKey="blocked" name="Blocked" stroke="#fb7185" fill="url(#gb)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Compliance posture" subtitle="Readiness computed live from policy coverage, inventory & alert hygiene">
          <div className="space-y-4">
            {(Object.keys(FRAMEWORKS) as FrameworkKey[]).map((k) => {
              const c = d.compliance[k]
              const f = FRAMEWORKS[k]
              return (
                <div key={k}>
                  <div className="flex items-baseline justify-between mb-1">
                    <span className="text-sm text-slate-200">{f.name}</span>
                    <span className="text-sm font-semibold tabular-nums" style={{ color: f.hex }}>{c.score}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${c.score}%`, background: f.hex }} />
                  </div>
                  <div className="mt-1 flex gap-3 text-[11px] text-slate-500">
                    <span>Policies {Math.round(c.policyCov * 100)}%</span>
                    <span>Inventory {Math.round(c.invCov * 100)}%</span>
                    <span>Alerts triaged {Math.round(c.hygiene * 100)}%</span>
                  </div>
                </div>
              )
            })}
            <p className="text-[11px] text-slate-500 border-t border-slate-800 pt-3">Try it: disable a guardrail in <a className="text-sky-400 hover:underline" href="#/gateway">Gateway</a> or block a shadow endpoint and watch these scores move.</p>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2" title="Live gateway activity" subtitle="Simulated events flowing through the AI gateway in real time" bodyClass="p-0"
          actions={<a href="#/observability" className="text-xs text-sky-400 hover:underline">Open traces →</a>}>
          <ul className="divide-y divide-slate-800/80 max-h-[420px] overflow-y-auto">
            {feed.map((l) => (
              <li key={l.traceId} className="animate-slidein">
                <a href={`#/observability?trace=${l.traceId}`} className="flex items-start gap-3 px-4 py-2.5 hover:bg-slate-800/40">
                  <span className="mt-0.5 w-16 shrink-0 font-mono text-[11px] text-slate-500">{fmtTime(l.timestamp)}</span>
                  <span className="w-[150px] shrink-0"><DecisionBadge decision={l.decision} flagged={l.flagged} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-slate-200 truncate">{assetName(l.assetId)} <span className="text-slate-500">· {l.userId}{l.toolCall ? ` · ${l.toolCall}` : ''}</span></span>
                    <span className="block text-xs text-slate-500 truncate">{l.decision === 'ALLOW' && !l.flagged ? l.promptSnippet : l.reason}</span>
                  </span>
                  {l.triggeredPolicy && <span className="hidden sm:block font-mono text-[11px] text-slate-500">{l.triggeredPolicy}</span>}
                </a>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Open misuse alerts" subtitle="Mapped to MITRE ATLAS & OWASP LLM Top 10" bodyClass="p-0" actions={<a href="#/detection" className="text-xs text-sky-400 hover:underline">Triage →</a>}>
          <ul className="divide-y divide-slate-800/80">
            {d.openAlerts.slice(0, 6).map((a) => (
              <li key={a.id}>
                <a href={`#/detection?alert=${a.id}`} className="block px-4 py-3 hover:bg-slate-800/40">
                  <div className="flex items-center gap-2">
                    <span className={cx('h-2 w-2 rounded-full', a.severity === 'Critical' ? 'bg-rose-500' : a.severity === 'High' ? 'bg-orange-400' : 'bg-amber-400')} />
                    <span className="text-sm text-slate-200 truncate">{a.title}</span>
                  </div>
                  <div className="mt-1.5 pl-4"><TagList tags={a.frameworkTags} max={3} /></div>
                </a>
              </li>
            ))}
            {d.openAlerts.length === 0 && <li className="px-4 py-6 text-sm text-slate-500 text-center">No open alerts</li>}
          </ul>
        </Card>
      </div>
    </>
  )
}
