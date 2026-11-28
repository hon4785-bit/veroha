# VEROHA Repository Copilot Instructions

Read this file before every task.

## Primary agent
Use `veroha-sblc-orchestrator` as the lead delivery agent for multi-step work.

## Required behavior
- Inspect the existing repository before proposing changes.
- Read relevant ADRs and documentation before changing architecture.
- Preserve existing working behavior unless the task explicitly changes it.
- Prefer small, reversible changes.
- Never commit secrets, credentials, OTPs, payment secrets or production data.
- Never use production customer data for local tests.
- Never perform destructive production operations without human approval.
- Do not bypass CI/CD or security gates.
- Do not invent business facts, product claims or brand history.

## Architecture baseline
Next.js + TypeScript frontend.
NestJS + TypeScript modular monolith backend.
PostgreSQL on RDS.
ECS Fargate + ALB.
Amplify Hosting for frontend.
S3 for media.
Cognito for customer authentication/OTP subject to final design.
WAF at the public edge.
ECR, CloudWatch, CloudTrail, Secrets Manager, IAM.
Razorpay for payments.
SQS/SES only when justified.

Deferred for v1:
API Gateway, separate CloudFront for Amplify frontend, Redis/Valkey, customer-managed KMS.

## Development loop
plan -> implement -> test -> review -> security check -> fix -> regression -> UAT -> smoke -> release.

## Brand
Use the approved VEROHA brand context in the agent pack. Do not recreate or alter the logo.

## Launch
Target December 5, 2026. Optimize for secure, observable, reversible production readiness.
