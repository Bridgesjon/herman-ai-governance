import { useState } from 'react'
import { Send, Inbox, ClipboardCheck, Sparkles, CheckCircle2, XCircle, CircleDashed, ShieldCheck, CornerDownRight, FileText, UserCheck } from 'lucide-react'
import { Badge, Card, cx, type Tone } from './ui'
import { useGrc } from '../lib/grcStore'
import { BANK, assess, type SectionId } from '../lib/assessment'
import type { DdqStatus, VendorView } from '../lib/tprm'
import { timeAgo } from '../lib/util'

export const DDQ_TONE: Record<DdqStatus, Tone> = { 'Not sent': 'red', Sent: 'amber', 'In progress': 'sky', Received: 'sky', Reviewed: 'green' }
const SKIP: Record<SectionId, string> = { core: '', data: 'no customer data', ai: 'no AI models', workforce: 'no human annotators', agent: 'no agent tool access', fourth: 'no subprocessors', regulatory: 'Tier 3–4 vendor' }

export default function AdaptiveAssessment({ v }: { v: VendorView }) {
  const { actions } = useGrc()
  const answers = v.st.answers ?? {}
  const res = assess(v.profile, answers)
  const included = res.sections.filter((s) => s.reason)
  const [tab, setTab] = useState<SectionId>(included[0]?.id ?? 'core')
  const active = included.some((s) => s.id === tab) ? tab : included[0]?.id
  const editable = v.st.ddq === 'In progress' || v.st.ddq === 'Received' || v.st.ddq === 'Reviewed'
  const rows = res.results.filter((r) => r.q.section === active)
  const parent = (id?: string) => BANK.find((q) => q.id === id)

  return (
    <Card className="xl:col-span-2" title={<span className="flex items-center gap-2">Adaptive risk assessment <Badge tone={DDQ_TONE[v.st.ddq]}>{v.st.ddq}</Badge></span>}
      subtitle={`Tier ${v.tier} ${v.def.category.toLowerCase()} → ${included.length} of ${res.sections.length} sections · ${res.results.length} questions (${res.followUps} adaptive follow-ups)${v.st.assessedAt ? ` · reviewed ${timeAgo(v.st.assessedAt)}` : ''}`}
      actions={<div className="flex flex-wrap gap-2">
        {v.st.ddq === 'Not sent' && <><button className="btn-secondary btn-xs" onClick={() => actions.sendDdq(v.def.id)}><Send className="h-3.5 w-3.5" /> Send to vendor</button><button className="btn-ghost btn-xs" onClick={() => actions.startAssessment(v.def.id)}><UserCheck className="h-3.5 w-3.5" /> Assess internally</button></>}
        {v.st.ddq === 'Sent' && <button className="btn-secondary btn-xs" onClick={() => actions.receiveDdq(v.def.id)}><Inbox className="h-3.5 w-3.5" /> Simulate vendor response</button>}
        {(v.st.ddq === 'In progress' || v.st.ddq === 'Received') && <button className="btn-primary btn-xs" disabled={res.unanswered.length > 0} title={res.unanswered.length ? 'Answer every applicable question first' : undefined} onClick={() => actions.reviewDdq(v.def.id)}><ClipboardCheck className="h-3.5 w-3.5" /> Submit review</button>}
        {v.st.ddq === 'Reviewed' && <button className="btn-secondary btn-xs" onClick={() => actions.sendDdq(v.def.id)}><Send className="h-3.5 w-3.5" /> Reassess</button>}
      </div>} bodyClass="p-0">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-1.5 border-b border-slate-800 p-3">
        {res.sections.map((s) => {
          const sc = res.bySection.find((b) => b.id === s.id)
          return s.reason ? (
            <button key={s.id} onClick={() => setTab(s.id)} title={s.reason} className={cx('rounded-md border px-2 py-1.5 text-left', active === s.id ? 'border-sky-500/50 bg-sky-500/10' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700')}>
              <div className="text-[11px] font-medium text-slate-200 leading-tight">{s.title}</div>
              <div className="text-[10px] text-slate-500 leading-tight truncate">{s.reason}</div>
              {sc && <div className="mt-1 flex items-center gap-1"><span className="h-1 flex-1 rounded bg-slate-800"><span className={cx('block h-1 rounded', sc.score >= 85 ? 'bg-emerald-500' : sc.score >= 60 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: `${sc.score}%` }} /></span><span className="text-[10px] text-slate-500">{sc.n}q</span></div>}
            </button>
          ) : (
            <div key={s.id} className="rounded-md border border-dashed border-slate-800 px-2 py-1.5 opacity-60">
              <div className="text-[11px] text-slate-500 leading-tight line-through">{s.title}</div>
              <div className="text-[10px] text-slate-600 leading-tight">skipped: {SKIP[s.id]}</div>
            </div>
          )
        })}
      </div>

      {v.st.ddq === 'Not sent' || v.st.ddq === 'Sent' ? (
        <div className="px-4 py-3 text-xs text-slate-400">
          {v.st.ddq === 'Sent' ? `Sent ${timeAgo(v.st.sentAt!)}. The vendor sees only the ${res.results.length} questions in scope; follow-ups unlock as they answer.` : `Scope is generated from this vendor's profile. Preview: ${res.results.length} questions across ${included.length} sections before any follow-ups.`}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 px-4 py-2 text-[11px] text-slate-400">
            <span>Answered {res.answered}/{res.results.length}</span>
            <span className="h-1.5 w-32 rounded bg-slate-800"><span className="block h-1.5 rounded bg-sky-500" style={{ width: `${(res.answered / Math.max(1, res.results.length)) * 100}%` }} /></span>
            <span>Score <span className={cx('font-semibold', res.score >= 85 ? 'text-emerald-300' : res.score >= 60 ? 'text-amber-300' : 'text-rose-300')}>{res.score}</span>/100{res.unanswered.length ? ' (open items score 0)' : ''}</span>
            <span className="text-rose-300">{res.blockingFails.length} blocking</span><span className="text-amber-300">{res.advisoryFails.length} advisory</span><span className="text-violet-300">{res.mitigated.length} mitigated by follow-up</span>
          </div>
          {(res.blockingFails.length > 0 || res.mitigated.length > 0) && (
            <div className="flex items-start gap-2 border-b border-slate-800 bg-violet-500/5 px-4 py-2 text-xs text-violet-200">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <div>Herman review: {res.blockingFails.length ? `${res.blockingFails.length} blocking gap(s): ${res.blockingFails.map((r) => r.q.text.replace(/\?$/, '')).join('; ')}.` : 'No blocking gaps.'} {res.mitigated.length ? `${res.mitigated.length} failed answer(s) are offset by follow-up commitments.` : ''}</div>
            </div>
          )}
          <div className="divide-y divide-slate-800">
            {rows.map(({ q, answer, status }) => (
              <div key={q.id} className={cx('flex flex-wrap items-center gap-3 px-4 py-2.5', q.followUpOf && 'bg-slate-950/40 pl-8')}>
                <div className="flex-1 min-w-[260px]">
                  {q.followUpOf && <div className="flex items-center gap-1 text-[10px] text-violet-300"><CornerDownRight className="h-3 w-3" /> Follow-up, triggered by the answer to "{parent(q.followUpOf)?.text.slice(0, 48)}…"</div>}
                  <div className="text-xs text-slate-200">{q.text} {q.blocking && <Badge>blocking</Badge>}</div>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                    <span>requirement: {q.requirement}</span>
                    {q.evidence && v.tier <= 2 && <span className="inline-flex items-center gap-1 text-sky-300"><FileText className="h-3 w-3" /> evidence: {q.evidence}</span>}
                    {q.minTier && <span>asked for Tier ≤ {q.minTier}</span>}
                  </div>
                </div>
                {q.kind === 'bool' ? (
                  <div className="flex gap-1">
                    {[true, false].map((b) => (
                      <button key={String(b)} disabled={!editable} onClick={() => actions.setAnswer(v.def.id, q.id, answer === b ? undefined : b)}
                        className={cx('btn btn-xs w-12 justify-center ring-1', answer === b ? 'bg-sky-500/20 text-sky-100 ring-sky-500/50' : 'bg-slate-900 text-slate-400 ring-slate-700')}>{b ? 'Yes' : 'No'}</button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <input type="number" disabled={!editable} className="input !w-20 !py-1 text-xs" value={answer === undefined ? '' : String(answer)} onChange={(e) => actions.setAnswer(v.def.id, q.id, e.target.value === '' ? undefined : +e.target.value)} />
                    <span className="text-[11px] text-slate-500">{q.unit}</span>
                  </div>
                )}
                <div className="w-24 text-[11px]">
                  {status === 'pass' && <span className="flex items-center gap-1 text-emerald-300"><CheckCircle2 className="h-4 w-4" /> meets</span>}
                  {status === 'fail' && <span className={cx('flex items-center gap-1', q.blocking ? 'text-rose-300' : 'text-amber-300')}><XCircle className="h-4 w-4" /> {q.blocking ? 'gap' : 'advisory'}</span>}
                  {status === 'mitigated' && <span className="flex items-center gap-1 text-violet-300"><ShieldCheck className="h-4 w-4" /> mitigated</span>}
                  {status === 'unanswered' && <span className="flex items-center gap-1 text-slate-500"><CircleDashed className="h-4 w-4" /> open</span>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}
