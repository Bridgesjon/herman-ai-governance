import { Network, Users, ClipboardCheck, ShieldCheck, Cpu, Activity, ArrowRight, ArrowDown } from 'lucide-react'
import { useStore } from '../lib/store'
import { Card, PageHeader, TagList } from '../components/ui'
import { FRAMEWORKS, type FrameworkKey } from '../lib/frameworks'

const LANES = [
  { icon: Users, title: 'Users & apps', items: ['Employees (SSO)', 'Autonomous agents', 'CI / service accounts', 'SaaS copilots'], href: '#/inventory' },
  { icon: ClipboardCheck, title: 'Intake registry', items: ['AI inventory (system of record)', 'Risk scoring & DPIA', 'Red-team sign-off', 'MCP / scope grants'], href: '#/intake' },
  { icon: ShieldCheck, title: 'AI gateway', items: ['AuthN/Z + least privilege', 'Vault-scoped secrets (TTL)', 'Guardrails: PII, injection, leakage', 'MCP broker + HITL'], href: '#/gateway' },
  { icon: Cpu, title: 'Frontier models & tools', items: ['Anthropic · OpenAI · Google', 'Bedrock · Azure · self-hosted', 'MCP servers (Jira, GitHub, …)', 'RAG / vector stores'], href: '#/gateway' },
  { icon: Activity, title: 'Telemetry & detection', items: ['OpenTelemetry traces', 'Immutable audit log', 'SIEM detections (ATLAS)', 'Shadow AI discovery'], href: '#/observability' },
]

const RESPONSIBILITIES = [
  ['Own AI intake, risk review and approval for tools, agents and plugins', 'Intake & Triage', '#/intake', ['NIST:MAP 4.1', 'ISO:A.5.2']],
  ['Maintain the AI inventory and drive down shadow AI', 'AI Inventory & Shadow AI', '#/inventory', ['NIST:GOVERN 1.6', 'ISO:A.4.2']],
  ['Build and operate the AI gateway with runtime guardrails', 'Gateway & Guardrails', '#/gateway', ['OWASP:LLM01', 'OWASP:LLM02', 'NIST:MEASURE 2.7']],
  ['Govern MCP servers, skills and secrets with least privilege', 'Gateway → MCP check', '#/gateway?preset=tool', ['OWASP:LLM06', 'NIST:GOVERN 6.1', 'ATLAS:AML.T0053']],
  ['Instrument observability, tracing and audit logging', 'Tracing & Audit', '#/observability', ['ISO:A.6.2.8', 'NIST:MEASURE 2.4']],
  ['Engineer detections for AI misuse and run triage', 'Detection & Alerts', '#/detection', ['ATLAS:AML.T0051.001', 'NIST:MANAGE 4.3']],
  ['Partner with red team on adversarial testing before launch', 'Intake → Red Team Check', '#/intake', ['NIST:MEASURE 2.7', 'OWASP:LLM01']],
  ['Build eval frameworks: test sets, accuracy/agreement metrics, LLM-judge calibration', 'Eval Lab', '#/evals', ['NIST:MEASURE 2.5', 'NIST:MEASURE 4.2', 'ISO:A.6.2.4']],
  ['Write labeling guidelines and run vendor labeling with agreement checks', 'Labeling Ops', '#/labeling', ['ISO:A.7.4', 'ISO:A.10.3']],
  ['Define "good enough to launch" and bring a go/no-go recommendation', 'Launch Readiness → Intake eval gate', '#/launch', ['NIST:MANAGE 1.1', 'ISO:A.6.2.5']],
  ['Generate risk from objectives and implementation evidence, quantified in dollars (FAIR)', 'Objectives & Risk', '#/risk', ['NIST:GOVERN 1.4', 'NIST:MAP 4.1', 'ISO:A.5.2']],
  ['Track AI regulation, extract obligations and map them to controls before effective dates', 'Regulatory Intelligence', '#/regintel', ['NIST:GOVERN 1.4', 'ISO:A.2.2', 'SOC2:CC8.1']],
  ['Tier AI vendors, run AI due diligence, monitor vendors and fourth parties continuously', 'Third-Party Risk', '#/vendors', ['SOC2:CC9.2', 'ISO27:A.5.19', 'ISO:A.10.3', 'NIST:GOVERN 6.1']],
  ['Define controls as code, test them continuously and collect hashed evidence (OSCAL export)', 'Compliance as Code', '#/compliance', ['SOC2:CC7.1', 'ISO27:A.8.15', 'NIST:GOVERN 1.4']],
  ['Manage AI infrastructure in Terraform with pre-apply policy checks and drift detection', 'Infrastructure as Code', '#/iac', ['SOC2:CC8.1', 'ISO27:A.8.9']],
  ['Write guardrails as versioned, unit-tested Rego for CI and the AI gateway', 'Policy as Code', '#/pac', ['SOC2:CC8.1', 'ISO27:A.8.32', 'OWASP:LLM01']],
  ['Map controls to NIST AI RMF, ISO/IEC 42001, OWASP LLM, MITRE ATLAS, SOC 2, ISO 27001', 'Command Center + crosswalk below', '#/overview', ['NIST:GOVERN 1.4', 'ISO:A.2.2']],
] as const

export default function Architecture() {
  const { state } = useStore()
  return (
    <>
      <PageHeader icon={<Network className="h-5 w-5" />} title="Reference Architecture"
        subtitle="How requests flow from people and agents through intake and the AI gateway to models and tools — with every hop emitting telemetry into the detection plane." />

      <Card className="mb-6" title="Control plane data flow">
        <div className="flex flex-col lg:flex-row items-stretch gap-2">
          {LANES.map((l, i) => (
            <div key={l.title} className="flex flex-col lg:flex-row items-center gap-2 flex-1">
              <a href={l.href} className={`w-full flex-1 rounded-lg border p-4 hover:border-sky-500/50 transition-colors ${l.title === 'AI gateway' ? 'border-sky-500/40 bg-sky-500/5' : 'border-slate-700 bg-slate-900'}`}>
                <div className="flex items-center gap-2 mb-2"><l.icon className="h-4 w-4 text-sky-400" /><span className="text-sm font-semibold text-slate-100">{l.title}</span></div>
                <ul className="space-y-1">{l.items.map((it) => <li key={it} className="text-xs text-slate-400">• {it}</li>)}</ul>
              </a>
              {i < LANES.length - 1 && <><ArrowRight className="hidden lg:block h-5 w-5 shrink-0 text-slate-600" /><ArrowDown className="lg:hidden h-5 w-5 text-slate-600" /></>}
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-md border border-dashed border-slate-700 px-4 py-2 text-xs text-slate-400 text-center">
          ↺ Feedback loop: detections and shadow-AI findings open intake tickets, quarantine assets, or tighten gateway policy — closing NIST AI RMF <span className="font-mono">MANAGE</span> back into <span className="font-mono">GOVERN</span>.
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card title="Role responsibilities → platform capability" bodyClass="p-0">
          <table className="w-full">
            <thead><tr><th className="th">Responsibility</th><th className="th">Where to see it</th><th className="th">Mapped controls</th></tr></thead>
            <tbody>
              {RESPONSIBILITIES.map(([r, m, href, tags]) => (
                <tr key={r}><td className="td text-slate-300 text-xs">{r}</td><td className="td text-xs"><a className="text-sky-400 hover:underline whitespace-nowrap" href={href}>{m}</a></td><td className="td"><TagList tags={[...tags]} /></td></tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Policy ↔ framework crosswalk" subtitle="Hover any tag for the control text" bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Policy</th>{(Object.keys(FRAMEWORKS) as FrameworkKey[]).map((k) => <th key={k} className="th" style={{ color: FRAMEWORKS[k].hex }}>{FRAMEWORKS[k].short}</th>)}</tr></thead>
              <tbody>
                {state.policies.map((p) => (
                  <tr key={p.id} className={p.enabled ? '' : 'opacity-50'}>
                    <td className="td text-xs"><div className="text-slate-200">{p.name}</div><div className="font-mono text-[10px] text-slate-500">{p.id} · {p.action}{p.enabled ? '' : ' · disabled'}</div></td>
                    {(Object.keys(FRAMEWORKS) as FrameworkKey[]).map((k) => <td key={k} className="td"><TagList tags={p.frameworkRef.filter((t) => t.startsWith(k + ':'))} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-[11px] text-slate-500 border-t border-slate-800">References: NIST AI 100-1 (AI RMF 1.0) subcategories; ISO/IEC 42001:2023 Annex A controls; OWASP Top 10 for LLM Applications 2025; MITRE ATLAS techniques. Mappings are illustrative for this demo.</p>
        </Card>
      </div>
    </>
  )
}
