import type { AiAsset, AssetType, Policy } from './types'
import type { CheckResult } from './grc'

export type Jurisdiction = 'EU' | 'US-Federal' | 'US-CO' | 'US-NY' | 'US-CA' | 'UK' | 'Global'
export type RegType = 'Final rule' | 'Guidance' | 'Proposed rule' | 'Enforcement' | 'Standard'
export type Assessment = 'New' | 'Applicable' | 'Not applicable' | 'Monitor'

export interface Obligation {
  id: string
  citation: string
  text: string
  controls: string[]
  policies: string[]
  objectives: string[]
  suggest?: { control: string; confidence: number; why: string }
}

export interface RegUpdate {
  id: string
  title: string
  regulator: string
  jurisdiction: Jurisdiction
  type: RegType
  publishedDaysAgo: number
  effective: string
  source: string
  summary: string
  whyRelevant: string
  appliesTo: { assetTypes?: AssetType[]; shadow?: boolean; highRisk?: boolean }
  baseRelevance: number
  obligations: Obligation[]
}

const ob = (id: string, citation: string, text: string, controls: string[], policies: string[], objectives: string[], suggest?: Obligation['suggest']): Obligation =>
  ({ id, citation, text, controls, policies, objectives, suggest })

export const REG_UPDATES: RegUpdate[] = [
  {
    id: 'REG-001', title: 'EU AI Act: transparency obligations for AI systems and generated content', regulator: 'European Commission · AI Office', jurisdiction: 'EU', type: 'Final rule',
    publishedDaysAgo: 12, effective: '2026-08-02', source: 'Regulation (EU) 2024/1689, Art. 50',
    summary: 'Deployers must tell people when they are interacting with an AI system, and providers must mark synthetic text, audio and images in a machine-readable way. Logs supporting these disclosures should be retained.',
    whyRelevant: 'You deploy customer- and employee-facing assistants and a marketing copy generator that publishes AI-generated text externally.',
    appliesTo: { assetTypes: ['Agent', 'SaaS Copilot'] }, baseRelevance: 55,
    obligations: [
      ob('OB-001-1', 'Art. 50(1)', 'Inform natural persons that they are interacting with an AI system.', [], [], ['OBJ-03'], { control: 'HC-14', confidence: 0.62, why: 'Launch reviews are where user-facing disclosures are checked before go-live' }),
      ob('OB-001-2', 'Art. 50(2)', 'Mark AI-generated text and media in a machine-readable format.', [], [], ['OBJ-03'], { control: 'HC-14', confidence: 0.58, why: 'Marketing Copy Generator launch bar could require provenance marking' }),
      ob('OB-001-3', 'Art. 12 / 26(6)', 'Keep automatically generated logs for at least six months.', ['HC-06'], [], ['OBJ-05']),
    ],
  },
  {
    id: 'REG-002', title: 'EU AI Act: AI literacy and prohibited practices now enforceable', regulator: 'European Commission · AI Office', jurisdiction: 'EU', type: 'Enforcement',
    publishedDaysAgo: 30, effective: '2025-02-02', source: 'Regulation (EU) 2024/1689, Art. 4 and Art. 5',
    summary: 'Providers and deployers must ensure staff who operate AI systems have sufficient AI literacy. Certain practices (e.g. emotion recognition at work, untargeted facial scraping) are prohibited.',
    whyRelevant: 'Thousands of employees use registered and shadow AI tools; you need evidence of who uses what and that prohibited uses are blocked.',
    appliesTo: { shadow: true, assetTypes: ['SaaS Copilot'] }, baseRelevance: 45,
    obligations: [
      ob('OB-002-1', 'Art. 4', 'Ensure a sufficient level of AI literacy for staff dealing with AI systems.', [], [], ['OBJ-05'], { control: 'HC-12', confidence: 0.41, why: 'Inventory shows who uses which tool; training evidence is still needed' }),
      ob('OB-002-2', 'Art. 5', 'Do not place on the market or use prohibited AI practices.', ['HC-12'], ['POL-010'], ['OBJ-05']),
    ],
  },
  {
    id: 'REG-003', title: 'Colorado AI Act: duties for developers and deployers of high-risk AI', regulator: 'Colorado General Assembly · Attorney General', jurisdiction: 'US-CO', type: 'Final rule',
    publishedDaysAgo: 45, effective: '2026-06-30', source: 'Colorado SB 24-205 (as amended)',
    summary: 'Deployers of high-risk AI systems that make consequential decisions must run a risk management program, complete impact assessments, notify consumers and report algorithmic discrimination to the Attorney General.',
    whyRelevant: 'High- and Critical-tier agents are in your inventory; HR and legal assistants could influence consequential decisions.',
    appliesTo: { highRisk: true }, baseRelevance: 40,
    obligations: [
      ob('OB-003-1', '§6-1-1703(2)', 'Implement a risk management policy and program for high-risk AI systems.', ['HC-15'], [], ['OBJ-02', 'OBJ-04']),
      ob('OB-003-2', '§6-1-1703(3)', 'Complete an impact assessment before deployment and annually.', ['HC-14'], [], ['OBJ-01', 'OBJ-02', 'OBJ-03']),
      ob('OB-003-3', '§6-1-1703(4)', 'Notify consumers when a high-risk AI system makes a consequential decision about them.', [], [], ['OBJ-02'], { control: 'HC-14', confidence: 0.47, why: 'Notification can be a launch criterion for affected features' }),
    ],
  },
  {
    id: 'REG-004', title: 'NYDFS: cybersecurity risks arising from artificial intelligence', regulator: 'NY Department of Financial Services', jurisdiction: 'US-NY', type: 'Guidance',
    publishedDaysAgo: 60, effective: '2024-10-16', source: 'NYDFS industry letter under 23 NYCRR Part 500',
    summary: 'Covered entities should address AI-specific threats (AI-enabled social engineering, theft of non-public information, third-party AI dependencies) through risk assessments, access controls, vendor management and data minimization.',
    whyRelevant: 'Agents hold credentials to MCP tools and you depend on four model providers.',
    appliesTo: { assetTypes: ['Agent', 'MCP Server', 'Model'] }, baseRelevance: 35,
    obligations: [
      ob('OB-004-1', '500.7', 'Limit access privileges of AI systems and the people who use them.', ['HC-04'], ['POL-006', 'POL-008'], ['OBJ-04']),
      ob('OB-004-2', '500.11', 'Manage third-party AI service providers and their access to non-public information.', ['HC-07', 'HC-16'], [], ['OBJ-05', 'OBJ-06']),
      ob('OB-004-3', '500.13', 'Minimize and protect non-public information used by AI.', ['HC-01', 'HC-02'], ['POL-002'], ['OBJ-01', 'OBJ-05']),
    ],
  },
  {
    id: 'REG-005', title: 'SEC: cybersecurity incident disclosure applies to AI incidents', regulator: 'U.S. Securities and Exchange Commission', jurisdiction: 'US-Federal', type: 'Final rule',
    publishedDaysAgo: 8, effective: '2023-12-18', source: 'Form 8-K Item 1.05; Regulation S-K Item 106',
    summary: 'Material cybersecurity incidents, including those involving AI systems, must be disclosed within four business days of a materiality determination; processes for assessing and managing cyber risk must be described annually.',
    whyRelevant: 'Critical AI misuse alerts need a documented escalation path to the disclosure committee.',
    appliesTo: { assetTypes: ['Agent', 'Model'] }, baseRelevance: 30,
    obligations: [
      ob('OB-005-1', 'Item 1.05', 'Escalate potentially material AI incidents for a materiality decision without unreasonable delay.', ['HC-13'], [], ['OBJ-02', 'OBJ-04']),
      ob('OB-005-2', 'S-K Item 106', 'Describe processes for assessing and managing material cybersecurity risk.', ['HC-15'], [], []),
    ],
  },
  {
    id: 'REG-006', title: 'NIST AI 600-1: Generative AI Profile', regulator: 'NIST', jurisdiction: 'US-Federal', type: 'Guidance',
    publishedDaysAgo: 90, effective: '2024-07-26', source: 'NIST AI 600-1',
    summary: 'Cross-sector profile of the AI RMF for generative AI, covering risks like confabulation, information security, data privacy and harmful content, with suggested pre-deployment testing, provenance and monitoring actions.',
    whyRelevant: 'Herman already maps to the AI RMF; this profile adds GenAI-specific actions for your eval and gateway programs.',
    appliesTo: { assetTypes: ['Agent', 'Model', 'SaaS Copilot'] }, baseRelevance: 30,
    obligations: [
      ob('OB-006-1', 'MS-2.3', 'Test GenAI systems pre-deployment against defined quality and safety criteria.', ['HC-14'], [], ['OBJ-02', 'OBJ-03']),
      ob('OB-006-2', 'MS-2.7', 'Evaluate and monitor GenAI systems for prompt injection and data leakage.', ['HC-11', 'HC-08'], ['POL-004'], ['OBJ-04', 'OBJ-05']),
      ob('OB-006-3', 'GV-1.6', 'Maintain an inventory of GenAI systems, including third-party ones.', ['HC-12'], [], ['OBJ-05']),
    ],
  },
  {
    id: 'REG-007', title: 'ISO/IEC 42001 surveillance audit scheduled', regulator: 'Certification body', jurisdiction: 'Global', type: 'Standard',
    publishedDaysAgo: 20, effective: '2027-03-15', source: 'ISO/IEC 42001:2023 certification cycle',
    summary: 'The annual surveillance audit will sample AI policy, impact assessment, data quality and monitoring controls.',
    whyRelevant: 'Herman evidence (OSCAL export, control history) is the audit package.',
    appliesTo: { assetTypes: ['Agent', 'Model', 'SaaS Copilot', 'MCP Server', 'Plugin'] }, baseRelevance: 50,
    obligations: [
      ob('OB-007-1', 'A.2.2', 'AI policy is documented, approved and versioned.', ['HC-15'], [], []),
      ob('OB-007-2', 'A.6.2.6', 'AI systems are monitored in operation.', ['HC-11', 'HC-10'], [], ['OBJ-06']),
      ob('OB-007-3', 'A.7.4', 'Data used by AI systems meets quality and protection requirements.', ['HC-01', 'HC-03'], [], ['OBJ-01']),
    ],
  },
  {
    id: 'REG-008', title: 'California CPPA: automated decision-making technology regulations', regulator: 'California Privacy Protection Agency', jurisdiction: 'US-CA', type: 'Final rule',
    publishedDaysAgo: 15, effective: '2027-01-01', source: 'CCPA regulations on ADMT, risk assessments and cybersecurity audits',
    summary: 'Businesses using ADMT for significant decisions must give pre-use notices, offer opt-out and access rights, and complete risk assessments for certain processing.',
    whyRelevant: 'HR and sales agents process personal information of California residents.',
    appliesTo: { assetTypes: ['Agent'] }, baseRelevance: 30,
    obligations: [
      ob('OB-008-1', '§7220', 'Provide a pre-use notice before using ADMT for a significant decision.', [], [], ['OBJ-02'], { control: 'HC-14', confidence: 0.44, why: 'Add pre-use notice to the launch bar for affected features' }),
      ob('OB-008-2', '§7150', 'Conduct and document a risk assessment for covered processing.', ['HC-14'], [], ['OBJ-01']),
    ],
  },
  {
    id: 'REG-009', title: 'UK AI Cyber Security Code of Practice', regulator: 'UK DSIT', jurisdiction: 'UK', type: 'Guidance',
    publishedDaysAgo: 120, effective: '2025-01-31', source: 'DSIT voluntary code of practice',
    summary: 'Voluntary baseline security principles across the AI lifecycle: secure design, threat modelling, supply chain security, secure deployment and monitoring.',
    whyRelevant: 'Useful benchmark for your UK subsidiary; maps closely to existing infrastructure controls.',
    appliesTo: { assetTypes: ['Model', 'Agent'] }, baseRelevance: 15,
    obligations: [
      ob('OB-009-1', 'Principle 6', 'Secure the AI infrastructure, including network segregation of models.', ['HC-05', 'HC-04'], [], ['OBJ-04']),
      ob('OB-009-2', 'Principle 7', 'Secure the software and model supply chain.', ['HC-12'], [], ['OBJ-05']),
    ],
  },
]

export const PENDING_UPDATES: RegUpdate[] = [
  {
    id: 'REG-010', title: 'EU AI Office: draft guidance on serious incident reporting for AI', regulator: 'European Commission · AI Office', jurisdiction: 'EU', type: 'Proposed rule',
    publishedDaysAgo: 0, effective: '2027-08-02', source: 'Draft guidance and template under Art. 73',
    summary: 'Draft template and guidance for reporting serious incidents involving AI systems to market surveillance authorities, including timelines and required information.',
    whyRelevant: 'Your detection pipeline already classifies AI misuse; serious incidents would need regulator-ready reports.',
    appliesTo: { assetTypes: ['Agent', 'Model'] }, baseRelevance: 35,
    obligations: [
      ob('OB-010-1', 'Art. 73', 'Report serious AI incidents to the authority within set deadlines.', ['HC-13'], [], ['OBJ-02', 'OBJ-04']),
      ob('OB-010-2', 'Art. 73(6)', 'Investigate the incident and keep the evidence.', [], [], ['OBJ-04'], { control: 'HC-06', confidence: 0.71, why: 'Retained gateway audit logs are the primary investigation evidence' }),
    ],
  },
  {
    id: 'REG-011', title: 'NYDFS: amended guidance on third-party AI model providers', regulator: 'NY Department of Financial Services', jurisdiction: 'US-NY', type: 'Guidance',
    publishedDaysAgo: 0, effective: '2027-04-01', source: 'Industry letter (illustrative)',
    summary: 'Covered entities should inventory third-party AI models, assess provider security, and require credential rotation for API keys used to call them.',
    whyRelevant: 'You call four external model providers through the gateway.',
    appliesTo: { assetTypes: ['Model', 'SaaS Copilot'], shadow: true }, baseRelevance: 30,
    obligations: [
      ob('OB-011-1', '500.11', 'Maintain an inventory of third-party AI models and providers.', ['HC-12', 'HC-16'], [], ['OBJ-05']),
      ob('OB-011-2', '500.11(b)', 'Rotate credentials used to access third-party AI services.', ['HC-07'], ['POL-001'], ['OBJ-06']),
    ],
  },
]

export interface RegState { assessment: Assessment; owner: string; due: string; note: string }

export function relevance(u: RegUpdate, assets: AiAsset[]) {
  const matched = assets.filter((a) => {
    const registered = !(a.isShadow && a.status === 'Unregistered')
    if (u.appliesTo.shadow && !registered) return true
    if (!registered) return false
    if (u.appliesTo.highRisk) return a.riskTier === 'High' || a.riskTier === 'Critical'
    return !!u.appliesTo.assetTypes?.includes(a.type)
  })
  return { matched, score: Math.min(100, u.baseRelevance + matched.length * 5) }
}

export type ObStatus = 'Covered' | 'Failing' | 'Gap' | 'N/A'
export function obligationStatus(o: Obligation, extra: string[], controls: Record<string, CheckResult>, gw: Policy[], applicable: boolean) {
  const mapped = Array.from(new Set([...o.controls, ...extra]))
  const failingControls = mapped.filter((c) => controls[c]?.status === 'fail')
  const disabled = o.policies.filter((p) => !gw.find((g) => g.id === p)?.enabled)
  const status: ObStatus = !applicable ? 'N/A' : !mapped.length && !o.policies.length ? 'Gap' : failingControls.length || disabled.length ? 'Failing' : 'Covered'
  return { mapped, failingControls, disabled, status }
}

export const daysUntil = (iso: string) => Math.round((new Date(iso + 'T00:00:00Z').getTime() - Date.now()) / 86400_000)
