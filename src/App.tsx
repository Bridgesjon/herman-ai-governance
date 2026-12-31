import { useEffect, useState } from 'react'
import { LayoutDashboard, Boxes, ClipboardCheck, ShieldCheck, Activity, Siren, Network, RotateCcw, Radio, Pause, ShieldHalf, Menu, X, FlaskConical, Tags, Rocket, Layers, FileCode2, ClipboardList, Target, Landmark, Handshake } from 'lucide-react'
import { useStore, useDerived } from './lib/store'
import { POLICY_VERSION } from './lib/seed'
import { Toasts, cx } from './components/ui'
import Overview from './pages/Overview'
import Inventory from './pages/Inventory'
import Intake from './pages/Intake'
import Gateway from './pages/Gateway'
import Observability from './pages/Observability'
import Detection from './pages/Detection'
import Architecture from './pages/Architecture'
import EvalLab from './pages/EvalLab'
import Labeling from './pages/Labeling'
import Launch from './pages/Launch'
import Iac from './pages/Iac'
import PolicyCode from './pages/PolicyCode'
import Compliance from './pages/Compliance'
import Risk from './pages/Risk'
import RegIntel from './pages/RegIntel'
import Vendors from './pages/Vendors'
import { useReg } from './lib/useReg'
import { useRisk } from './lib/useRisk'
import { useGrc } from './lib/grcStore'
import { useQuality } from './lib/qualityStore'

const NAV = [
  { id: 'overview', label: 'Command Center', icon: LayoutDashboard, section: 'Governance' },
  { id: 'inventory', label: 'AI Inventory & Shadow AI', icon: Boxes },
  { id: 'intake', label: 'Intake & Triage', icon: ClipboardCheck },
  { id: 'gateway', label: 'Gateway & Guardrails', icon: ShieldCheck },
  { id: 'observability', label: 'Tracing & Audit', icon: Activity },
  { id: 'detection', label: 'Detection & Alerts', icon: Siren },
  { id: 'evals', label: 'Eval Lab', icon: FlaskConical, section: 'AI quality & launch' },
  { id: 'labeling', label: 'Labeling Ops', icon: Tags },
  { id: 'launch', label: 'Launch Readiness', icon: Rocket },
  { id: 'risk', label: 'Objectives & Risk', icon: Target, section: 'GRC engineering' },
  { id: 'regintel', label: 'Regulatory Intelligence', icon: Landmark },
  { id: 'vendors', label: 'Third-Party Risk', icon: Handshake },
  { id: 'compliance', label: 'Compliance as Code', icon: ClipboardList },
  { id: 'iac', label: 'Infrastructure as Code', icon: Layers },
  { id: 'pac', label: 'Policy as Code', icon: FileCode2 },
  { id: 'architecture', label: 'Architecture', icon: Network, section: 'Reference' },
] as { id: string; label: string; icon: typeof Network; section?: string }[]

function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, '')
  const [page, query = ''] = h.split('?')
  return { page: NAV.some((n) => n.id === page) ? page : 'overview', params: new URLSearchParams(query) }
}

export default function App() {
  const [route, setRoute] = useState(parseHash)
  const [menuOpen, setMenuOpen] = useState(false)
  const { live, actions } = useStore()
  const d = useDerived()
  const quality = useQuality()
  const grc = useGrc()
  const outOfAppetite = useRisk().filter((r) => r.out).length
  const newRegs = useReg().filter((r) => r.a.assessment === 'New').length
  const failingControls = Object.values(grc.current).filter((r) => r.status === 'fail').length

  useEffect(() => {
    const on = () => { setRoute(parseHash()); setMenuOpen(false); document.getElementById('main')?.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const counts: Record<string, number | undefined> = {
    inventory: d.shadowOpen.length || undefined,
    intake: d.pendingIntake.length || undefined,
    detection: d.openAlerts.length || undefined,
    compliance: failingControls || undefined,
    risk: outOfAppetite || undefined,
    regintel: newRegs || undefined,
    vendors: grc.vendors.filter((v) => v.visible && (v.rating === 'High' || v.rating === 'Critical')).length || undefined,
  }

  const Page = { overview: Overview, inventory: Inventory, intake: Intake, gateway: Gateway, observability: Observability, detection: Detection, architecture: Architecture, evals: EvalLab, labeling: Labeling, launch: Launch, iac: Iac, pac: PolicyCode, compliance: Compliance, risk: Risk, regintel: RegIntel, vendors: Vendors }[route.page]!

  return (
    <div className="flex h-full">
      <aside className={cx('fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-slate-800 bg-slate-950 flex flex-col transition-transform lg:static lg:translate-x-0', menuOpen ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-slate-800">
          <div className="rounded-md bg-sky-500/15 p-1.5 ring-1 ring-sky-500/30"><ShieldHalf className="h-5 w-5 text-sky-400" /></div>
          <div>
            <div className="text-sm font-semibold text-white leading-tight">Herman</div>
            <div className="text-[11px] text-slate-500 leading-tight">AI Governance & GRC</div>
          </div>
          <button className="ml-auto lg:hidden text-slate-400" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {NAV.map((n) => {
            const active = route.page === n.id
            return (
              <div key={n.id}>
              {n.section && <div className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600">{n.section}</div>}
              <a href={`#/${n.id}`} className={cx('flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors', active ? 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200')}>
                <n.icon className="h-4 w-4" />
                <span className="flex-1">{n.label}</span>
                {counts[n.id] !== undefined && <span className={cx('rounded-full px-1.5 text-[10px] font-semibold', n.id === 'detection' || n.id === 'compliance' || n.id === 'risk' || n.id === 'vendors' ? 'bg-rose-500/20 text-rose-300' : n.id === 'inventory' ? 'bg-violet-500/20 text-violet-300' : 'bg-amber-500/20 text-amber-300')}>{counts[n.id]}</span>}
              </a>
              </div>
            )
          })}
        </nav>
        <div className="border-t border-slate-800 p-3 space-y-2">
          <div className="rounded-md bg-slate-900 px-3 py-2 text-[11px] text-slate-500 leading-relaxed">
            Demo environment · all data is simulated and stored in your browser.
          </div>
          <button className="btn-ghost btn-xs w-full justify-center" onClick={() => { quality.actions.reset(); grc.actions.reset(); actions.reset() }}><RotateCcw className="h-3.5 w-3.5" /> Reset demo data</button>
        </div>
      </aside>
      {menuOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 shrink-0 border-b border-slate-800 bg-slate-950/80 backdrop-blur flex items-center gap-3 px-4 lg:px-6">
          <button className="lg:hidden text-slate-400" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-800">env: prod-us-east-1</span>
            <span className="rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-800">policy: {POLICY_VERSION}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => actions.setLive(!live)} className={cx('btn btn-xs ring-1', live ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30' : 'bg-slate-900 text-slate-400 ring-slate-700')} title="Toggle simulated gateway traffic">
              {live ? <><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span> Live gateway traffic</> : <><Pause className="h-3.5 w-3.5" /> Traffic paused</>}
            </button>
            <a href="#/gateway" className="btn-primary btn-xs hidden sm:inline-flex"><Radio className="h-3.5 w-3.5" /> Test a prompt</a>
          </div>
        </header>
        <main id="main" className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1440px] p-4 lg:p-6 animate-fadein" key={`${route.page}?${route.params.toString()}`}>
            <Page params={route.params} />
          </div>
        </main>
      </div>
      <Toasts />
    </div>
  )
}
