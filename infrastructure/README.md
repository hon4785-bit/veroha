# DEV backend foundation

This root defines a **DEV-only** backend foundation in `ap-south-1`: an
isolated VPC, public ALB subnets, private ECS/RDS subnets, one NAT gateway,
ECR, ECS Fargate, an internet-facing ALB, CloudWatch logs and alarms, and a
private PostgreSQL RDS instance. The foundation was applied and verified on
2026-12-02. It never adopts or changes the default VPC or any existing EC2/RDS
resource. Common tags and the explicit 12-digit provider account allowlist are
retained. The root refuses `uat` and `prod`; those environments need their own
reviewed configuration and state.

The ECS service exists with zero desired/running tasks and an unpushed
`bootstrap` image reference. No API task, application database role/secret,
database migration, or HTTPS endpoint is deployed. Without an ACM certificate,
the HTTP listener forwards only `/health` to the empty target group; all other
paths receive 503. The backend endpoint output remains null. A successful plan
is not deployment evidence; verify actual AWS state after each apply.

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
  configuration. The backend image pins the AWS `ap-south-1` RDS CA bundle
  digest and production `DATABASE_URL` validation requires Prisma's
  `sslmode=require&sslaccept=strict` settings. Prisma's PostgreSQL connector
  does not support libpq's `verify-full` or `sslrootcert` URL parameters; the
  strict TLS connector instead verifies the peer against the system trust
  store, including the hostname, and the image installs the regional RDS CA
  bundle there. The dedicated application
  secret must contain the complete URL for the DEV database with both
  parameters; ECS injects it through Secrets Manager and the execution role's
  exact-secret `GetSecretValue` permission. The RDS master secret is not
  interchangeable. Do not put database credentials in tfvars, task-definition
  plaintext environment, or command-line arguments.
- The provisioned RDS engine is PostgreSQL 18.3 in `ap-south-1`, verified
  read-only after apply. Instance size is a low-cost DEV starting point, not
  capacity evidence.
- HTTPS listeners and HTTP-to-HTTPS redirect are enabled only when the
  `certificate_arn` variable references a validated ACM certificate in
  `ap-south-1`, and `api_hostname` is the covered DNS name. With no
  certificate, the HTTP listener forwards only `/health` to the target group
  (currently no tasks); all other paths return 503. Keep ECS at zero tasks and
  do not expose customer or sensitive traffic until TLS and DNS are configured.
- WAF is omitted from this DEV-only milestone: no domain, rule policy, or
  abuse/rate-limit requirements are settled, and an ACL plus managed rules add
  recurring cost. Revisit WAF before sensitive/public launch traffic with a
  documented rule design and cost estimate.
- CloudWatch log retention is 30 days. The DEV alarms below have no
  notification actions: operators must inspect CloudWatch until an owner,
  destination, and tested delivery are configured. They are not a complete
  alerting system.
- PostgreSQL and upgrade export log groups have explicit 30-day retention.
- The ALB health check is the existing process-liveness `GET /health`; it
  does not test the database.
-   This DEV root does not configure account-level CloudTrail or ALB access-log
  storage. Verify a protected CloudTrail trail and configure durable ALB logs
  and tested alarm notifications before customer or sensitive traffic.
- UAT and production tfvars files are reserved examples only; this Terraform
  root rejects those environments and must not be used to provision them.

## DEV alarm inventory

| Alarm | Trigger |
| --- | --- |
| API ALB 5xx | At least one ALB-generated 5xx in one 5-minute period. |
| Backend target 5xx | At least one target-generated 5xx in one 5-minute period. |
| Backend unhealthy targets | At least one unhealthy target in each of two 5-minute periods. |
| Backend CPU | Average ECS service CPU above 80% in each of two 5-minute periods. |
| Database CPU | Average RDS CPU above 80% in each of two 5-minute periods. |
| Database free storage | Minimum RDS free storage below 5 GiB in each of two 5-minute periods. |

These are DEV starting thresholds, not tuned service objectives. Missing data
is treated as non-breaching: in particular, the target alarm does not detect
an empty target group or a stopped service. The target alarms cover the
existing public ALB target group, not the unprovisioned private API edge.
Add deployment-specific availability and edge monitoring before starting
tasks. There is no configured operator notification or tested alert delivery.

## Domain and HTTPS preparation

For an AWS-provided hostname without a custom domain, the default-off DEV-only
API edge in [ADR 0004](../docs/architecture/adr/0004-dev-api-cloudfront-vpc-origin.md)
is preparation, not a deployed or approved endpoint. It uses CloudFront HTTPS
for viewers and an internal ALB over unencrypted private HTTP. Its AWS-managed
security group creation and lookup must be verified before provisioning; the
private HTTP legs require security review before sensitive traffic. The
existing zero-task gate still applies.

The proposed Route 53 structure, once a domain has been approved and
registered, is:

| Hostname | Intended destination |
| --- | --- |
| `www.<approved-domain>` | Amplify storefront and its managed TLS |
| `<approved-domain>` | HTTPS redirect to `www.<approved-domain>` |
| `api.<approved-domain>` | API ALB and its regional ACM certificate |
| `admin.<approved-domain>` | Reserved for a future admin portal |

Confirm ownership, registration and ongoing cost before purchase. Obtain a
DNS-validated ACM certificate in `ap-south-1` that covers the API hostname,
then verify its issued status and hostname coverage before configuring the
conditional HTTPS listener and HTTP redirect. Verify the storefront apex
redirect over HTTPS separately; the API certificate does not cover it unless
explicitly included. Amplify manages its own custom-domain TLS. Do not create
or change hosted zones, validation records, application records or nameservers
without approval. No domain, certificate or DNS configuration is implied by
this plan.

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
this root. The remote state manages the applied DEV backend foundation. The separate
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

## Before further infrastructure changes

Review the complete plan and verify account/state/environment. Select a
validated ACM certificate and approved domain/TLS plan before any public API
traffic beyond the non-sensitive health endpoint. Review the ECR image
bootstrap sequence, RDS engine version and costs, backup/restore expectations,
single-NAT limitation, IAM policies and AWS-managed secret handling. RDS
deletion protection is enabled; any future disable/delete action needs human
approval and a retained final snapshot. Before any DB replacement, choose a
unique `db_final_snapshot_identifier` if a prior snapshot already uses the
configured default; do not delete or overwrite snapshots as part of routine
planning. The frontend uses Amplify's managed CDN; no separate distribution.

The DEV foundation defines an ECR repository and an ECS service gated at
zero tasks. An earlier check recorded an empty repository; the later
2026-12-02 image push and scan are documented in
[day1-deployment-status.md](../docs/operations/day1-deployment-status.md). Neither observation establishes
current AWS state. Assess the recorded HIGH findings and scan a new immutable
candidate through an approved credential-safe pipeline before considering
an update to `backend_image`. The service is intentionally gated at
`desired_count = 0` until the security prerequisites in `compute.tf` are
reviewed and resolved. The task definition has only non-secret RDS endpoint
settings unless the dedicated application secret ARN is supplied; no
application database role or secret is provisioned by Terraform. The RDS
master credential is not granted to either ECS role. Production database
URLs must use `sslmode=require&sslaccept=strict` with the approved RDS CA
bundle available in the runtime image's trust store.

The single NAT gateway, ALB, RDS instance, storage/backups and CloudWatch
ingestion incur recurring costs even with ECS at zero tasks. NAT gateway and
ALB have hourly charges independent of traffic; cross-AZ traffic to the single
NAT can add charges. No WAF is included. A current cost estimate was not
generated for this verification; obtain one in AWS Pricing Calculator before
capacity changes or ongoing-spend decisions.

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
