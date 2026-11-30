# ADR 0003: Minimal DEV Backend Foundation

- **Status:** Accepted for DEV implementation; provisioning remains approval-gated
- **Date:** 2026-11-29
- **Scope:** Terraform DEV backend foundation only

## Context

The repository has an existing NestJS health API and Dockerfile, but no
backend image, ECR repository, ECS service, or VEROHA database resources. The
development Terraform state was previously initialized without managed
application resources. Existing default-VPC, EC2, and RDS resources have
unconfirmed ownership and must not be modified.

## Decision

- Create a dedicated VPC with two public ALB subnets, two private ECS subnets,
  and two isolated RDS subnets across two available Availability Zones.
- Use one NAT gateway for private task egress in DEV. Do not alter the default
  VPC or adopt existing compute/database resources.
- Define a private ECR repository with immutable tags and scan-on-push, an ECS
  Fargate cluster/service/task definition, and an internet-facing ALB with
  `/health` process-liveness checks.
- Start the ECS service at desired count zero until a scanned, immutable
  backend image is pushed. The task definition references a bootstrap tag
  until the image URI is supplied.
- Create a private, encrypted PostgreSQL RDS instance with AWS-managed master
  password in Secrets Manager, seven-day backups and deletion protection.
  Allow database ingress only from the ECS application security group.
- Give the execution role only ECR image-pull and scoped log-write
  permissions. The application task role has no AWS permissions. Neither role
  can read the RDS-managed master secret.
- Create a 30-day CloudWatch log group and basic ECS, ALB and RDS alarms.
  Alert actions remain unset until ownership and notification design exist.
- Support an ACM certificate variable for HTTPS and HTTP-to-HTTPS redirect.
  With no certificate, the DEV endpoint forwards HTTP only and is limited to
  the non-sensitive health API.
- Omit WAF from this DEV-only slice until the domain, rule policy, abuse
  controls and recurring-cost estimate are defined. Re-evaluate before
  exposing customer or sensitive traffic.
- Do not provision API Gateway, a separate CloudFront distribution,
  Redis/Valkey, customer-managed KMS, SQS or SES.

## Consequences

- Single NAT egress and single-AZ RDS are lower-cost DEV choices with reduced
  availability. Neither is a production availability design.
- NAT, ALB, RDS, Fargate (when enabled), storage, backups and logs incur
  recurring cost even under low request volume.
- The current process-only health API does not connect to PostgreSQL. Its
  credential-free URL allows the service to start without exposing the
  master secret. Before data-bearing application modules are introduced,
  provision and configure a least-privilege application DB role and secret.
- The backend connection URL uses TLS with `sslmode=require`; certificate
  verification and a verified RDS CA trust bundle remain production
  requirements.
- Infra code is not evidence that resources exist. A human must review the
  account, state, plan, TLS certificate, cost and image flow before apply.
- No production apply, DNS cutover or destructive operation is authorized by
  this ADR.
