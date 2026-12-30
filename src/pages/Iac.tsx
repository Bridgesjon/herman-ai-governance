import { useState } from 'react'
import { Layers, GitPullRequest, GitMerge, Wrench, XCircle, CheckCircle2, AlertTriangle, Undo2, FileCode2, Radar, MousePointerClick, ChevronDown, ChevronRight } from 'lucide-react'
import { Badge, Card, PageHeader, TagList, cx } from '../components/ui'
import { Metric } from '../components/quality'
import { CodeBlock } from '../components/code'
import { useGrc } from '../lib/grcStore'
import { computeDrift, planDiff, toHcl, violations, type Val } from '../lib/grc'
import { timeAgo } from '../lib/util'

const show = (v: Val | undefined) => (v === undefined ? 'null' : JSON.stringify(v))

export default function Iac({ params }: { params: URLSearchParams }) {
  const { state, actions, planViolations } = useGrc()
  const [sel, setSel] = useState(params.get('pr') ?? state.plans.find((p) => p.status === 'Open')?.id ?? state.plans[0]?.id)
  const [open, setOpen] = useState<string | null>(null)
  const plan = state.plans.find((p) => p.id === sel)
  const drift = computeDrift(state.code, state.live)
  const liveV = violations(state.tfPolicies, state.live)
  const openPlans = state.plans.filter((p) => p.status === 'Open')
  const blocked = openPlans.filter((p) => planViolations(p).some((v) => v.level === 'deny'))
  const pv = plan ? planViolations(plan) : []
  const deny = pv.filter((v) => v.level === 'deny')

  return (
    <>
      <PageHeader icon={<Layers className="h-5 w-5" />} title="Infrastructure as Code"
        subtitle="The AI platform (model endpoints, training-data buckets, vector stores, IAM, guardrails) is defined in Terraform. Every pull request is checked against policy as code before apply, and live infrastructure is continuously compared with code to catch drift."
        actions={<a href="#/pac" className="btn-secondary btn-xs"><FileCode2 className="h-3.5 w-3.5" /> Policies</a>} />

      <div className="mb-6 grid grid-cols-2 md:grid-cols-5 gap-3">
        <Metric label="Managed resources" value={state.code.length} sub="acme/ai-platform-infra · main" />
        <Metric label="Open pull requests" value={openPlans.length} sub="terraform plan on every push" />
        <Metric label="Blocked by policy" value={blocked.length} sub="deny rules fail CI" pass={blocked.length ? false : null} />
        <Metric label="Drifted attributes" value={drift.length} sub="live ≠ code" pass={drift.length === 0} />
        <Metric label="Live policy violations" value={liveV.length} sub={`${liveV.filter((v) => v.level === 'deny').length} deny · ${liveV.filter((v) => v.level === 'warn').length} warn`} pass={liveV.length === 0} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card className="xl:col-span-2" title={<span className="flex items-center gap-2"><GitPullRequest className="h-4 w-4 text-sky-400" /> Terraform pull requests</span>} subtitle="CI runs terraform plan, then evaluates the plan with OPA before merge is allowed">
          <div className="mb-4 flex flex-wrap gap-2">
            {state.plans.map((p) => {
              const v = planViolations(p)
              const d = v.some((x) => x.level === 'deny')
              return (
                <button key={p.id} onClick={() => setSel(p.id)} className={cx('rounded-md border px-3 py-1.5 text-left text-xs transition-colors', sel === p.id ? 'border-sky-500/50 bg-sky-500/10' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700')}>
                  <div className="flex items-center gap-1.5 font-medium text-slate-200">
                    #{p.pr}
                    {p.status === 'Applied' ? <Badge tone="violet">merged</Badge> : p.status === 'Closed' ? <Badge>closed</Badge> : d ? <Badge tone="red">blocked</Badge> : v.length ? <Badge tone="amber">warn</Badge> : <Badge tone="green">passing</Badge>}
                  </div>
                  <div className="max-w-[220px] truncate text-slate-500">{p.title}</div>
                </button>
              )
            })}
          </div>

          {plan && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-100">#{plan.pr} {plan.title}</div>
                  <div className="text-xs text-slate-500"><span className="font-mono">{plan.branch}</span> → main · opened by {plan.author} {timeAgo(plan.openedAt)}</div>
                </div>
                {plan.status === 'Open' && (
                  <div className="flex gap-2">
                    <button className="btn-ghost btn-xs" onClick={() => actions.closePlan(plan.id)}>Close</button>
                    <button className="btn-primary btn-xs" disabled={deny.length > 0} onClick={() => actions.applyPlan(plan.id)} title={deny.length ? 'Fix deny violations first' : 'Merge and terraform apply'}>
                      <GitMerge className="h-3.5 w-3.5" /> Merge & apply
                    </button>
                  </div>
                )}
              </div>

              {plan.changes.map((c) => (
                <div key={c.resource.address}>
                  <div className="mb-1 flex items-center gap-2 text-xs text-slate-400">
                    <Badge tone={c.action === 'create' ? 'green' : c.action === 'delete' ? 'red' : 'amber'}>{c.action}</Badge>
                    <span className="font-mono">{c.resource.address}</span><span className="text-slate-600">· {c.resource.file}</span>
                  </div>
                  <CodeBlock lines={planDiff(c, state.code.find((r) => r.address === c.resource.address))} />
                </div>
              ))}

              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Policy check · conftest / OPA
                  {pv.length === 0 ? <Badge tone="green">all {state.tfPolicies.filter((p) => p.rule.enforcement !== 'off').length} policies pass</Badge> : <Badge tone={deny.length ? 'red' : 'amber'}>{deny.length} deny · {pv.length - deny.length} warn</Badge>}
                </div>
                <div className="space-y-2">
                  {pv.map((v) => (
                    <div key={v.policyId + v.address} className={cx('flex flex-wrap items-center gap-2 rounded-md border px-3 py-2', v.level === 'deny' ? 'border-rose-500/30 bg-rose-500/5' : 'border-amber-500/30 bg-amber-500/5')}>
                      {v.level === 'deny' ? <XCircle className="h-4 w-4 text-rose-400" /> : <AlertTriangle className="h-4 w-4 text-amber-400" />}
                      <div className="flex-1 min-w-[200px]">
                        <div className="text-xs text-slate-200">{v.message}</div>
                        <a href={`#/pac?p=${v.policyId}`} className="font-mono text-[11px] text-sky-400 hover:underline">{v.policyId}</a>
                      </div>
                      {plan.status === 'Open' && <button className="btn-secondary btn-xs" onClick={() => actions.fixViolation(plan.id, v.policyId, v.address)}><Wrench className="h-3.5 w-3.5" /> Commit suggested fix</button>}
                    </div>
                  ))}
                  {pv.length === 0 && <div className="flex items-center gap-2 text-xs text-emerald-300"><CheckCircle2 className="h-4 w-4" /> No policy violations in this plan</div>}
                </div>
              </div>

              <div className="rounded-md bg-slate-950/60 p-3 font-mono text-[11px] text-slate-500 ring-1 ring-slate-800">
                {plan.log.map((l, i) => <div key={i}>$ {l}</div>)}
              </div>
              <TagList tags={['SOC2:CC8.1', 'ISO27:A.8.32', 'ISO27:A.8.9']} />
            </div>
          )}
        </Card>

        <Card title={<span className="flex items-center gap-2"><Radar className="h-4 w-4 text-sky-400" /> Drift detection</span>} subtitle="Terraform state vs. AWS Config, checked continuously"
          actions={<button className="btn-secondary btn-xs" onClick={actions.consoleChange} title="Simulate someone changing infrastructure outside of Terraform"><MousePointerClick className="h-3.5 w-3.5" /> Simulate console change</button>}>
          <div className="space-y-2">
            {drift.map((d) => {
              const meta = state.driftMeta[`${d.address}|${d.field}`]
              return (
                <div key={d.address + d.field} className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="font-mono text-xs text-slate-200 break-all">{d.address}.<span className="text-amber-300">{d.field}</span></div>
                  <div className="mt-1 grid grid-cols-2 gap-2 text-[11px]">
                    <div><div className="text-slate-500">code</div><div className="font-mono text-emerald-300 break-all">{show(d.code)}</div></div>
                    <div><div className="text-slate-500">live</div><div className="font-mono text-rose-300 break-all">{show(d.live)}</div></div>
                  </div>
                  {meta && <div className="mt-1 text-[11px] text-slate-500">Changed by {meta.actor} via {meta.via} · {timeAgo(meta.at)}</div>}
                  <div className="mt-2 flex gap-2">
                    <button className="btn-primary btn-xs" onClick={() => actions.revertDrift(d.address, d.field)}><Undo2 className="h-3.5 w-3.5" /> Revert to code</button>
                    <button className="btn-ghost btn-xs" onClick={() => actions.codifyDrift(d.address, d.field)}>Codify live value</button>
                  </div>
                </div>
              )
            })}
            {!drift.length && <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Live infrastructure matches code</div>}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Drift fails control <a className="text-sky-400 hover:underline" href="#/compliance?c=HC-10">HC-10</a>, and any drifted value that breaks a policy also fails that policy's control.</p>
        </Card>
      </div>

      <Card title="Managed resources" subtitle="Click a resource to see its Terraform" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Resource</th><th className="th">File</th><th className="th">Owner</th><th className="th">Data class</th><th className="th">Live policy status</th><th className="th">Drift</th></tr></thead>
            <tbody>
              {state.code.map((r) => {
                const live = state.live.find((x) => x.address === r.address) ?? r
                const v = violations(state.tfPolicies, [live])
                const dr = drift.filter((d) => d.address === r.address)
                return [
                  <tr key={r.address} className="cursor-pointer hover:bg-slate-800/30" onClick={() => setOpen(open === r.address ? null : r.address)}>
                    <td className="td font-mono text-xs text-slate-200"><span className="inline-flex items-center gap-1">{open === r.address ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}{r.address}</span></td>
                    <td className="td font-mono text-[11px] text-slate-500">{r.file}</td>
                    <td className="td text-xs">{r.tags.owner ?? <span className="text-amber-300">missing</span>}</td>
                    <td className="td text-xs">{r.tags.data_class ?? '—'}</td>
                    <td className="td">{v.length ? <div className="flex flex-wrap gap-1">{v.map((x) => <Badge key={x.policyId} tone={x.level === 'deny' ? 'red' : 'amber'}>{x.policyId}</Badge>)}</div> : <Badge tone="green">compliant</Badge>}</td>
                    <td className="td">{dr.length ? <Badge tone="amber">{dr.length} drifted</Badge> : <span className="text-xs text-slate-600">in sync</span>}</td>
                  </tr>,
                  open === r.address && <tr key={r.address + '-hcl'}><td colSpan={6} className="td bg-slate-950/40"><CodeBlock lines={toHcl(r).map((text) => ({ text }))} /></td></tr>,
                ]
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
