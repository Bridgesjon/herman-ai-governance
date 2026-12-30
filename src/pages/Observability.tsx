import { useMemo, useState } from 'react'
import { Activity, Download, FileJson, FileSpreadsheet, Search } from 'lucide-react'
import { useStore } from '../lib/store'
import type { GatewayLog, SpanName } from '../lib/types'
import { Card, DecisionBadge, Empty, PageHeader, TagList, cx } from '../components/ui'
import { download, fmtNum, fmtTime, toCsv } from '../lib/util'
import { POLICY_VERSION } from '../lib/seed'

const SPAN_COLOR: Record<SpanName, string> = { User: 'bg-slate-400', Gateway: 'bg-sky-400', Guardrail: 'bg-violet-400', Model: 'bg-emerald-400', 'MCP Tool': 'bg-amber-400', Response: 'bg-slate-300' }

export default function Observability({ params }: { params: URLSearchParams }) {
  const { state } = useStore()
  const [decision, setDecision] = useState(params.get('decision') ?? 'All')
  const [source, setSource] = useState('All')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string | null>(params.get('trace'))
  const assetName = (id: string) => state.assets.find((a) => a.id === id)?.name ?? id

  const rows = useMemo(() => state.logs.filter((l) =>
    (decision === 'All' || l.decision === decision || (decision === 'FLAGGED' && l.flagged)) && (source === 'All' || l.source === source) &&
    (!q || `${l.traceId} ${l.userId} ${assetName(l.assetId)} ${l.promptSnippet} ${l.triggeredPolicy ?? ''}`.toLowerCase().includes(q.toLowerCase()))),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [state.logs, decision, source, q])
  const log = state.logs.find((l) => l.traceId === selected) ?? rows[0]

  const stats = useMemo(() => {
    const lat = [...rows.map((r) => r.latencyMs)].sort((a, b) => a - b)
    return {
      total: rows.length,
      blockRate: rows.length ? rows.filter((r) => r.decision === 'BLOCK').length / rows.length : 0,
      p95: lat.length ? lat[Math.floor(lat.length * 0.95) - (lat.length > 1 ? 1 : 0)] ?? lat[lat.length - 1] : 0,
      tokens: rows.reduce((a, r) => a + r.tokens.input + r.tokens.output, 0),
    }
  }, [rows])

  const flat = (l: GatewayLog) => ({
    traceId: l.traceId, timestamp: l.timestamp, asset: assetName(l.assetId), assetId: l.assetId, userId: l.userId, role: l.role, decision: l.decision, flagged: l.flagged,
    triggeredPolicy: l.triggeredPolicy ?? '', reason: l.reason, toolCall: l.toolCall ?? '', modelVersion: l.modelVersion, latencyMs: l.latencyMs,
    tokensIn: l.tokens.input, tokensOut: l.tokens.output, secretsScoped: l.secretsScoped, policyVersion: l.policyVersion, frameworkTags: l.frameworkTags, promptRedacted: l.promptSnippet,
  })
  const exportJson = () => {
    const evidence = {
      report: 'AI Gateway Audit Evidence', generatedAt: new Date().toISOString(), policyVersion: POLICY_VERSION,
      filters: { decision, source, search: q },
      summary: {
        traces: rows.length,
        decisions: { ALLOW: rows.filter((r) => r.decision === 'ALLOW').length, MASK: rows.filter((r) => r.decision === 'MASK').length, BLOCK: rows.filter((r) => r.decision === 'BLOCK').length, FLAGGED: rows.filter((r) => r.flagged).length },
        policiesEnabled: state.policies.filter((p) => p.enabled).map((p) => p.id),
        policiesDisabled: state.policies.filter((p) => !p.enabled).map((p) => p.id),
        frameworkCoverage: [...new Set(rows.flatMap((r) => r.frameworkTags))].sort(),
      },
      traces: rows,
    }
    download(`ai-audit-evidence-${Date.now()}.json`, JSON.stringify(evidence, null, 2), 'application/json')
  }

  return (
    <>
      <PageHeader icon={<Activity className="h-5 w-5" />} title="Observability, Tracing & Audit Logs"
        subtitle="Every AI interaction is traced end-to-end with the identity, model version, scoped secrets and policy version in force — exportable as audit evidence."
        actions={<>
          <button className="btn-secondary btn-xs" onClick={() => download(`ai-gateway-logs-${Date.now()}.csv`, toCsv(rows.map(flat)), 'text/csv')}><FileSpreadsheet className="h-3.5 w-3.5" /> Export CSV</button>
          <button className="btn-primary btn-xs" onClick={exportJson}><FileJson className="h-3.5 w-3.5" /> Export evidence (JSON)</button>
        </>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {[['Traces (filtered)', fmtNum(stats.total)], ['Block rate', `${(stats.blockRate * 100).toFixed(1)}%`], ['p95 latency', `${stats.p95} ms`], ['Tokens', fmtNum(stats.tokens)]].map(([k, v]) => (
          <div key={k} className="card px-4 py-3"><div className="text-xs text-slate-500">{k}</div><div className="text-lg font-semibold text-white tabular-nums">{v}</div></div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Card className="xl:col-span-2" bodyClass="p-0">
          <div className="flex flex-wrap gap-2 p-3 border-b border-slate-800">
            <div className="relative flex-1 min-w-[160px]"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-8" placeholder="Trace, user, asset, policy…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="input w-auto" value={decision} onChange={(e) => setDecision(e.target.value)} aria-label="Decision">{['All', 'ALLOW', 'MASK', 'BLOCK', 'FLAGGED'].map((o) => <option key={o}>{o}</option>)}</select>
            <select className="input w-auto" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source">{['All', 'live', 'simulator', 'seed'].map((o) => <option key={o}>{o}</option>)}</select>
          </div>
          <ul className="divide-y divide-slate-800/80 max-h-[640px] overflow-y-auto">
            {rows.map((l) => (
              <li key={l.traceId}>
                <button onClick={() => setSelected(l.traceId)} className={cx('w-full text-left px-3 py-2.5 hover:bg-slate-800/40', log?.traceId === l.traceId && 'bg-sky-500/5 border-l-2 border-sky-400')}>
                  <div className="flex items-center gap-2">
                    <DecisionBadge decision={l.decision} flagged={l.flagged} />
                    <span className="truncate text-sm text-slate-200">{assetName(l.assetId)}</span>
                    <span className="ml-auto font-mono text-[11px] text-slate-500">{fmtTime(l.timestamp)}</span>
                  </div>
                  <div className="mt-1 flex gap-2 text-[11px] text-slate-500"><span className="font-mono">{l.traceId}</span><span>· {l.userId}</span><span>· {l.latencyMs}ms</span>{l.source === 'simulator' && <span className="text-sky-400">· simulator</span>}</div>
                </button>
              </li>
            ))}
            {rows.length === 0 && <li className="p-6"><Empty>No traces match.</Empty></li>}
          </ul>
        </Card>

        <div className="xl:col-span-3 space-y-6">
          {log ? (
            <>
              <Card title={<span className="font-mono">{log.traceId}</span>} subtitle={`${assetName(log.assetId)} · ${new Date(log.timestamp).toLocaleString()}`}
                actions={<div className="flex items-center gap-2"><DecisionBadge decision={log.decision} flagged={log.flagged} size="lg" /><button className="btn-ghost btn-xs" title="Download trace" onClick={() => download(`${log.traceId}.json`, JSON.stringify(log, null, 2), 'application/json')}><Download className="h-3.5 w-3.5" /></button></div>}>
                <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-2">Waterfall · {log.latencyMs} ms total</div>
                <div className="space-y-1.5 mb-5">
                  {log.spans.map((s, i) => (
                    <div key={i} className="grid grid-cols-[110px_1fr_70px] items-center gap-2 text-xs" title={s.detail}>
                      <span className="text-slate-300 truncate">{s.name} <span className="text-slate-500">· {s.label}</span></span>
                      <div className="relative h-5 rounded bg-slate-950">
                        <div className={cx('absolute top-0 h-5 rounded', s.status === 'skipped' ? 'bg-slate-700/50' : s.status === 'error' ? 'bg-rose-500' : s.status === 'warn' ? 'bg-amber-400' : SPAN_COLOR[s.name])}
                          style={{ left: `${(s.startMs / log.latencyMs) * 100}%`, width: `max(${(s.durationMs / log.latencyMs) * 100}%, 3px)` }} />
                      </div>
                      <span className={cx('text-right font-mono', s.status === 'skipped' ? 'text-slate-600' : s.status === 'error' ? 'text-rose-300' : 'text-slate-400')}>{s.status === 'skipped' ? 'skipped' : `${s.durationMs}ms`}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-slate-500 mb-5 flex-wrap">
                  {log.spans.map((s, i) => <span key={i} className="flex items-center gap-1"><span className={cx(s.status === 'skipped' ? 'line-through text-slate-600' : s.status === 'error' ? 'text-rose-300' : 'text-slate-300')}>{s.name}</span>{i < log.spans.length - 1 && <span>→</span>}</span>)}
                </div>
                <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                  {[
                    ['Timestamp', new Date(log.timestamp).toISOString()], ['Trace ID', log.traceId], ['User / agent ID', `${log.userId} (${log.role})`],
                    ['AI asset', `${assetName(log.assetId)} [${log.assetId}]`], ['Model version', log.modelVersion], ['Token usage', `${fmtNum(log.tokens.input)} in / ${fmtNum(log.tokens.output)} out`],
                    ['Latency', `${log.latencyMs} ms`], ['Policy version', log.policyVersion], ['Triggered policy', log.triggeredPolicy ?? '—'],
                    ['MCP tool call', log.toolCall ?? '—'], ['Source', log.source], ['Decision reason', log.reason],
                  ].map(([k, v]) => (<div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-200 break-all">{v}</dd></div>))}
                  <div className="col-span-2 md:col-span-3"><dt className="text-slate-500">Secrets scoped</dt><dd className="font-mono text-slate-200">{log.secretsScoped.map((s) => <div key={s}>{s}</div>)}</dd></div>
                  <div className="col-span-2 md:col-span-3"><dt className="text-slate-500">Prompt (stored redacted)</dt><dd className="font-mono text-slate-300 rounded bg-slate-950 border border-slate-800 p-2 mt-1">{log.promptSnippet}</dd></div>
                  <div className="col-span-2 md:col-span-3"><dt className="text-slate-500 mb-1">Framework evidence tags</dt><dd><TagList tags={log.frameworkTags} /></dd></div>
                </dl>
              </Card>
            </>
          ) : <Empty>Select a trace.</Empty>}
        </div>
      </div>
    </>
  )
}
