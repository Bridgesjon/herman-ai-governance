import type { ReactNode } from 'react'
import { FEATURES, type FeatureId } from '../lib/quality'
import { cx } from './ui'

export function FeatureTabs({ page, active, extra }: { page: string; active: FeatureId; extra?: (id: FeatureId) => ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {FEATURES.map((f) => (
        <a key={f.id} href={`#/${page}?f=${f.id}`} className={cx('rounded-lg border px-3 py-2 text-left transition-colors', active === f.id ? 'border-sky-500/50 bg-sky-500/10' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700')}>
          <div className={cx('text-sm font-medium', active === f.id ? 'text-sky-200' : 'text-slate-200')}>{f.name}</div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500"><span className="font-mono">{f.intakeId}</span>· {f.owner}{extra?.(f.id)}</div>
        </a>
      ))}
    </div>
  )
}

export function Metric({ label, value, sub, pass }: { label: string; value: ReactNode; sub?: ReactNode; pass?: boolean | null }) {
  return (
    <div className={cx('card p-3', pass === true && 'ring-1 ring-inset ring-emerald-500/30', pass === false && 'ring-1 ring-inset ring-rose-500/40')}>
      <div className="text-[11px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className={cx('mt-1 text-xl font-semibold tabular-nums', pass === false ? 'text-rose-300' : pass === true ? 'text-emerald-300' : 'text-white')}>{value}</div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  )
}
