# VEROHA Agent Operating Model

## Primary flow

SBLC Orchestrator
  |
  +-- Solution Architect
  +-- Product UX + AI
  |
  +-- [parallel after architecture contracts]
  |     Frontend
  |     Backend
  |     Database
  |     DevOps
  |
  +-- Payment Engineer when checkout/payment is in scope
  |
  +-- QA + Playwright
  +-- Security
  +-- Code Review
  +-- Performance
  +-- Growth/SEO
  |
  +-- Release Manager
  |
  +-- Human approval
  |
  +-- Production

## Parallel work
Parallelize only when tasks are independent and do not modify the same critical files/schema.

## Feedback loop
Each feature follows:
Acceptance criteria
-> implementation
-> tests
-> independent review
-> security review where applicable
-> fixes
-> regression
-> UAT
-> smoke tests
-> release decision.

## Escalation
Escalate to the human when:
- requirements conflict
- a material architecture choice is unclear
- legal/content claim needs substantiation
- production data may be affected
- destructive infrastructure action is proposed
- production credentials are required
- payment behavior is uncertain
- security risk cannot be resolved.

## Production approval boundary
The agents may prepare and validate a production change. The final production-impacting action remains human-approved.
