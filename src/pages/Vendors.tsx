import { useState } from 'react'
import { Handshake, Radar, Download, Send, Inbox, ClipboardCheck, FileSignature, BadgeCheck, CheckCircle2, XCircle, Sparkles, Network, ShieldAlert, ArrowRight } from 'lucide-react'
import { Badge, Card, PageHeader, SeverityBadge, cx, type Tone } from '../components/ui'
import { Metric } from '../components/quality'
import { useStore } from '../lib/store'
import { useGrc } from '../lib/grcStore'
import { QUESTIONS, daysFrom, fmtAnswer, type Contract, type DdqStatus, type Finding, type VendorView } from '../lib/tprm'
import { download, timeAgo, toCsv } from '../lib/util'

const TIER_TONE: Record<number, Tone> = { 1: 'red', 2: 'orange', 3: 'amber', 4: 'slate' }
const DDQ_TONE: Record<DdqStatus, Tone> = { 'Not sent': 'red', Sent: 'amber', Received: 'sky', Reviewed: 'green' }
const CLAUSES: { key: keyof Contract; label: string }[] = [
  { key: 'dpa', label: 'Data processing agreement' },
  { key: 'noTraining', label: 'No training on customer data' },
  { key: 'breachHours', label: 'Breach notice ≤ 72 hours' },
  { key: 'aiAddendum', label: 'AI addendum (model change notice, AI incidents)' },
]
const clauseOk = (c: Contract, k: keyof Contract) => (k === 'breachHours' ? c.breachHours !== null && c.breachHours <= 72 : !!c[k])

function FindingRow({ v, f }: { v: VendorView; f: Finding }) {
  const { actions } = useGrc()
  const fix = f.eventId ? { label: 'Mark reviewed', run: () => actions.reviewVendorEvent(f.eventId!) }
    : f.cert ? { label: 'Request updated report', run: () => actions.renewCert(v.def.id, f.cert!) }
      : f.clause ? { label: 'Amend contract', run: () => actions.amendContract(v.def.id, f.clause!) }
        : f.key.endsWith(':ddq') && v.st.ddq === 'Not sent' ? { label: 'Send questionnaire', run: () => actions.sendDdq(v.def.id) }
          : f.key.endsWith(':ddq') && v.st.ddq === 'Received' ? { label: 'Complete review', run: () => actions.reviewDdq(v.def.id) }
            : f.source === 'Inventory' ? { label: 'Open AI inventory', run: () => { window.location.hash = '#/inventory' } } : null
  return (
    <div className={cx('flex flex-wrap items-center gap-2 border-t border-slate-800 px-4 py-2.5 first:border-t-0', f.excepted && 'opacity-50')}>
      <SeverityBadge sev={f.severity} />
      <div className="flex-1 min-w-[220px]">
        <div className="text-xs text-slate-200">{f.text}</div>
        <div className="text-[11px] text-slate-500">{f.source}{f.blocking ? ' · blocking' : ''}{f.excepted ? ` · exception until ${new Date(f.excepted).toLocaleDateString()}` : ''}</div>
      </div>
      {!f.excepted && fix && <button className="btn-secondary btn-xs" onClick={fix.run}>{fix.label}</button>}
      {!f.excepted && <button className="btn-ghost btn-xs" onClick={() => actions.vendorException(f.key, 90)}>Exception 90d</button>}
    </div>
  )
}

function Detail({ v }: { v: VendorView }) {
  const { actions } = useGrc()
  const gov = useStore()
  const answers = v.st.answers
  const flags = answers ? QUESTIONS.filter((q) => !q.pass(answers[q.id])) : []
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card title="Profile" subtitle={`${v.def.category}${v.def.fictional ? ' · fictional demo vendor' : ''}`}>
          <p className="text-sm text-slate-300">{v.def.services}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md bg-slate-950/60 p-2 ring-1 ring-slate-800"><div className="text-slate-500">Inherent risk</div><div className="text-slate-100">{v.inherent} · <Badge tone={TIER_TONE[v.tier]}>Tier {v.tier}</Badge></div></div>
            <div className="rounded-md bg-slate-950/60 p-2 ring-1 ring-slate-800"><div className="text-slate-500">Residual risk</div><div className="text-slate-100">{v.residual} · <SeverityBadge sev={v.rating} /></div></div>
            <div className="rounded-md bg-slate-950/60 p-2 ring-1 ring-slate-800"><div className="text-slate-500">Most sensitive data</div><div className="text-slate-100">{v.dataMax ?? '—'}</div></div>
            <div className="rounded-md bg-slate-950/60 p-2 ring-1 ring-slate-800"><div className="text-slate-500">Last assessed</div><div className="text-slate-100">{v.st.assessedAt ? timeAgo(v.st.assessedAt) : 'never'}</div></div>
          </div>
          <div className="mt-3 text-[11px] uppercase tracking-wider text-slate-500">AI systems depending on this vendor</div>
          <div className="mt-1 flex flex-wrap gap-1">
            {v.assets.map((a) => <a key={a.id} href="#/inventory" className={cx('rounded px-1.5 py-0.5 text-[11px]', v.shadow.includes(a) ? 'bg-violet-500/15 text-violet-200' : 'bg-slate-800 text-slate-300')}>{a.name}{v.shadow.includes(a) ? ' (shadow)' : ''}</a>)}
            {v.batches > 0 && <a href="#/labeling" className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">{v.batches} labeling batch(es)</a>}
            {!v.assets.length && !v.batches && <span className="text-[11px] text-slate-500">none</span>}
          </div>
          {v.shadow.length > 0 && (
            <button className="mt-3 btn-primary btn-xs" onClick={() => v.shadow.forEach((a) => gov.actions.shadowToIntake(a.id))}>Start onboarding: send {v.shadow.length} usage(s) to intake <ArrowRight className="h-3.5 w-3.5" /></button>
          )}
          <div className="mt-3 text-[11px] uppercase tracking-wider text-slate-500">Fourth parties (subprocessors)</div>
          <div className="mt-1 flex flex-wrap gap-1">{v.st.subprocessors.length ? v.st.subprocessors.map((s) => <Badge key={s}>{s}</Badge>) : <span className="text-[11px] text-slate-500">none disclosed</span>}</div>
        </Card>

        <Card className="xl:col-span-2" title={<span className="flex items-center gap-2">AI due-diligence questionnaire <Badge tone={DDQ_TONE[v.st.ddq]}>{v.st.ddq}</Badge></span>}
          subtitle={v.st.ddq === 'Sent' ? `Sent ${timeAgo(v.st.sentAt!)}` : v.st.assessedAt ? `Reviewed ${timeAgo(v.st.assessedAt)}` : '10 AI-specific questions'}
          actions={<div className="flex gap-2">
            {(v.st.ddq === 'Not sent' || v.st.ddq === 'Reviewed') && <button className="btn-secondary btn-xs" onClick={() => actions.sendDdq(v.def.id)}><Send className="h-3.5 w-3.5" /> {v.st.ddq === 'Reviewed' ? 'Reassess' : 'Send questionnaire'}</button>}
            {v.st.ddq === 'Sent' && <button className="btn-secondary btn-xs" onClick={() => actions.receiveDdq(v.def.id)}><Inbox className="h-3.5 w-3.5" /> Simulate vendor response</button>}
            {v.st.ddq === 'Received' && <button className="btn-primary btn-xs" onClick={() => actions.reviewDdq(v.def.id)}><ClipboardCheck className="h-3.5 w-3.5" /> Complete review</button>}
          </div>} bodyClass="p-0">
          {answers && (v.st.ddq === 'Received' || v.st.ddq === 'Reviewed') && (
            <div className="flex items-start gap-2 border-b border-slate-800 bg-violet-500/5 px-4 py-2.5 text-xs text-violet-200">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <div>Herman review: {flags.length ? `${flags.filter((q) => q.blocking).length} blocking and ${flags.filter((q) => !q.blocking).length} advisory answers miss your requirements. ${flags.filter((q) => q.blocking).map((q) => q.text.replace(/\?$/, '')).join('; ')}${flags.some((q) => q.blocking) ? '. Ask for remediation or contract terms before renewal.' : ''}` : 'All answers meet your requirements.'}</div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Question</th><th className="th">Requirement</th><th className="th">Answer</th><th className="th">Review</th></tr></thead>
              <tbody>
                {QUESTIONS.map((q) => {
                  const a = answers?.[q.id]
                  const show = answers && (v.st.ddq === 'Received' || v.st.ddq === 'Reviewed')
                  return (
                    <tr key={q.id}>
                      <td className="td text-xs text-slate-300">{q.text} {q.blocking && <Badge>blocking</Badge>}</td>
                      <td className="td text-xs text-slate-400 whitespace-nowrap">{q.requirement}</td>
                      <td className="td text-xs text-slate-200 whitespace-nowrap">{show ? fmtAnswer(q, a) : '—'}</td>
                      <td className="td">{show ? (q.pass(a!) ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className={cx('h-4 w-4', q.blocking ? 'text-rose-400' : 'text-amber-400')} />) : <span className="text-[11px] text-slate-600">pending</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card title={<span className="flex items-center gap-2"><FileSignature className="h-4 w-4 text-sky-400" /> Contract & evidence</span>} bodyClass="p-0">
          {CLAUSES.map((c) => {
            const ok = clauseOk(v.st.contract, c.key)
            return (
              <div key={c.key} className="flex items-center gap-2 border-t border-slate-800 px-4 py-2.5 first:border-t-0">
                {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-rose-400" />}
                <span className="flex-1 text-xs text-slate-300">{c.label}</span>
                {!ok && <button className="btn-ghost btn-xs" onClick={() => actions.amendContract(v.def.id, c.key)}>Amend</button>}
              </div>
            )
          })}
          {v.st.certs.map((c) => {
            const d = daysFrom(c.expires)
            return (
              <div key={c.name} className="flex items-center gap-2 border-t border-slate-800 px-4 py-2.5">
                <BadgeCheck className={cx('h-4 w-4', d < 0 ? 'text-rose-400' : d < 60 ? 'text-amber-400' : 'text-emerald-400')} />
                <span className="flex-1 text-xs text-slate-300">{c.name} <span className="text-slate-500">· {d < 0 ? `expired ${-d}d ago` : `expires in ${d}d`}</span></span>
                {d < 60 && <button className="btn-ghost btn-xs" onClick={() => actions.renewCert(v.def.id, c.name)}>Request report</button>}
              </div>
            )
          })}
          {!v.st.certs.length && <div className="border-t border-slate-800 px-4 py-2.5 text-xs text-slate-500">No certifications on file</div>}
        </Card>
        <Card className="xl:col-span-2" title={`Findings · ${v.open.length} open`} subtitle="Generated from the questionnaire, contract, certifications, monitoring and inventory" bodyClass="p-0">
          {v.findings.map((f) => <FindingRow key={f.key} v={v} f={f} />)}
          {!v.findings.length && <div className="flex items-center gap-2 px-4 py-3 text-xs text-emerald-300"><CheckCircle2 className="h-4 w-4" /> No findings</div>}
        </Card>
      </div>
    </div>
  )
}

export default function Vendors({ params }: { params: URLSearchParams }) {
  const { vendors, state, actions, current } = useGrc()
  const list = vendors.filter((v) => v.visible).sort((a, b) => b.residual - a.residual)
  const [sel, setSel] = useState(params.get('v') ?? list[0]?.def.id)
  const v = list.find((x) => x.def.id === sel) ?? list[0]
  const name = (id: string) => vendors.find((x) => x.def.id === id)?.def.name ?? id
  const blocking = list.flatMap((x) => x.open.filter((f) => f.blocking))
  const certIssues = list.filter((x) => x.certStatus === 'Expired' || x.certStatus === 'Expiring').length
  const fourth = Object.entries(list.reduce<Record<string, string[]>>((m, x) => { x.st.subprocessors.forEach((s) => (m[s] ??= []).push(x.def.name)); return m }, {})).sort((a, b) => b[1].length - a[1].length)

  const exportCsv = () => download('third-party-risk.csv', toCsv(list.map((x) => ({
    vendor: x.def.name, category: x.def.category, tier: x.tier, inherent: x.inherent, residual: x.residual, rating: x.rating, ddq: x.st.ddq, soc2: x.certStatus,
    ai_systems: x.assets.map((a) => a.name).join('; '), shadow_usages: x.shadow.length, open_findings: x.open.length, blocking: x.open.filter((f) => f.blocking).length, subprocessors: x.st.subprocessors.join('; '),
  }))), 'text/csv')

  return (
    <>
      <PageHeader icon={<Handshake className="h-5 w-5" />} title="Third-Party Risk"
        subtitle="Every AI vendor Herman can see (model providers, SaaS AI, labeling vendors and those found through shadow AI), tiered by the data and systems that depend on them, assessed with AI-specific due diligence and monitored continuously."
        actions={<>
          <button className="btn-secondary btn-xs" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> Vendor CSV</button>
          <button className="btn-primary btn-xs" onClick={actions.vendorScan}><Radar className="h-3.5 w-3.5" /> Run monitoring scan</button>
        </>} />

      <div className="mb-6 grid grid-cols-2 md:grid-cols-5 gap-3">
        <Metric label="AI vendors" value={list.length} sub={`${list.filter((x) => x.shadow.length && !x.registered).length} found via shadow AI`} />
        <Metric label="Tier 1–2 vendors" value={list.filter((x) => x.tier <= 2).length} sub="critical or high inherent risk" />
        <Metric label="Unassessed" value={list.filter((x) => x.st.ddq === 'Not sent').length} sub="no questionnaire on file" pass={list.some((x) => x.st.ddq === 'Not sent') ? false : null} />
        <Metric label="Blocking findings" value={blocking.length} sub={<a href="#/compliance?c=HC-16" className="hover:text-sky-300">control HC-16 {current['HC-16']?.status === 'pass' ? 'passing' : 'failing'}</a>} pass={blocking.length === 0} />
        <Metric label="SOC 2 expired / expiring" value={certIssues} sub="within 60 days" pass={certIssues ? false : null} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card className="xl:col-span-2" title="Vendor register" subtitle="Sorted by residual risk" bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Vendor</th><th className="th">Tier</th><th className="th">AI systems</th><th className="th">Questionnaire</th><th className="th">SOC 2</th><th className="th">Residual</th><th className="th">Findings</th></tr></thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.def.id} onClick={() => setSel(x.def.id)} className={cx('cursor-pointer hover:bg-slate-800/30', v?.def.id === x.def.id && 'bg-sky-500/5')}>
                    <td className="td"><div className="text-sm text-slate-200">{x.def.name}</div><div className="text-[11px] text-slate-500">{x.def.category}</div></td>
                    <td className="td"><Badge tone={TIER_TONE[x.tier]}>Tier {x.tier}</Badge></td>
                    <td className="td text-xs text-slate-300">{x.assets.length - x.shadow.length + x.batches}{x.shadow.length > 0 && <span className="ml-1 text-violet-300">+{x.shadow.length} shadow</span>}</td>
                    <td className="td"><Badge tone={DDQ_TONE[x.st.ddq]}>{x.st.ddq}</Badge></td>
                    <td className="td"><Badge tone={x.certStatus === 'Valid' ? 'green' : x.certStatus === 'Expiring' ? 'amber' : x.certStatus === 'Expired' ? 'red' : 'slate'}>{x.certStatus}</Badge></td>
                    <td className="td"><div className="flex items-center gap-2"><SeverityBadge sev={x.rating} /><span className="text-xs tabular-nums text-slate-500">{x.residual}</span></div></td>
                    <td className="td text-xs">{x.open.length}{x.open.some((f) => f.blocking) && <span className="ml-1 text-rose-300">({x.open.filter((f) => f.blocking).length} blocking)</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card title={<span className="flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-sky-400" /> Vendor monitoring</span>} subtitle="Incidents, certifications, model changes and subprocessors" bodyClass="p-0">
            <div className="max-h-72 overflow-y-auto">
              {state.vendorEvents.map((e) => (
                <div key={e.id} className={cx('border-t border-slate-800 px-4 py-2.5 first:border-t-0', e.status === 'Reviewed' && 'opacity-60')}>
                  <div className="flex items-center gap-1.5"><SeverityBadge sev={e.severity} /><button className="text-xs font-medium text-slate-200 hover:text-sky-300" onClick={() => setSel(e.vendorId)}>{name(e.vendorId)}</button><span className="text-[11px] text-slate-500">· {e.type} · {timeAgo(e.at)}</span></div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{e.text}</div>
                  {e.status === 'Open' && <button className="mt-1 btn-ghost btn-xs" onClick={() => actions.reviewVendorEvent(e.id)}>Mark reviewed</button>}
                </div>
              ))}
            </div>
          </Card>
          <Card title={<span className="flex items-center gap-2"><Network className="h-4 w-4 text-sky-400" /> Fourth-party concentration</span>} subtitle="Subprocessors shared by several of your vendors" bodyClass="p-0">
            {fourth.slice(0, 6).map(([s, vs]) => (
              <div key={s} className="flex items-center gap-2 border-t border-slate-800 px-4 py-2 first:border-t-0">
                <span className="flex-1 text-xs text-slate-200">{s}</span>
                <span className="text-[11px] text-slate-500 truncate max-w-[180px]" title={vs.join(', ')}>{vs.join(', ')}</span>
                <Badge tone={vs.length >= 3 ? 'red' : vs.length === 2 ? 'amber' : 'slate'}>{vs.length}</Badge>
              </div>
            ))}
          </Card>
        </div>
      </div>

      {v && <><div className="mb-3 flex items-center gap-2"><span className="font-mono text-sm text-slate-500">{v.def.id}</span><h2 className="text-lg font-semibold text-white">{v.def.name}</h2><Badge tone={TIER_TONE[v.tier]}>Tier {v.tier}</Badge><SeverityBadge sev={v.rating} /></div><Detail v={v} /></>}
      <p className="mt-6 text-[11px] text-slate-600">Demo data: vendor answers, certifications, contracts and events are illustrative. Northwind Labeling and Atlas Data Ops are fictional; security events are only attributed to fictional vendors.</p>
    </>
  )
}
