import { useMemo, useState } from 'react'
import { ClipboardCheck, Send, ChevronRight, X, Gauge } from 'lucide-react'
import { useStore } from '../lib/store'
import { scoreIntake, SCOPES, MCP_SERVERS, PROVIDERS } from '../lib/risk'
import type { AssetType, DataClass, IntakeStage } from '../lib/types'
import { Badge, Card, PageHeader, RiskBadge, cx, riskTone } from '../components/ui'
import { timeAgo } from '../lib/util'
import { FEATURES } from '../lib/quality'

const COLUMNS: IntakeStage[] = ['New Intake', 'Security & Access Review', 'Red Team Check', 'Eval Gate', 'Approved', 'Rejected']
const NEXT_LABEL: Partial<Record<IntakeStage, string>> = { 'New Intake': 'Start security review', 'Security & Access Review': 'Send to red team', 'Red Team Check': 'Send to eval gate', 'Eval Gate': 'Approve' }
const COL_ACCENT: Record<IntakeStage, string> = { 'New Intake': 'bg-sky-400', 'Security & Access Review': 'bg-amber-400', 'Red Team Check': 'bg-orange-400', 'Eval Gate': 'bg-violet-400', Approved: 'bg-emerald-400', Rejected: 'bg-rose-400' }

const EMPTY = { title: '', submitter: '', purpose: '', provider: 'Anthropic', assetType: 'Agent' as AssetType, dataClassification: 'Internal' as DataClass, requestedScopes: [] as string[], requestedMcps: [] as string[] }

export default function Intake() {
  const { state, actions } = useStore()
  const [f, setF] = useState(EMPTY)
  const [open, setOpen] = useState<string | null>(null)
  const risk = useMemo(() => scoreIntake(f), [f])
  const toggle = (key: 'requestedScopes' | 'requestedMcps', v: string) => setF((s) => ({ ...s, [key]: s[key].includes(v) ? s[key].filter((x) => x !== v) : [...s[key], v] }))
  const valid = f.title.trim() && f.submitter.trim() && f.purpose.trim()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    actions.submitIntake({ ...f, riskScore: risk.score, riskTier: risk.tier })
    setF(EMPTY)
  }

  return (
    <>
      <PageHeader icon={<ClipboardCheck className="h-5 w-5" />} title="Governance Intake & Triage"
        subtitle="Every new AI tool, agent or MCP integration is submitted, risk-scored automatically, reviewed for access and secrets, red-teamed, then approved into the inventory with least-privilege grants." />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card className="xl:col-span-2" title="Submit an AI tool or agent request">
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className="label">Name</label><input className="input" placeholder="e.g. Vendor Risk Questionnaire Agent" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
            <div><label className="label">Submitter / team</label><input className="input" placeholder="e.g. GRC · A. Patel" value={f.submitter} onChange={(e) => setF({ ...f, submitter: e.target.value })} /></div>
            <div className="md:col-span-2"><label className="label">Business purpose</label><textarea className="input min-h-[64px]" placeholder="What will it do, for whom, and with what data?" value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} /></div>
            <div><label className="label">Model provider</label><select className="input" value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })}>{PROVIDERS.map((p) => <option key={p}>{p}</option>)}</select></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Asset type</label><select className="input" value={f.assetType} onChange={(e) => setF({ ...f, assetType: e.target.value as AssetType })}>{['Agent', 'Model', 'SaaS Copilot', 'Plugin', 'MCP Server'].map((p) => <option key={p}>{p}</option>)}</select></div>
              <div><label className="label">Data classification</label><select className="input" value={f.dataClassification} onChange={(e) => setF({ ...f, dataClassification: e.target.value as DataClass })}>{['Public', 'Internal', 'Confidential', 'Restricted'].map((p) => <option key={p}>{p}</option>)}</select></div>
            </div>
            <div className="md:col-span-2">
              <label className="label">Requested permissions / scopes</label>
              <div className="flex flex-wrap gap-1.5">
                {SCOPES.map((s) => (
                  <button type="button" key={s.id} onClick={() => toggle('requestedScopes', s.id)} title={`+${s.weight} risk`}
                    className={cx('rounded-md px-2 py-1 text-xs ring-1 ring-inset transition-colors', f.requestedScopes.includes(s.id) ? 'bg-sky-500/15 text-sky-200 ring-sky-500/50' : 'bg-slate-950 text-slate-400 ring-slate-700 hover:text-slate-200')}>
                    <span className="font-mono">{s.id}</span> <span className="text-slate-500">· {s.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="label">Plugins / MCP servers requested</label>
              <div className="flex flex-wrap gap-1.5">
                {MCP_SERVERS.map((m) => (
                  <button type="button" key={m} onClick={() => toggle('requestedMcps', m)}
                    className={cx('rounded-md px-2 py-1 text-xs font-mono ring-1 ring-inset transition-colors', f.requestedMcps.includes(m) ? 'bg-sky-500/15 text-sky-200 ring-sky-500/50' : 'bg-slate-950 text-slate-400 ring-slate-700 hover:text-slate-200')}>mcp:{m}</button>
                ))}
              </div>
            </div>
            <div className="md:col-span-2 flex items-center justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setF(EMPTY)}>Clear</button>
              <button type="button" className="btn-secondary" onClick={() => setF({ title: 'Vendor Risk Questionnaire Agent', submitter: 'GRC · A. Patel', purpose: 'Auto-answer vendor security questionnaires from our SOC 2 evidence library and post drafts to Jira for review.', provider: 'Anthropic', assetType: 'Agent', dataClassification: 'Confidential', requestedScopes: ['read:docs', 'write:tickets'], requestedMcps: ['google-drive', 'jira'] })}>Fill example</button>
              <button type="submit" className="btn-primary" disabled={!valid}><Send className="h-4 w-4" /> Submit for triage</button>
            </div>
          </form>
        </Card>

        <Card title={<span className="flex items-center gap-2"><Gauge className="h-4 w-4 text-slate-400" /> Automated risk score</span>} subtitle="Recalculates as you edit the request">
          <div className="flex items-center gap-4 mb-4">
            <div className="relative h-20 w-20">
              <svg viewBox="0 0 36 36" className="h-20 w-20 -rotate-90">
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="#1e293b" strokeWidth="3.2" />
                <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.2" strokeLinecap="round" strokeDasharray={`${risk.score} 100`}
                  stroke={risk.tier === 'Low' ? '#34d399' : risk.tier === 'Medium' ? '#fbbf24' : risk.tier === 'High' ? '#fb923c' : '#fb7185'} className="transition-all duration-500" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-xl font-semibold text-white tabular-nums">{risk.score}</div>
            </div>
            <div>
              <RiskBadge tier={risk.tier} />
              <p className="mt-1 text-xs text-slate-400">
                {risk.tier === 'Low' && 'Eligible for fast-track approval.'}
                {risk.tier === 'Medium' && 'Standard security review + scoped secrets.'}
                {risk.tier === 'High' && 'Requires red-team check and HITL on write scopes.'}
                {risk.tier === 'Critical' && 'Requires DPIA, red team and CISO sign-off.'}
              </p>
            </div>
          </div>
          <ul className="space-y-1 text-xs">
            {risk.parts.map((p) => (
              <li key={p.label} className="flex justify-between gap-2 border-b border-slate-800/70 pb-1"><span className="text-slate-400">{p.label}</span><span className="font-mono text-slate-300">+{p.points}</span></li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-slate-500">Tiers: &lt;25 Low · &lt;50 Medium · &lt;75 High · ≥75 Critical. Aligns with NIST AI RMF MAP 4.1 and ISO/IEC 42001 A.5.2 impact assessment.</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {COLUMNS.map((col) => {
          const items = state.intake.filter((r) => r.stage === col)
          return (
            <div key={col} className="rounded-lg bg-slate-900/40 border border-slate-800 flex flex-col min-h-[200px]">
              <div className="flex items-center gap-2 px-3 py-2.5 border-b border-slate-800">
                <span className={cx('h-2 w-2 rounded-full', COL_ACCENT[col])} />
                <span className="text-xs font-semibold text-slate-300">{col}</span>
                <span className="ml-auto text-xs text-slate-500">{items.length}</span>
              </div>
              <div className="p-2 space-y-2 flex-1">
                {items.map((r) => (
                  <div key={r.id} className="animate-slidein rounded-md bg-slate-900 border border-slate-800 p-3 hover:border-slate-700">
                    <button className="w-full text-left" onClick={() => setOpen(open === r.id ? null : r.id)}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-slate-500">{r.id}</span>
                        <Badge tone={riskTone(r.riskTier)}>{r.riskTier} · {r.riskScore}</Badge>
                      </div>
                      <div className="mt-1 text-sm font-medium text-slate-100 leading-snug">{r.title}</div>
                      <div className="text-[11px] text-slate-500">{r.submitter} · {timeAgo(r.createdAt)}</div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Badge>{r.dataClassification}</Badge>
                        {r.requestedScopes.slice(0, 3).map((s) => <Badge key={s} tone={s.startsWith('read') ? 'slate' : 'orange'}>{s}</Badge>)}
                        {r.requestedMcps.map((m) => <Badge key={m} tone="sky">mcp:{m}</Badge>)}
                      </div>
                    </button>
                    {open === r.id && (
                      <div className="mt-2 border-t border-slate-800 pt-2 space-y-1">
                        <p className="text-xs text-slate-400">{r.purpose}</p>
                        {r.notes.map((n, i) => <p key={i} className="text-[11px] text-slate-500 flex gap-1"><ChevronRight className="h-3 w-3 mt-0.5 shrink-0" />{n}</p>)}
                      </div>
                    )}
                    {r.stage === 'Eval Gate' && FEATURES.some((f) => f.intakeId === r.id) ? (
                      <div className="mt-3 flex gap-1.5">
                        <a href={`#/launch?f=${FEATURES.find((f) => f.intakeId === r.id)!.id}`} className="btn btn-xs flex-1 justify-center bg-violet-600 hover:bg-violet-500 text-white">Open launch review</a>
                        <button className="btn-ghost btn-xs hover:!text-rose-300" title="Reject" onClick={() => actions.rejectIntake(r.id)}><X className="h-3.5 w-3.5" /></button>
                      </div>
                    ) : NEXT_LABEL[r.stage] && (
                      <div className="mt-3 flex gap-1.5">
                        <button className={cx('btn-xs flex-1 justify-center', r.stage === 'Eval Gate' ? 'btn bg-emerald-600 hover:bg-emerald-500 text-white' : 'btn-secondary')} onClick={() => actions.advanceIntake(r.id)}>{NEXT_LABEL[r.stage]}</button>
                        <button className="btn-ghost btn-xs hover:!text-rose-300" title="Reject" onClick={() => actions.rejectIntake(r.id)}><X className="h-3.5 w-3.5" /></button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
