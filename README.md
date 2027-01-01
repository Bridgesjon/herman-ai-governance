# Herman · AI Governance Control Plane

Interactive demo of an enterprise AI governance control plane: AI inventory & shadow AI discovery, intake triage with risk scoring, an AI gateway simulator (guardrails, MCP allowlist, HITL, least privilege), tracing & audit export, and MITRE ATLAS–mapped misuse detection. Controls are cross-referenced to NIST AI RMF, ISO/IEC 42001, OWASP Top 10 for LLMs (2025) and MITRE ATLAS.

All data is mocked and persisted in `localStorage` — no backend.

```bash
npm install
npm run dev      # development
npm run build && npm run preview   # production build
```

## AI quality & launch

- **Eval Lab** — run prompt versions against golden test sets; accuracy, precision/recall, Cohen's κ, LLM-judge calibration against human reviewers, and human-in-the-loop routing.
- **Labeling Ops** — reviewer guidelines, vendor labeling batches, Fleiss κ agreement, adjudication, spot checks, and promotion of verified labels into golden sets.
- **Launch Readiness** — per-feature quality bars, evidence, Go / Conditional Go / No-go recommendation, decision log, and the intake Eval gate.

## GRC engineering

- **Third-Party Risk** — AI vendors derived from the inventory, shadow AI and labeling vendors; inherent tiering from data and dependency; an adaptive risk assessment whose sections and questions are scoped by tier, vendor type, data, agent access and subprocessors, with follow-up questions triggered by answers, evidence requests for Tier 1–2 and automated review; contract clauses, certifications, continuous vendor monitoring and fourth-party concentration. Feeds control HC-16, regulatory obligations and FAIR risk. Vendor details are demo data; negative events are fictional.
- **Regulatory Intelligence** — a feed of AI regulatory changes (EU AI Act, Colorado AI Act, NYDFS, SEC, NIST, ISO, CPPA, UK) with summaries, relevance scored against the AI inventory, extracted obligations mapped to controls and gateway policies, suggested mappings, impact assessments and a compliance horizon. Content is illustrative demo data, not legal advice.
- **Objectives & Risk** — business objectives defined as code and linked to the controls, gateway policies and launch evals that support them. Risks are generated from implementation gaps and quantified with a FAIR-style Monte Carlo model (annual loss, P90, loss exceedance curve), with editable risk appetite and an accept / mitigate / reject workflow.

- **Compliance as Code** — 15 controls defined as YAML and mapped to SOC 2, ISO 27001, ISO 42001, NIST AI RMF and OWASP LLM. Each control is an automated check that runs on every change and every minute. Checks produce SHA-256-hashed evidence, open and close remediation issues automatically, and export as OSCAL assessment results.
- **Infrastructure as Code** — Terraform for the AI platform, with OPA policy checks on every pull request, suggested-fix commits, and drift detection between code and live infrastructure.
- **Policy as Code** — versioned Rego policies with unit tests, impact preview and publishing for Terraform, plus the AI gateway policy bundle with a regression suite.
