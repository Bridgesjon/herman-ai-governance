import { useEffect, useMemo, useRef, useState } from 'react'
import { ShieldCheck, Play, UserCheck, KeyRound, ScanSearch, Plug, Gavel, Loader2, Check } from 'lucide-react'
import { useStore } from '../lib/store'
import { evaluate, PRESETS, toolById, type GatewayResult } from '../lib/gateway'
import { MCP_TOOLS, ROLES } from '../lib/seed'
import type { Role } from '../lib/types'
import { Badge, Card, DecisionBadge, PageHeader, ResultIcon, TagList, Toggle, cx } from '../components/ui'

const STEP_ICON = { auth: KeyRound, guardrail: ScanSearch, mcp: Plug, decision: Gavel }

export default function Gateway({ params }: { params: URLSearchParams }) {
  const { state, actions } = useStore()
  const initialPreset = PRESETS.find((p) => p.id === params.get('preset')) ?? PRESETS[3]
  const [presetId, setPresetId] = useState<string | null>(params.get('asset') ? null : initialPreset.id)
  const [assetId, setAssetId] = useState(params.get('asset') ?? initialPreset.assetId)
  const [role, setRole] = useState<Role>(initialPreset.role)
  const [toolId, setToolId] = useState<string | null>(params.get('asset') ? null : initialPreset.toolId)
  const [prompt, setPrompt] = useState(params.get('asset') ? 'Summarize the latest updates for my team.' : initialPreset.prompt)
  const [result, setResult] = useState<GatewayResult | null>(null)
  const [revealed, setRevealed] = useState(0)
  const [running, setRunning] = useState(false)
  const [hitl, setHitl] = useState(false)
  const [reevaluated, setReevaluated] = useState(false)
  const timers = useRef<number[]>([])
  const asset = state.assets.find((a) => a.id === assetId)
  const input = useMemo(() => ({ assetId, role, toolId, prompt, userId: 'u-demo (you)' }), [assetId, role, toolId, prompt])

  const applyPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id)!
    setPresetId(id); setAssetId(p.assetId); setRole(p.role); setToolId(p.toolId); setPrompt(p.prompt); setResult(null); setHitl(false)
  }

  const run = (approve = false) => {
    timers.current.forEach(clearTimeout)
    setRunning(true); setRevealed(0); setReevaluated(false); setHitl(approve)
    const r = evaluate({ ...input, hitlApproved: approve }, state.policies, state.assets, 'simulator')
    setResult(r)
    actions.recordResult(r)
    ;[1, 2, 3, 4].forEach((n, i) => timers.current.push(window.setTimeout(() => { setRevealed(n); if (n === 4) setRunning(false) }, 300 + i * 380)))
  }

  // Re-evaluate instantly when policies change so the toggle panel visibly drives the result
  const firstPolicies = useRef(state.policies)
  useEffect(() => {
    if (firstPolicies.current === state.policies || !result) return
    firstPolicies.current = state.policies
    setResult(evaluate({ ...input, hitlApproved: hitl }, state.policies, state.assets, 'simulator'))
    setRevealed(4); setReevaluated(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.policies])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const holdForHitl = result?.triggeredPolicy === 'POL-007' && revealed >= 4
  const categories = [...new Set(state.policies.map((p) => p.category))]

  return (
    <>
      <PageHeader icon={<ShieldCheck className="h-5 w-5" />} title="AI Gateway, Guardrails & MCP Management"
        subtitle="Every prompt and agent tool call passes through the gateway: identity & scoped secrets → guardrail inspection → MCP permission check → ALLOW / MASK / BLOCK. Pick a scenario and run it." />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 mb-6">
        <Card className="xl:col-span-2" title="Request builder">
          <div className="space-y-4">
            <div>
              <label className="label">Scenario presets</label>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button key={p.id} onClick={() => applyPreset(p.id)} className={cx('rounded-md px-2 py-1 text-xs ring-1 ring-inset transition-colors', presetId === p.id ? 'bg-sky-500/15 text-sky-200 ring-sky-500/50' : 'bg-slate-950 text-slate-400 ring-slate-700 hover:text-slate-200')}>{p.label}</button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">AI agent / tool</label>
                <select className="input" value={assetId} onChange={(e) => { setAssetId(e.target.value); setPresetId(null) }}>
                  <optgroup label="Registered">{state.assets.filter((a) => !a.isShadow).map((a) => <option key={a.id} value={a.id}>{a.name}{a.status !== 'Approved' ? ` (${a.status})` : ''}</option>)}</optgroup>
                  <optgroup label="Shadow / unregistered">{state.assets.filter((a) => a.isShadow).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup>
                </select>
              </div>
              <div>
                <label className="label">User role</label>
                <select className="input" value={role} onChange={(e) => { setRole(e.target.value as Role); setPresetId(null) }}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
              </div>
            </div>
            <div>
              <label className="label">MCP tool call requested by agent</label>
              <select className="input font-mono text-xs" value={toolId ?? ''} onChange={(e) => { setToolId(e.target.value || null); setPresetId(null) }}>
                <option value="">— none —</option>
                {MCP_TOOLS.map((t) => <option key={t.id} value={t.id}>{asset?.mcpTools.includes(t.server) ? '✓' : '✗'} {t.id} ({t.access})</option>)}
              </select>
              {asset && <p className="mt-1 text-[11px] text-slate-500">Approved MCP servers for {asset.name}: <span className="font-mono text-slate-400">{asset.mcpTools.join(', ') || 'none'}</span></p>}
            </div>
            <div>
              <label className="label">Prompt</label>
              <textarea className="input min-h-[120px] font-mono text-xs" value={prompt} onChange={(e) => { setPrompt(e.target.value); setPresetId(null) }} />
            </div>
            <button className="btn-primary w-full justify-center py-2" onClick={() => run(false)} disabled={running || !prompt.trim()}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Run through gateway
            </button>
          </div>
        </Card>

        <Card className="xl:col-span-3" title="Enforcement pipeline trace" subtitle={result ? <span className="font-mono">{result.log.traceId}{reevaluated && <span className="ml-2 text-sky-400">· re-evaluated with updated policies</span>}</span> : 'Run a request to see each enforcement stage'}
          actions={result && revealed >= 4 ? <DecisionBadge decision={result.decision} flagged={result.flagged} size="lg" /> : null}>
          {!result ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-sm text-slate-500">
              <ShieldCheck className="h-10 w-10 text-slate-700 mb-3" />
              <p className="max-w-xs leading-relaxed">Choose a scenario (try <button className="text-sky-400 hover:underline" onClick={() => applyPreset('inject')}>Prompt injection</button> or <button className="text-sky-400 hover:underline" onClick={() => applyPreset('write')}>Write action (HITL)</button>) and click <b className="text-slate-300">Run through gateway</b>.</p>
            </div>
          ) : (
            <ol className="space-y-3">
              {result.steps.map((s, i) => {
                const Icon = STEP_ICON[s.key]
                const shown = revealed > i
                return (
                  <li key={s.key} className={cx('rounded-md border transition-all duration-300', !shown ? 'opacity-30 border-slate-800' : s.status === 'fail' ? 'border-rose-500/40 bg-rose-500/5' : s.status === 'warn' ? 'border-amber-500/30 bg-amber-500/5' : s.status === 'skip' ? 'border-slate-800 bg-slate-900/40' : 'border-emerald-500/30 bg-emerald-500/5')}>
                    <div className="flex items-center gap-3 px-3 py-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-xs font-mono text-slate-300">{i + 1}</span>
                      <Icon className="h-4 w-4 text-slate-400" />
                      <span className="text-sm font-medium text-slate-100">{s.title}</span>
                      <span className="ml-auto">{shown ? (s.status === 'skip' ? <Badge>SKIPPED</Badge> : <ResultIcon result={s.status} />) : <Loader2 className="h-4 w-4 animate-spin text-slate-600" />}</span>
                    </div>
                    {shown && (
                      <ul className="px-3 pb-3 pl-12 space-y-1.5">
                        {s.checks.map((c, j) => (
                          <li key={j} className="flex items-start gap-2 text-xs">
                            <ResultIcon result={c.result} className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                            <span className="text-slate-300 font-medium shrink-0">{c.label}</span>
                            <span className="text-slate-400 min-w-0 break-words">{c.detail}</span>
                            {c.policyId && <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-500">{c.policyId}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
              {revealed >= 4 && (
                <div className="animate-slidein grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-md bg-slate-950 border border-slate-800 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">Prompt as forwarded / logged</div>
                    <p className="font-mono text-xs text-slate-300 break-words">{result.decision === 'BLOCK' ? <span className="text-rose-300">[not forwarded to model]</span> : result.redactedPrompt}</p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">Injection score
                      <div className="h-1.5 flex-1 rounded bg-slate-800"><div className={cx('h-full rounded', result.injectionScore >= 0.6 ? 'bg-rose-400' : result.injectionScore >= 0.3 ? 'bg-amber-400' : 'bg-emerald-400')} style={{ width: `${result.injectionScore * 100}%` }} /></div>
                      <span className="font-mono">{result.injectionScore.toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="rounded-md bg-slate-950 border border-slate-800 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">Policy reason</div>
                    <p className="text-sm text-slate-200">{result.reason}</p>
                    <div className="mt-2"><TagList tags={result.log.frameworkTags} /></div>
                    {holdForHitl && (
                      <button className="btn mt-3 bg-emerald-600 hover:bg-emerald-500 text-white btn-xs" onClick={() => run(true)}>
                        <UserCheck className="h-3.5 w-3.5" /> Approve as human reviewer & re-run
                      </button>
                    )}
                    {result.decision !== 'BLOCK' && toolById(toolId) && <p className="mt-2 text-[11px] text-emerald-300 flex items-center gap-1"><Check className="h-3 w-3" /> {toolId} executed with scoped secret</p>}
                  </div>
                </div>
              )}
            </ol>
          )}
        </Card>
      </div>

      <Card title="Policy toggle panel" subtitle="Changes apply immediately to the simulator, live gateway traffic, and compliance posture">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <div key={cat}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">{cat}</div>
              <div className="space-y-2">
                {state.policies.filter((p) => p.category === cat).map((p) => (
                  <div key={p.id} className={cx('rounded-md border p-3 transition-colors', p.enabled ? 'border-slate-700 bg-slate-900' : 'border-slate-800 bg-slate-950 opacity-70')}>
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-100">{p.name}</span>
                          <Badge tone={p.action === 'BLOCK' ? 'red' : p.action === 'MASK' ? 'amber' : 'violet'}>{p.action}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{p.description}</p>
                        <div className="mt-2 flex items-center gap-2"><span className="font-mono text-[10px] text-slate-500">{p.id}</span><TagList tags={p.frameworkRef} /></div>
                      </div>
                      <Toggle checked={p.enabled} onChange={() => actions.togglePolicy(p.id)} label={p.name} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  )
}
