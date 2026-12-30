import { useMemo, useState } from 'react'
import { FileCode2, FlaskConical, Upload, History, CheckCircle2, XCircle, ShieldCheck, ArrowRight } from 'lucide-react'
import { Badge, Card, DecisionBadge, PageHeader, TagList, Toggle, cx, type Tone } from '../components/ui'
import { CodeBlock, lineDiff } from '../components/code'
import { useStore } from '../lib/store'
import { useGrc } from '../lib/grcStore'
import { OPS, RESOURCE_TYPES, gatewayRego, complies, gatewaySuite, planResources, runTests, toRego, type Enforcement, type Op, type PolicyTest, type Rule, type TfPolicy } from '../lib/grc'
import { timeAgo } from '../lib/util'

const ENF_TONE: Record<Enforcement, Tone> = { deny: 'red', warn: 'amber', off: 'slate' }

function Tabs({ tab }: { tab: string }) {
  return (
    <div className="mb-5 flex gap-2">
      {[['terraform', 'Infrastructure policies (Terraform)'], ['gateway', 'Runtime policies (AI gateway)']].map(([id, label]) => (
        <a key={id} href={`#/pac?tab=${id}`} className={cx('rounded-md border px-3 py-1.5 text-sm', tab === id ? 'border-sky-500/50 bg-sky-500/10 text-sky-200' : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700')}>{label}</a>
      ))}
    </div>
  )
}

function Editor({ p }: { p: TfPolicy }) {
  const { state, actions } = useGrc()
  const [rule, setRule] = useState<Rule>(p.rule)
  const [tests, setTests] = useState<PolicyTest[]>(p.tests)
  const [note, setNote] = useState('')
  const set = (patch: Partial<Rule>) => setRule((r) => ({ ...r, ...patch }))
  const changed = JSON.stringify(rule) !== JSON.stringify(p.rule) || JSON.stringify(tests) !== JSON.stringify(p.tests)
  const results = runTests(rule, tests)
  const passing = results.filter((r) => r.pass).length
  const published = toRego(p.id, p.rule)
  const draft = toRego(p.id, rule)

  const impact = useMemo(() => {
    const targets = [
      ...state.live.map((r) => ({ r, where: 'live' })),
      ...state.plans.filter((x) => x.status === 'Open').flatMap((x) => planResources(x).map((r) => ({ r, where: `PR #${x.pr}` }))),
    ]
    const was = targets.map((t) => p.rule.enforcement !== 'off' && !complies(p.rule, t.r))
    const now = targets.map((t) => rule.enforcement !== 'off' && !complies(rule, t.r))
    return {
      newly: targets.filter((_, i) => now[i] && !was[i]),
      fixed: targets.filter((_, i) => was[i] && !now[i]),
      still: targets.filter((_, i) => was[i] && now[i]),
    }
  }, [state.live, state.plans, p, rule])

  return (
    <div className="space-y-6">
      <Card title={<span className="flex items-center gap-2">{p.name} <Badge tone={ENF_TONE[p.rule.enforcement]}>{p.rule.enforcement}</Badge> <Badge>v{p.history.length}</Badge></span>} subtitle={p.description}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div>
            <label className="label">Resource type</label>
            <select className="input" value={rule.resourceType} onChange={(e) => set({ resourceType: e.target.value })}>{RESOURCE_TYPES.map((t) => <option key={t} value={t}>{t === '*' ? 'any resource' : t}</option>)}</select>
          </div>
          <div>
            <label className="label">Attribute</label>
            <input className="input font-mono" value={rule.field} onChange={(e) => set({ field: e.target.value })} />
          </div>
          <div>
            <label className="label">Requirement</label>
            <select className="input" value={rule.op} onChange={(e) => set({ op: e.target.value as Op })}>{(Object.keys(OPS) as Op[]).map((o) => <option key={o} value={o}>{OPS[o].label}</option>)}</select>
          </div>
          <div>
            <label className="label">Value</label>
            <input className="input font-mono" disabled={!OPS[rule.op].needsValue} value={OPS[rule.op].needsValue ? rule.value : ''} onChange={(e) => set({ value: e.target.value })} />
          </div>
          <div className="md:col-span-2 xl:col-span-3">
            <label className="label">Violation message</label>
            <input className="input" value={rule.message} onChange={(e) => set({ message: e.target.value })} />
          </div>
          <div>
            <label className="label">Enforcement</label>
            <div className="flex gap-1">
              {(['deny', 'warn', 'off'] as Enforcement[]).map((e) => (
                <button key={e} onClick={() => set({ enforcement: e })} className={cx('btn btn-xs flex-1 justify-center ring-1', rule.enforcement === e ? (e === 'deny' ? 'bg-rose-500/20 text-rose-200 ring-rose-500/40' : e === 'warn' ? 'bg-amber-500/20 text-amber-200 ring-amber-500/40' : 'bg-slate-700 text-slate-200 ring-slate-600') : 'bg-slate-900 text-slate-400 ring-slate-700')}>{e}</button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6">
        <Card title={`${p.id.replace(/^tf\./, '')}.rego`} subtitle={changed ? 'Draft diff against the published version' : 'Published version'}>
          <CodeBlock lines={changed ? lineDiff(published, draft) : draft.map((text) => ({ text }))} />
        </Card>

        <Card title={<span className="flex items-center gap-2"><FlaskConical className="h-4 w-4 text-sky-400" /> Unit tests <Badge tone={passing === results.length ? 'green' : 'red'}>opa test: {passing}/{results.length} pass</Badge></span>} subtitle="Click an expectation to flip it" bodyClass="p-0">
          <table className="w-full">
            <thead><tr><th className="th">Test</th><th className="th">Input</th><th className="th">Expect</th><th className="th">Actual</th><th className="th" /></tr></thead>
            <tbody>
              {results.map(({ test, actual, pass }) => (
                <tr key={test.id}>
                  <td className="td text-xs text-slate-200">{test.name}</td>
                  <td className="td font-mono text-[11px] text-slate-400">{JSON.stringify({ ...test.values, ...(test.tags ? { tags: test.tags } : {}) })}</td>
                  <td className="td"><button onClick={() => setTests((ts) => ts.map((t) => (t.id === test.id ? { ...t, expect: t.expect === 'deny' ? 'allow' : 'deny' } : t)))}><Badge tone={test.expect === 'deny' ? 'red' : 'green'}>{test.expect}</Badge></button></td>
                  <td className="td"><Badge tone={actual === 'deny' ? 'red' : 'green'}>{actual}</Badge></td>
                  <td className="td">{pass ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-rose-400" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card title="Impact preview" subtitle="Draft evaluated against live infrastructure and open pull requests">
          {!changed ? <div className="text-xs text-slate-500">Edit the rule to see what it would change. Currently {impact.still.length} violation(s): {impact.still.map((t) => `${t.r.address} (${t.where})`).join(', ') || 'none'}.</div> : (
            <div className="space-y-2 text-xs">
              <div><Badge tone="red">{impact.newly.length} newly failing</Badge> <span className="text-slate-400">{impact.newly.map((t) => `${t.r.address} (${t.where})`).join(', ')}</span></div>
              <div><Badge tone="green">{impact.fixed.length} newly passing</Badge> <span className="text-slate-400">{impact.fixed.map((t) => `${t.r.address} (${t.where})`).join(', ')}</span></div>
              <div><Badge>{impact.still.length} unchanged violations</Badge> <span className="text-slate-400">{impact.still.map((t) => `${t.r.address} (${t.where})`).join(', ')}</span></div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[220px]">
              <label className="label">Change note</label>
              <input className="input" placeholder="e.g. raise retention minimum for audit" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <button className="btn-primary" disabled={!changed || passing !== results.length} title={passing !== results.length ? 'All unit tests must pass' : undefined}
              onClick={() => { actions.publishPolicy(p.id, rule, tests, note || 'Updated rule'); setNote('') }}>
              <Upload className="h-4 w-4" /> Publish v{p.history.length + 1}
            </button>
            {changed && <button className="btn-ghost" onClick={() => { setRule(p.rule); setTests(p.tests) }}>Discard</button>}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Publishing updates the bundle that CI uses to check pull requests and that continuous monitoring uses to check controls.</p>
        </Card>

        <Card title={<span className="flex items-center gap-2"><History className="h-4 w-4 text-sky-400" /> Version history</span>} bodyClass="p-0">
          <table className="w-full">
            <thead><tr><th className="th">Version</th><th className="th">Rule</th><th className="th">Note</th><th className="th">Author</th><th className="th">When</th></tr></thead>
            <tbody>
              {[...p.history].reverse().map((h) => (
                <tr key={h.version}>
                  <td className="td font-mono text-xs">v{h.version}</td>
                  <td className="td font-mono text-[11px] text-slate-400">{h.rule.field} {OPS[h.rule.op].label} {OPS[h.rule.op].needsValue ? h.rule.value : ''} · {h.rule.enforcement}</td>
                  <td className="td text-xs text-slate-300">{h.note}</td>
                  <td className="td text-xs text-slate-400">{h.author}</td>
                  <td className="td text-xs text-slate-500">{timeAgo(h.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  )
}

function GatewayTab({ sel }: { sel: string }) {
  const { state, actions } = useStore()
  const p = state.policies.find((x) => x.id === sel) ?? state.policies[0]
  const suite = gatewaySuite(state.policies, state.assets)
  const failing = suite.filter((t) => !t.pass).length
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <Card title="Gateway policy bundle" subtitle="Enforced on every prompt and tool call" bodyClass="p-0">
        {state.policies.map((x) => (
          <div key={x.id} className={cx('flex items-center gap-3 border-t border-slate-800 px-4 py-2.5 first:border-t-0', x.id === p.id && 'bg-sky-500/5')}>
            <a href={`#/pac?tab=gateway&p=${x.id}`} className="flex-1 min-w-0">
              <div className={cx('truncate text-sm', x.enabled ? 'text-slate-200' : 'text-slate-500 line-through')}>{x.name}</div>
              <div className="font-mono text-[11px] text-slate-500">{x.id} · {x.action}</div>
            </a>
            <Toggle checked={x.enabled} onChange={() => actions.togglePolicy(x.id)} label={`Toggle ${x.name}`} />
          </div>
        ))}
      </Card>
      <div className="xl:col-span-2 space-y-6">
        <Card title={`${p.id.toLowerCase()}.rego`} subtitle={p.description} actions={<a href="#/gateway" className="btn-ghost btn-xs">Try it in the gateway <ArrowRight className="h-3.5 w-3.5" /></a>}>
          <CodeBlock lines={gatewayRego(p).map((text) => ({ text }))} />
          <div className="mt-2"><TagList tags={p.frameworkRef} /></div>
        </Card>
        <Card title={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-sky-400" /> Regression suite <Badge tone={failing ? 'red' : 'green'}>{suite.length - failing}/{suite.length} pass</Badge></span>}
          subtitle="Known-good and known-bad prompts replayed through the live policy bundle. Turn a policy off to watch tests (and control HC-11) fail." bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Case</th><th className="th">Prompt</th><th className="th">Expected</th><th className="th">Actual</th><th className="th">Policy</th><th className="th" /></tr></thead>
              <tbody>
                {suite.map((t) => (
                  <tr key={t.id} className={t.pass ? '' : 'bg-rose-500/5'}>
                    <td className="td text-xs text-slate-200 whitespace-nowrap">{t.name}</td>
                    <td className="td text-[11px] text-slate-400 max-w-sm truncate" title={t.prompt}>{t.prompt}</td>
                    <td className="td"><DecisionBadge decision={t.expected} /></td>
                    <td className="td"><DecisionBadge decision={t.actual} /></td>
                    <td className="td font-mono text-[11px] text-slate-500">{t.policy ?? '—'}</td>
                    <td className="td">{t.pass ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-rose-400" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )
}

export default function PolicyCode({ params }: { params: URLSearchParams }) {
  const tab = params.get('tab') === 'gateway' ? 'gateway' : 'terraform'
  const { state } = useGrc()
  const sel = state.tfPolicies.find((x) => x.id === params.get('p')) ?? state.tfPolicies[0]
  return (
    <>
      <PageHeader icon={<FileCode2 className="h-5 w-5" />} title="Policy as Code"
        subtitle="Guardrails written as versioned Rego policies with unit tests. The same bundle blocks risky Terraform in CI, enforces runtime rules at the AI gateway, and drives continuous control checks." />
      <Tabs tab={tab} />
      {tab === 'gateway' ? <GatewayTab sel={params.get('p') ?? ''} /> : (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
          <Card title="Policy bundle" subtitle={`${state.tfPolicies.length} policies · policies/terraform`} bodyClass="p-0">
            {state.tfPolicies.map((x) => {
              const ok = runTests(x.rule, x.tests).every((t) => t.pass)
              return (
                <a key={x.id} href={`#/pac?p=${x.id}`} className={cx('block border-t border-slate-800 px-4 py-2.5 first:border-t-0 hover:bg-slate-800/30', x.id === sel.id && 'bg-sky-500/5')}>
                  <div className="text-sm text-slate-200">{x.name}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="font-mono">{x.id}</span><Badge tone={ENF_TONE[x.rule.enforcement]}>{x.rule.enforcement}</Badge><span>v{x.history.length}</span>
                    {!ok && <Badge tone="red">tests failing</Badge>}
                  </div>
                </a>
              )
            })}
          </Card>
          <div className="xl:col-span-3"><Editor key={sel.id + sel.history.length} p={sel} /></div>
        </div>
      )}
    </>
  )
}
