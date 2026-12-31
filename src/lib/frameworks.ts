export type FrameworkKey = 'NIST' | 'ISO' | 'OWASP' | 'ATLAS'

export const FRAMEWORKS: Record<FrameworkKey, { name: string; short: string; color: string; ring: string; hex: string }> = {
  NIST: { name: 'NIST AI RMF 1.0', short: 'NIST AI RMF', color: 'text-sky-300 bg-sky-500/10', ring: 'ring-sky-500/30', hex: '#38bdf8' },
  ISO: { name: 'ISO/IEC 42001:2023', short: 'ISO/IEC 42001', color: 'text-violet-300 bg-violet-500/10', ring: 'ring-violet-500/30', hex: '#a78bfa' },
  OWASP: { name: 'OWASP Top 10 for LLM Applications (2025)', short: 'OWASP LLM Top 10', color: 'text-amber-300 bg-amber-500/10', ring: 'ring-amber-500/30', hex: '#fbbf24' },
  ATLAS: { name: 'MITRE ATLAS', short: 'MITRE ATLAS', color: 'text-rose-300 bg-rose-500/10', ring: 'ring-rose-500/30', hex: '#fb7185' },
}

export type TagKey = FrameworkKey | 'SOC2' | 'ISO27'

export const TAG_STYLES: Record<TagKey, { name: string; color: string; ring: string }> = {
  ...FRAMEWORKS,
  SOC2: { name: 'AICPA SOC 2 Trust Services Criteria (2017)', color: 'text-emerald-300 bg-emerald-500/10', ring: 'ring-emerald-500/30' },
  ISO27: { name: 'ISO/IEC 27001:2022', color: 'text-teal-300 bg-teal-500/10', ring: 'ring-teal-500/30' },
}

export const CONTROL_TEXT: Record<string, string> = {
  'NIST:GOVERN 1.4': 'The risk management process and its outcomes are established through transparent policies, procedures, and other controls based on organizational risk priorities.',
  'NIST:GOVERN 1.6': 'Mechanisms are in place to inventory AI systems and are resourced according to organizational risk priorities.',
  'NIST:GOVERN 6.1': 'Policies and procedures are in place that address AI risks associated with third-party entities, including risks of infringement of a third party’s intellectual property or other rights.',
  'NIST:MAP 3.5': 'Processes for human oversight are defined, assessed, and documented in accordance with organizational policies.',
  'NIST:MAP 4.1': 'Approaches for mapping AI technology and legal risks of its components – including the use of third-party data or software – are in place, followed, and documented.',
  'NIST:MEASURE 1.1': 'Approaches and metrics for measurement of AI risks are selected for implementation starting with the most significant risks.',
  'NIST:MEASURE 2.3': 'AI system performance or assurance criteria are measured qualitatively or quantitatively and demonstrated for conditions similar to deployment.',
  'NIST:MEASURE 2.5': 'The AI system to be deployed is demonstrated to be valid and reliable; limitations of generalizability are documented.',
  'NIST:MEASURE 4.2': 'Measurement results regarding AI system trustworthiness in deployment context are informed by input from domain experts and relevant AI actors.',
  'NIST:MANAGE 1.1': 'A determination is made as to whether the AI system achieves its intended purposes and whether its development or deployment should proceed.',
  'NIST:MEASURE 2.4': 'The functionality and behavior of the AI system and its components are monitored when in production.',
  'NIST:MEASURE 2.7': 'AI system security and resilience are evaluated and documented.',
  'NIST:MEASURE 2.10': 'Privacy risk of the AI system is examined and documented.',
  'NIST:MANAGE 2.4': 'Mechanisms are in place and applied to supersede, disengage, or deactivate AI systems that demonstrate performance or outcomes inconsistent with intended use.',
  'NIST:MANAGE 4.1': 'Post-deployment AI system monitoring plans are implemented, including mechanisms for capturing and evaluating input from users and other relevant AI actors.',
  'NIST:MANAGE 4.3': 'Incidents and errors are communicated to relevant AI actors; processes for tracking, responding to, and recovering from incidents and errors are followed and documented.',
  'ISO:A.2.2': 'AI policy',
  'ISO:A.3.2': 'AI roles and responsibilities',
  'ISO:A.4.2': 'Resource documentation',
  'ISO:A.5.2': 'AI system impact assessment process',
  'ISO:A.6.2.4': 'AI system verification and validation',
  'ISO:A.6.2.5': 'AI system deployment',
  'ISO:A.7.4': 'Quality of data for AI systems',
  'ISO:A.6.2.6': 'AI system operation and monitoring',
  'ISO:A.6.2.8': 'AI system recording of event logs',
  'ISO:A.8.4': 'Communication of incidents',
  'ISO:A.9.2': 'Processes for responsible use of AI systems',
  'ISO:A.9.4': 'Intended use of the AI system',
  'ISO:A.10.3': 'Suppliers',
  'OWASP:LLM01': 'LLM01:2025 Prompt Injection',
  'OWASP:LLM02': 'LLM02:2025 Sensitive Information Disclosure',
  'OWASP:LLM03': 'LLM03:2025 Supply Chain',
  'OWASP:LLM05': 'LLM05:2025 Improper Output Handling',
  'OWASP:LLM06': 'LLM06:2025 Excessive Agency',
  'OWASP:LLM07': 'LLM07:2025 System Prompt Leakage',
  'OWASP:LLM08': 'LLM08:2025 Vector and Embedding Weaknesses',
  'SOC2:CC6.1': 'Logical access security software, infrastructure and architectures protect information assets',
  'SOC2:CC6.3': 'Access is role-based, least-privilege and segregated',
  'SOC2:CC6.6': 'Logical access measures protect against threats from outside system boundaries',
  'SOC2:CC6.8': 'Controls prevent or detect and act upon unauthorized or malicious software',
  'SOC2:CC7.1': 'Detection and monitoring procedures identify configuration changes and new vulnerabilities',
  'SOC2:CC7.2': 'System components are monitored for anomalies indicative of malicious acts',
  'SOC2:CC7.3': 'Security events are evaluated to determine whether they are incidents',
  'SOC2:CC9.2': 'Risks associated with vendors and business partners are assessed and managed',
  'ISO27:A.5.19': 'Information security in supplier relationships',
  'SOC2:CC8.1': 'Changes are authorized, designed, tested, approved and implemented',
  'ISO27:A.5.9': 'Inventory of information and other associated assets',
  'ISO27:A.5.15': 'Access control',
  'ISO27:A.5.17': 'Authentication information',
  'ISO27:A.5.26': 'Response to information security incidents',
  'ISO27:A.8.3': 'Information access restriction',
  'ISO27:A.8.9': 'Configuration management',
  'ISO27:A.8.15': 'Logging',
  'ISO27:A.8.22': 'Segregation of networks',
  'ISO27:A.8.24': 'Use of cryptography',
  'ISO27:A.8.32': 'Change management',
  'OWASP:LLM09': 'LLM09:2025 Misinformation',
  'OWASP:LLM10': 'LLM10:2025 Unbounded Consumption',
  'ATLAS:AML.T0024': 'Exfiltration via AI Inference API',
  'ATLAS:AML.T0029': 'Denial of AI Service',
  'ATLAS:AML.T0034': 'Cost Harvesting',
  'ATLAS:AML.T0051.000': 'LLM Prompt Injection: Direct',
  'ATLAS:AML.T0051.001': 'LLM Prompt Injection: Indirect',
  'ATLAS:AML.T0053': 'LLM Plugin Compromise',
  'ATLAS:AML.T0054': 'LLM Jailbreak',
  'ATLAS:AML.T0055': 'Unsecured Credentials',
  'ATLAS:AML.T0056': 'LLM Meta Prompt Extraction',
  'ATLAS:AML.T0057': 'LLM Data Leakage',
}

export const ATLAS_TACTICS: Record<string, string> = {
  'AML.TA0005': 'Execution',
  'AML.TA0012': 'Privilege Escalation',
  'AML.TA0007': 'Defense Evasion',
  'AML.TA0013': 'Credential Access',
  'AML.TA0008': 'Discovery',
  'AML.TA0010': 'Exfiltration',
  'AML.TA0011': 'Impact',
}

export function parseTag(tag: string): { fw: TagKey; id: string; label: string; title: string } {
  const [fw, id] = tag.split(':', 2) as [TagKey, string]
  const label =
    fw === 'NIST' ? `NIST ${id}` : fw === 'ISO' ? `42001 ${id}` : fw === 'OWASP' ? `${id}:2025` : fw === 'SOC2' ? `SOC 2 ${id}` : fw === 'ISO27' ? `27001 ${id}` : id
  const title = `${TAG_STYLES[fw]?.name ?? fw} — ${CONTROL_TEXT[tag] ?? id}`
  return { fw, id, label, title }
}
