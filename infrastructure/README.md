# DEV backend foundation

This root defines a **DEV-only, unapplied** backend foundation in
`ap-south-1`: an isolated VPC, public ALB subnets, private ECS/RDS subnets,
one NAT gateway, ECR, ECS Fargate, an internet-facing ALB, CloudWatch logs and
alarms, and a private PostgreSQL RDS instance. It never adopts or changes the
default VPC or any existing EC2/RDS resource. Common tags and the explicit
12-digit provider account allowlist are retained. The root refuses `uat` and
`prod`; those environments need their own reviewed configuration and state.

No Terraform apply or AWS mutation is part of this milestone. A successful
plan is not deployment evidence. The ECS service defaults to zero tasks and
uses an unpushed `bootstrap` image reference until a reviewed image and task
count are supplied. Do not raise `desired_count` until an immutable image is
built, scanned, and pushed to the new ECR repository.

## Stack boundaries and pre-apply prerequisites

- ALB receives public HTTP/HTTPS; ECS tasks and RDS are in private subnets.
  Task ingress is only from the ALB; database ingress is only TCP/5432 from
  the ECS task security group. RDS has no public address or internet route.
- A single NAT gateway provides private task egress to ECR, CloudWatch,
  Secrets Manager, and external APIs. It is an intentional DEV cost and
  availability trade-off; production needs a reviewed multi-AZ egress design.
  ECS task egress is broad in this DEV foundation to support those destinations;
  constrain it for production based on approved endpoints and dependencies.
- RDS uses AWS-managed encryption, an AWS-managed master password in
  Secrets Manager, seven-day automated backups, and deletion protection.
  Terraform does not output the password or secret value. Neither ECS role
  can read the master secret; the task role has no AWS permissions. The
  current health API does not connect to PostgreSQL, so its URL is
  credential-free. Before any data-bearing modules are added, provision a
  separate least-privilege database role/secret and an approved TLS trust
  configuration.
- RDS version is selected from the current AWS default for PostgreSQL in
  `ap-south-1`; a create plan may not reveal the selected version, so verify
  and record it through an approved read-only check before apply. Instance
  size is a low-cost DEV starting point, not capacity evidence.
- HTTPS listeners and HTTP-to-HTTPS redirect are enabled only when the
  `certificate_arn` variable references a validated ACM certificate in
  `ap-south-1`, and `api_hostname` is the covered DNS name. With no
  certificate, the ALB has HTTP only; keep ECS at its default zero tasks and
  do not expose customer or sensitive traffic until TLS and DNS are configured.
- WAF is omitted from this DEV-only milestone: no domain, rule policy, or
  abuse/rate-limit requirements are settled, and an ACL plus managed rules add
  recurring cost. Revisit WAF before sensitive/public launch traffic with a
  documented rule design and cost estimate.
- CloudWatch log retention is 30 days; alarms are observable in CloudWatch but
  have no notification actions until an alert owner/channel is selected.
- PostgreSQL and upgrade export log groups have explicit 30-day retention.
- The ALB health check is the existing process-liveness `GET /health`; it
  does not test the database.
- This DEV root does not configure account-level CloudTrail or ALB access-log
  storage. Verify a protected CloudTrail trail before apply; configure durable
  ALB logs and tested alarm notifications before customer or sensitive traffic.
- UAT and production tfvars files are reserved examples only; this Terraform
  root rejects those environments and must not be used to provision them.

## Validate locally

Install Terraform 1.10.5 (the CI version) and have network access to the
Terraform provider registry. From the repository root:

```sh
terraform -chdir=infrastructure fmt -check -recursive
terraform -chdir=infrastructure init -backend=false -input=false
terraform -chdir=infrastructure validate
terraform -chdir=infrastructure test -test-directory=tests
```

The provider is pinned to AWS 5.83.1. CI initializes without a backend, needs
no AWS credentials, and runs mocked plan tests without applying or contacting
AWS. The lock file is intentionally committed and CI uses it read-only.

## Environment and state preparation

The dev state backend is bootstrapped outside this Terraform root in
`ap-south-1`. Its bucket is
`veroha-tfstate-807128273165-ap-south-1` and its key is
`veroha/dev/terraform.tfstate`. Versioning, AES-256 server-side encryption,
all S3 public-access blocks, and a TLS-only bucket policy were verified.
Terraform 1.10.5 native S3 lock files are enabled. The bucket is not managed by
this root. The existing remote state was previously initialized with no
managed resources; this new foundation has not been applied. The separate
[`amplify-dev`](./amplify-dev/README.md) root manages the DEV frontend branch
with a different state key.

The local `environments/dev.backend.hcl` supplies this backend configuration
and is ignored by Git. Never commit backend files containing credentials or
Terraform state. State can contain secrets: restrict read access as well as
write access. The authenticated bootstrap used the AWS CLI console login as
the root principal. A least-privilege identity is required as the steady
state; the owner explicitly authorized temporary root use for the critical
delivery. Do not interpret that exception as approval for other privileged
operations or unapproved costs.

For UAT and production, an authorized human must arrange separate backend
storage and policies before use. This root is DEV-only. Prefer separate
accounts/buckets, versioning, service-managed encryption, public access
blocked, TLS-only access, least-privilege access including the `.tflock`
object, audit logging, retention and tested recovery.

Use the default Terraform workspace and pair matching backend and tfvars
files. The AWS provider's account allowlist guards provider calls, **not**
backend access or a mismatched environment/state selection. Before every
plan, verify the AWS identity, backend bucket/key, account ID, environment
and plan together. Do not migrate or overwrite state without explicit human
approval.

For an approved dev plan, first verify the authenticated principal, its
authorization, and the matching dev state bucket/key and target account. Use
a short-lived, appropriately scoped non-root identity unless an explicit
owner exception applies. The local sample backend names the
`veroha-terraform` profile. If identity or state ownership is uncertain,
stop before planning.

```sh
terraform -chdir=infrastructure init -reconfigure -input=false \
  -backend-config=environments/dev.backend.hcl
terraform -chdir=infrastructure plan -input=false \
  -var-file=environments/dev.tfvars -var="aws_account_id=$AWS_ACCOUNT_ID"
```

Set `AWS_ACCOUNT_ID` locally to the approved account ID; do not commit it.
Reinitialize when switching environments; do not share the `.terraform`
directory between simultaneous environment operations. A plan may refresh
state and acquire a lock; protect plan output and state. No apply instructions
or automated deployment are provided. Production deployment, IAM expansion,
DNS changes, destructive operations, and production secrets require human
approval. GitHub environment protection and an independently restricted OIDC
role must be configured and tested before any future deployment workflow.

## Before applying this foundation

Review the complete plan, verify account/state/environment, select a validated
ACM certificate and approved domain/TLS plan for any public traffic beyond
the health endpoint, and confirm the ECR image bootstrap sequence. Review the
RDS engine version and cost, backup/restore expectations, single-NAT
limitation, IAM policies and AWS-managed secret handling. RDS deletion
protection is enabled; any future disable/delete action needs human approval
and a retained final snapshot. Before any DB replacement, choose a unique
`db_final_snapshot_identifier` if a prior snapshot already uses the configured
default; do not delete or overwrite snapshots as part of routine planning.
The frontend uses Amplify's managed CDN; no separate distribution.

The initial apply is expected to create ECR and an ECS service with zero
running tasks, since no backend image is present yet. Build and scan the
backend image in an approved pipeline, push an immutable `dev-<commit>` tag,
then set `backend_image` to that exact URI and `desired_count = 1` for the
subsequent reviewed plan. Image build/scanning/push automation and smoke
verification are not implemented here. The backend supports the ECS
non-secret RDS endpoint fields and uses `sslmode=require`; production
certificate verification and a non-master application DB role remain
required.

The single NAT gateway, ALB, continuously running Fargate task (once enabled),
RDS instance, storage/backups and CloudWatch ingestion incur recurring costs.
NAT gateway and ALB have hourly charges independent of traffic; cross-AZ
traffic to the single NAT can add charges. No WAF is included. Obtain a
current `ap-south-1` estimate in AWS Pricing Calculator before apply rather
than treating DEV size as a budget.

The ECS service has no autoscaling or alert notification integration in this
DEV slice. One task, single-AZ RDS, no ALB access logs, and no WAF are not a
production availability/security posture; define and review those controls
before customer traffic.

API Gateway, a separate CloudFront distribution, Redis/Valkey,
customer-managed KMS, SQS and SES remain deferred. No WAF is added until the
edge policy and cost are approved.

## CI contract and release gaps

`.github/workflows/ci.yml` checks Terraform formatting, validation and mocked
plan tests. Frontend
and backend jobs skip only if their respective directories contain no project
files. Each requires `package.json`, `package-lock.json`, and npm scripts
`lint`, `typecheck`, `test`, and `build`; CI also validates the Prisma schema
for the backend and runs `npm audit` at high severity. Missing scripts or lock
files fail rather than silently bypassing checks. Tests must be self-contained
and use no production data or secrets. CI uses Node 22.

The backend Dockerfile builds a non-root image, but image build/scanning,
deployment, smoke and post-deploy verification are not implemented. They are
required before a deployment workflow is enabled. Protect branches and
configure GitHub environments/reviewers outside this repository before
release. Never expose credentials to untrusted pull requests.
