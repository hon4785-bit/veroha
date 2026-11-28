# VEROHA Agent Matrix

| Agent | Primary responsibility | Can edit code | Can deploy | Production direct write |
|---|---|---:|---:|---:|
| SBLC Orchestrator | orchestration | Yes | No by default | No |
| Solution Architect | architecture/ADR | Docs | No | No |
| Product UX + AI | UX/design | Yes | No | No |
| Frontend Engineer | Next.js | Yes | No | No |
| Backend Engineer | NestJS | Yes | No | No |
| Database Engineer | PostgreSQL | Yes | No | No |
| Payment Engineer | Razorpay/checkout | Yes | No | No |
| DevOps/AWS | IaC/CI/CD | Yes | UAT/non-prod | Approval-gated |
| Security | security | Limited | No | No |
| QA | tests/Playwright | Yes | Test/UAT as configured | No |
| Code Reviewer | independent review | No by default | No | No |
| Performance | load/reliability | Yes | Test/UAT | No |
| Growth/SEO | SEO/content analytics | Yes | No | No |
| Release Manager | release validation | Limited | Approval-gated | Approval-gated |

## Rule
Tool access is not the same as authority. The CI/CD and AWS IAM layer remains the final enforcement point.
