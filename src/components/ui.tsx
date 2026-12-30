import type { ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react'
import type { AssetStatus, Decision, RiskTier, Severity, AlertStatus, IntakeStage } from '../lib/types'
import { FRAMEWORKS, parseTag } from '../lib/frameworks'
import { useStore } from '../lib/store'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

export function navigate(path: string) {
  window.location.hash = path.startsWith('#') ? path : `#/${path.replace(/^\//, '')}`
}

export function PageHeader({ icon, title, subtitle, actions }: { icon: ReactNode; title: string; subtitle: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-lg bg-sky-500/10 p-2 text-sky-400 ring-1 ring-sky-500/20">{icon}</div>
        <div>
          <h1 className="text-xl font-semibold text-white">{title}</h1>
          <p className="text-sm text-slate-400 max-w-3xl">{subtitle}</p>
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, subtitle, actions, children, className, bodyClass }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cx('card', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-slate-100">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={cx('p-4', bodyClass)}>{children}</div>
    </section>
  )
}

const TONES = {
  slate: 'bg-slate-500/10 text-slate-300 ring-slate-500/30',
  green: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30',
  amber: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
  red: 'bg-rose-500/10 text-rose-300 ring-rose-500/30',
  sky: 'bg-sky-500/10 text-sky-300 ring-sky-500/30',
  violet: 'bg-violet-500/10 text-violet-300 ring-violet-500/30',
  orange: 'bg-orange-500/10 text-orange-300 ring-orange-500/30',
}
export type Tone = keyof typeof TONES

export function Badge({ children, tone = 'slate', className, title }: { children: ReactNode; tone?: Tone; className?: string; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset', TONES[tone], className)}>
      {children}
    </span>
  )
}

export const riskTone = (t: RiskTier | Severity): Tone => (t === 'Low' ? 'green' : t === 'Medium' ? 'amber' : t === 'High' ? 'orange' : 'red')
export const RiskBadge = ({ tier }: { tier: RiskTier }) => <Badge tone={riskTone(tier)}>{tier}</Badge>
export const SeverityBadge = ({ sev }: { sev: Severity }) => <Badge tone={riskTone(sev)}>{sev}</Badge>

export function StatusBadge({ status }: { status: AssetStatus }) {
  const tone: Tone = status === 'Approved' ? 'green' : status === 'Under Review' || status === 'In Triage' ? 'amber' : status === 'Unregistered' ? 'violet' : 'red'
  return <Badge tone={tone}>{status}</Badge>
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  const tone: Tone = status === 'Open' ? 'red' : status === 'Investigating' ? 'amber' : status === 'Escalated' ? 'violet' : 'green'
  return <Badge tone={tone}>{status}</Badge>
}

export function StageBadge({ stage }: { stage: IntakeStage }) {
  const tone: Tone = stage === 'Approved' ? 'green' : stage === 'Rejected' ? 'red' : stage === 'Red Team Check' ? 'orange' : stage === 'Eval Gate' ? 'violet' : stage === 'New Intake' ? 'sky' : 'amber'
  return <Badge tone={tone}>{stage}</Badge>
}

export function DecisionBadge({ decision, flagged, size = 'sm' }: { decision: Decision; flagged?: boolean; size?: 'sm' | 'lg' }) {
  const map = {
    ALLOW: { tone: 'green' as Tone, label: 'ALLOWED' },
    MASK: { tone: 'amber' as Tone, label: 'MASKED' },
    BLOCK: { tone: 'red' as Tone, label: 'BLOCKED' },
  }[decision]
  return (
    <span className="inline-flex items-center gap-1">
      <Badge tone={map.tone} className={size === 'lg' ? 'text-sm px-2.5 py-1 font-semibold tracking-wide' : 'font-semibold tracking-wide'}>{map.label}</Badge>
      {flagged && <Badge tone="violet" className={size === 'lg' ? 'text-sm px-2.5 py-1' : ''}>FLAGGED</Badge>}
    </span>
  )
}

export function FrameworkTag({ tag }: { tag: string }) {
  const { fw, label, title } = parseTag(tag)
  const f = FRAMEWORKS[fw]
  if (!f) return null
  return <span title={title} className={cx('inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[10.5px] font-mono ring-1 ring-inset cursor-help', f.color, f.ring)}>{label}</span>
}

export function TagList({ tags, max }: { tags: string[]; max?: number }) {
  const shown = max ? tags.slice(0, max) : tags
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((t) => <FrameworkTag key={t} tag={t} />)}
      {max && tags.length > max && <span className="text-[11px] text-slate-500">+{tags.length - max}</span>}
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange}
      className={cx('relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors', checked ? 'bg-sky-500' : 'bg-slate-700')}>
      <span className={cx('inline-block h-4 w-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-4' : 'translate-x-0.5')} />
    </button>
  )
}

export function ResultIcon({ result, className = 'h-4 w-4' }: { result: string; className?: string }) {
  if (result === 'pass') return <CheckCircle2 className={cx(className, 'text-emerald-400')} />
  if (result === 'warn') return <AlertTriangle className={cx(className, 'text-amber-400')} />
  if (result === 'fail') return <XCircle className={cx(className, 'text-rose-400')} />
  return <Info className={cx(className, 'text-slate-500')} />
}

export function Toasts() {
  const { toasts } = useStore()
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80">
      {toasts.map((t) => (
        <div key={t.id} className={cx('animate-slidein rounded-md border px-3 py-2 text-sm shadow-lg backdrop-blur',
          t.tone === 'success' && 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100',
          t.tone === 'warn' && 'border-amber-500/40 bg-amber-950/90 text-amber-100',
          t.tone === 'error' && 'border-rose-500/40 bg-rose-950/90 text-rose-100',
          t.tone === 'info' && 'border-slate-600 bg-slate-900/95 text-slate-100')}>
          {t.msg}
        </div>
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">{children}</div>
}
