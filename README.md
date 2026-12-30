# Sentinel · AI Governance Control Plane

Interactive demo of an enterprise AI governance control plane: AI inventory & shadow AI discovery, intake triage with risk scoring, an AI gateway simulator (guardrails, MCP allowlist, HITL, least privilege), tracing & audit export, and MITRE ATLAS–mapped misuse detection. Controls are cross-referenced to NIST AI RMF, ISO/IEC 42001, OWASP Top 10 for LLMs (2025) and MITRE ATLAS.

All data is mocked and persisted in `localStorage` — no backend.

```bash
npm install
npm run dev      # development
npm run build && npm run preview   # production build
```
