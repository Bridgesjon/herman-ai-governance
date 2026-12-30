import { useState } from 'react'
import { Tags, Save, Send, ArrowUpRight, Check, X, ArrowRight } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Card, PageHeader, TagList, cx, type Tone } from '../components/ui'
import { FeatureTabs, Metric } from '../components/quality'
import { useQuality } from '../lib/qualityStore'
import { BASE_GOLDEN, VENDORS, batchStats, feature, isSplit, majority, makeItem, pct, spotSample, vendor, type Batch, type Criterion, type FeatureId } from '../lib/quality'
import { timeAgo } from '../lib/util'

const TT = { background: '#0f172a', border: '1px solid #334155', borderRadius: 6, fontSize: 12 }
const STATUS_TONE: Record<Batch['status'], Tone> = { 'In QA': 'amber', Accepted: 'green', Returned: 'red' }

export default function Labeling({ params }: { params: URLSearchParams }) {
  const fid = (params.get('f') as FeatureId) || 'triage'
  const f = feature(fid) ?? feature('triage')
  const { state, actions, goldenN } = useQuality()
  const bar = state.bars[f.id]
  const g = state.guidelines[f.id]
  const batches = state.batches.filter((b) => b.featureId === f.id)
  const [selId, setSelId] = useState<string | null>(batches.find((b) => b.status === 'In QA')?.id ?? batches[batches.length - 1]?.id ?? null)
  const sel = batches.find((b) => b.id === selId) ?? null
  const [draft, setDraft] = useState<Criterion[]>(g.criteria)
  const [note, setNote] = useState('')
  const [newVendor, setNewVendor] = useState('northwind')
  const [newSize, setNewSize] = useState(40)
  const dirty = JSON.stringify(draft) !== JSON.stringify(g.criteria)

  const accepted = batches.filter((b) => b.status === 'Accepted')
  const lastAccepted = accepted[accepted.length - 1]
  const lastStats = lastAccepted ? batchStats(lastAccepted) : null
  const available = state.verified[f.id] - state.promoted[f.id] - BASE_GOLDEN
  const openQa = batches.filter((b) => b.status === 'In QA').reduce((s, b) => { const st = batchStats(b); return s + st.pendingAdj + (spotSample(b).length - st.spotDone) }, 0)
  const chart = batches.map((b) => ({ name: `${b.id} · v${b.guidelineVersion}`, kappa: +batchStats(b).kappa.toFixed(3), vendor: vendor(b.vendorId).name }))

  const createBatch = () => setSelId(actions.createBatch(f.id, newVendor, newSize))

  return (
    <>
      <PageHeader icon={<Tags className="h-5 w-5" />} title="Labeling Ops"
        subtitle="Turn fuzzy policy into reviewer criteria, run vendor labeling at scale, check it with agreement metrics and your own spot checks, and promote verified labels into golden test sets."
        actions={<a href={`#/evals?f=${f.id}`} className="btn-secondary btn-xs">Eval Lab <ArrowRight className="h-3.5 w-3.5" /></a>} />
      <FeatureTabs page="labeling" active={f.id} />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <Metric label="Human-verified labels" value={state.verified[f.id]} sub="SME + accepted vendor batches" />
        <Metric label="Golden set size" value={goldenN(f.id)} sub={`launch bar ≥ ${bar.goldenN}`} pass={goldenN(f.id) >= bar.goldenN} />
        <Metric label="Labeler κ (last accepted)" value={lastStats ? lastStats.kappa.toFixed(3) : '—'} sub={`Fleiss κ · bar ≥ ${bar.labelKappa.toFixed(2)}`} pass={lastStats ? lastStats.kappa >= bar.labelKappa : null} />
        <Metric label="Spot-check accuracy" value={lastStats?.spotAcc != null ? pct(lastStats.spotAcc) : '—'} sub={`bar ≥ ${pct(bar.spotAcc)}`} pass={lastStats?.spotAcc != null ? lastStats.spotAcc >= bar.spotAcc : null} />
        <Metric label="Open QA tasks" value={openQa} sub="adjudications + spot checks" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 mb-6">
        <Card className="xl:col-span-3" title={<span>Reviewer guideline <Badge tone="sky" className="ml-1">v{g.version}</Badge></span>}
          subtitle={`Written with ${f.owner.split(' · ')[0]}, Legal and Policy · updated ${timeAgo(g.updatedAt)}`}
          actions={<TagList tags={['ISO:A.7.4', 'NIST:MEASURE 4.2']} />}>
          <div className="space-y-3">
            {draft.map((c, i) => (
              <div key={c.label} className="rounded-md border border-slate-800 bg-slate-950 p-3">
                <div className="text-sm font-semibold text-slate-100 mb-2">{c.label}</div>
                <label className="label">Definition</label>
                <textarea className="input text-xs" rows={2} value={c.definition} onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, definition: e.target.value } : x)))} />
                <label className="label mt-2">Edge-case rule</label>
                <textarea className="input text-xs" rows={2} value={c.edgeCases} onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, edgeCases: e.target.value } : x)))} />
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[200px]">
                <label className="label">Change note</label>
                <input className="input" placeholder="e.g. clarified scanner traffic edge case" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <button className="btn-primary" disabled={!dirty} onClick={() => { actions.saveGuideline(f.id, draft, note); setNote('') }}><Save className="h-4 w-4" /> Publish v{g.version + 1}</button>
            </div>
            <p className="text-[11px] text-slate-500">Clearer edge-case rules raise inter-labeler agreement on the next batches.</p>
            <ul className="text-[11px] text-slate-500 space-y-0.5">{g.changelog.slice(0, 4).map((c) => <li key={c}>• {c}</li>)}</ul>
          </div>
        </Card>

        <div className="xl:col-span-2 space-y-6">
          <Card title="Send a batch to a labeling team">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="label">Team</label>
                <select className="input" value={newVendor} onChange={(e) => setNewVendor(e.target.value)}>
                  {VENDORS.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.annotators.length} labelers)</option>)}
                </select>
              </div>
              <div>
                <label className="label">Items</label>
                <select className="input" value={newSize} onChange={(e) => setNewSize(+e.target.value)}>{[20, 40, 60].map((n) => <option key={n}>{n}</option>)}</select>
              </div>
              <div className="flex items-end"><button className="btn-primary w-full justify-center" onClick={createBatch}><Send className="h-4 w-4" /> Send (guideline v{g.version})</button></div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Every item is triple-labeled; 1 in 5 is a hidden SME gold item for vendor accuracy.</p>
          </Card>
          <Card title="Promote to golden test set" subtitle={`${f.testSet} · ${goldenN(f.id)} items`}>
            <p className="text-xs text-slate-400 mb-3">{Math.max(0, available)} verified labels are not yet in the golden set.</p>
            <button className="btn-secondary w-full justify-center" disabled={available < 20} onClick={() => actions.promote(f.id, 40)}><ArrowUpRight className="h-4 w-4" /> Promote 40 labels</button>
          </Card>
          <Card title="Agreement by batch" subtitle="Fleiss κ; dashed line = launch bar">
            <div className="h-40">
              <ResponsiveContainer>
                <BarChart data={chart} margin={{ left: -20, right: 8, top: 5 }}>
                  <CartesianGrid stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                  <YAxis stroke="#64748b" fontSize={10} domain={[0, 1]} />
                  <Tooltip contentStyle={TT} />
                  <ReferenceLine y={bar.labelKappa} stroke="#f59e0b" strokeDasharray="4 4" />
                  <Bar dataKey="kappa" fill="#38bdf8" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>

      <Card title="Vendor batches" className="mb-6" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Batch</th><th className="th">Team</th><th className="th">Guideline</th><th className="th text-right">Items</th><th className="th text-right">Fleiss κ</th><th className="th text-right">Unanimous</th><th className="th text-right">Gold-item acc</th><th className="th text-right">Spot checks</th><th className="th">Status</th></tr></thead>
            <tbody>
              {[...batches].reverse().map((b) => {
                const s = batchStats(b)
                return (
                  <tr key={b.id} className={cx('cursor-pointer hover:bg-slate-800/40', b.id === selId && 'bg-sky-500/5')} onClick={() => setSelId(b.id)}>
                    <td className="td font-mono text-xs text-sky-300">{b.id}</td>
                    <td className="td text-sm">{vendor(b.vendorId).name}</td>
                    <td className="td text-xs">v{b.guidelineVersion}</td>
                    <td className="td text-right tabular-nums">{b.items.length}</td>
                    <td className={cx('td text-right tabular-nums', s.kappa >= bar.labelKappa ? 'text-emerald-300' : 'text-rose-300')}>{s.kappa.toFixed(3)}</td>
                    <td className="td text-right tabular-nums">{pct(s.unanimity)}</td>
                    <td className="td text-right tabular-nums">{pct(s.goldAcc)}</td>
                    <td className="td text-right tabular-nums">{s.spotAcc != null ? `${pct(s.spotAcc)} (${s.spotDone})` : '—'}</td>
                    <td className="td"><Badge tone={STATUS_TONE[b.status]}>{b.status}</Badge></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {sel && <BatchQA key={sel.id} batch={sel} />}
    </>
  )
}

function BatchQA({ batch }: { batch: Batch }) {
  const { state, actions } = useQuality()
  const f = feature(batch.featureId)
  const bar = state.bars[f.id]
  const s = batchStats(batch)
  const split = batch.items.filter(isSplit)
  const spots = spotSample(batch)
  const v = vendor(batch.vendorId)
  const locked = batch.status !== 'In QA'
  const belowBar = s.kappa < bar.labelKappa || (s.spotAcc != null && s.spotAcc < bar.spotAcc)

  return (
    <Card title={`${batch.id} QA · ${v.name}`} subtitle={`Guideline v${batch.guidelineVersion} · ${batch.items.length} items · labelers ${v.annotators.join(', ')}`}
      actions={!locked && (
        <div className="flex gap-2">
          <button className="btn-ghost btn-xs hover:!text-rose-300" onClick={() => actions.returnBatch(batch.id)}><X className="h-3.5 w-3.5" /> Return to vendor</button>
          <button className="btn btn-xs bg-emerald-600 hover:bg-emerald-500 text-white" disabled={!s.ready} title={s.ready ? '' : 'Finish adjudication and spot checks first'} onClick={() => actions.acceptBatch(batch.id)}><Check className="h-3.5 w-3.5" /> Accept batch</button>
        </div>
      )}>
      {!locked && belowBar && s.spotDone > 0 && (
        <div className="mb-3 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">Below the launch bar (κ ≥ {bar.labelKappa}, spot checks ≥ {pct(bar.spotAcc)}). Consider returning it and tightening the guideline.</div>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div>
          <div className="mb-2 text-xs font-semibold text-slate-300">Adjudicate disagreements <span className="text-slate-500 font-normal">({split.length - s.pendingAdj}/{split.length} resolved)</span></div>
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {split.map((it) => {
              const item = makeItem(f, it.idx)
              return (
                <div key={it.idx} className="rounded-md border border-slate-800 bg-slate-950 p-2 text-xs">
                  <div className="text-slate-200">{item.text}</div>
                  <div className="mt-1 flex flex-wrap gap-1">{it.labels.map((l, i) => <Badge key={i}>{v.annotators[i]}: {l}</Badge>)}</div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {f.labels.map((l) => (
                      <button key={l} disabled={locked} onClick={() => actions.adjudicate(batch.id, it.idx, l)}
                        className={cx('rounded px-2 py-0.5 ring-1 ring-inset', it.adjudicated === l ? 'bg-sky-500/20 text-sky-200 ring-sky-500/40' : 'text-slate-400 ring-slate-700 hover:text-slate-200')}>{l}</button>
                    ))}
                  </div>
                </div>
              )
            })}
            {!split.length && <div className="text-xs text-slate-500">All items unanimous.</div>}
          </div>
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold text-slate-300">Your spot checks on unanimous items <span className="text-slate-500 font-normal">({s.spotDone}/{spots.length})</span></div>
          <div className="space-y-2">
            {spots.map((it) => {
              const item = makeItem(f, it.idx)
              return (
                <div key={it.idx} className="rounded-md border border-slate-800 bg-slate-950 p-2 text-xs flex items-center gap-2">
                  <div className="flex-1"><div className="text-slate-200">{item.text}</div><div className="text-slate-500">Vendor label: <span className="text-slate-300">{majority(it.labels)}</span></div></div>
                  <button disabled={locked} onClick={() => actions.spotCheck(batch.id, it.idx, 'agree')} className={cx('rounded p-1 ring-1 ring-inset', it.spot === 'agree' ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/40' : 'text-slate-500 ring-slate-700 hover:text-emerald-300')} title="Correct"><Check className="h-3.5 w-3.5" /></button>
                  <button disabled={locked} onClick={() => actions.spotCheck(batch.id, it.idx, 'disagree')} className={cx('rounded p-1 ring-1 ring-inset', it.spot === 'disagree' ? 'bg-rose-500/20 text-rose-300 ring-rose-500/40' : 'text-slate-500 ring-slate-700 hover:text-rose-300')} title="Wrong"><X className="h-3.5 w-3.5" /></button>
                </div>
              )
            })}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded bg-slate-950 p-2"><div className="text-slate-500">Fleiss κ</div><div className={cx('font-semibold', s.kappa >= bar.labelKappa ? 'text-emerald-300' : 'text-rose-300')}>{s.kappa.toFixed(3)}</div></div>
            <div className="rounded bg-slate-950 p-2"><div className="text-slate-500">Gold-item acc</div><div className="font-semibold text-slate-200">{pct(s.goldAcc)}</div></div>
            <div className="rounded bg-slate-950 p-2"><div className="text-slate-500">Spot-check acc</div><div className="font-semibold text-slate-200">{s.spotAcc != null ? pct(s.spotAcc) : '—'}</div></div>
          </div>
          <div className="mt-2"><TagList tags={['ISO:A.10.3', 'ISO:A.7.4']} /></div>
        </div>
      </div>
    </Card>
  )
}
