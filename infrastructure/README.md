# Infrastructure foundation

This root intentionally defines **no AWS resources**. It configures the AWS
provider in `ap-south-1`, requires an explicit 12-digit target account and
environment, and applies common tags to future supported resources. There is
no application deployment or AWS authentication in CI. Do not treat this as a
production-ready stack.

## Validate locally

Install Terraform 1.10.5 (the CI version) and have network access to the
Terraform provider registry. From the repository root:

```sh
terraform -chdir=infrastructure fmt -check -recursive
terraform -chdir=infrastructure init -backend=false -input=false
terraform -chdir=infrastructure validate
```

The provider is pinned to AWS 5.83.1. The first initialization creates
`.terraform.lock.hcl`; review its provider source and checksums and commit it
before adding infrastructure or allowing an AWS plan. Generate/review
checksums for all developer and CI platforms using
`terraform providers lock` with the appropriate `-platform` options.
CI currently initializes without a backend, needs no AWS credentials, and
does not run plan or apply. Once the lock file is present, CI uses it in
read-only mode. The lock file is intentionally not ignored.

## Environment and state preparation

The dev state backend is bootstrapped outside this Terraform root in
`ap-south-1`. Its bucket is `veroha-tfstate-807128273165-ap-south-1` and its
key is `veroha/dev/terraform.tfstate`. Versioning, AES-256 server-side
encryption, all S3 public-access blocks, and a TLS-only bucket policy were
verified. Terraform 1.10.5 native S3 lock files are enabled. The bucket is
not managed by this root; document and review any future bootstrap changes.
The current state contains no managed infrastructure resources.

The local `environments/dev.backend.hcl` supplies this backend configuration
and is ignored by Git. Never commit backend files containing credentials or
Terraform state. State can contain secrets: restrict read access as well as
write access. The authenticated bootstrap used the AWS CLI console login as
the root principal; replace root operations with a least-privilege role before
provisioning application resources. The current dev plan is a no-op because
this root intentionally contains no AWS resource declarations.

For UAT and production, an authorized human must arrange separate backend
storage and policies before use. Prefer separate accounts/buckets, versioning,
service-managed encryption, public access blocked, TLS-only access,
least-privilege access including the `.tflock` object, audit logging, retention
and tested recovery.

Copy the relevant `.backend.hcl.example` to the same name without `.example`,
replace its bucket placeholder, and confirm the key, bucket, account and
environment. Backend files are ignored locally. The three example keys are
distinct; prefer separate accounts/buckets and policies as well. Use only the
default Terraform workspace and always pair matching backend and tfvars files.
The AWS provider's account allowlist guards provider calls, **not** backend
access or a mismatched environment/state selection. Verify the AWS identity,
backend bucket and key, account ID, environment and plan together every time.
Do not migrate or overwrite state without explicit human approval.

For an approved dev plan, using a short-lived, appropriately scoped identity:

```sh
terraform -chdir=infrastructure init -reconfigure -input=false \
  -backend-config=environments/dev.backend.hcl
terraform -chdir=infrastructure plan -input=false \
  -var-file=environments/dev.tfvars -var="aws_account_id=$AWS_ACCOUNT_ID"
```

Set `AWS_ACCOUNT_ID` locally to the approved account ID; do not commit it.
Repeat with matching `uat` or `prod` files only after approval.
Reinitialize when switching environments; do not share the `.terraform`
directory between simultaneous environment operations. A plan may refresh
state and acquire a lock; protect plan output and state. No apply instructions
or automated deployment are provided: production deployment, IAM expansion,
DNS changes, destructive operations, and production secrets require human
approval. GitHub environment protection and an independently restricted OIDC
role must be configured and tested before any future deployment workflow;
workflow dispatch alone is not an approval gate.

## Before adding services

Review network boundaries, TLS, WAF placement, least-privilege IAM, security
and cost estimates. Specify RDS private access, encryption, backup retention
and restore tests; S3 public access controls and encryption; log retention,
CloudTrail and alarms; ECS health checks, measured autoscaling and deployment
rollback; and recovery objectives. Document ownership and deletion protection
where appropriate. Add each service only with an approved design and reviewed
plan. The frontend uses Amplify's managed CDN; no separate distribution.
API Gateway, Redis/Valkey and customer-managed KMS remain deferred; SQS and
SES require a concrete use case. AWS-managed encryption is still required.

## CI contract and release gaps

`.github/workflows/ci.yml` checks Terraform formatting and validation. Frontend
and backend jobs skip only if their respective directories contain no project
files. Each requires `package.json`, `package-lock.json`, and npm scripts
`lint`, `typecheck`, `test`, and `build`; CI also validates the Prisma schema
for the backend and runs `npm audit` at high severity. Missing scripts or lock
files fail rather than silently bypassing checks. Tests must be self-contained
and use no production data or secrets. CI uses Node 22.

The backend Dockerfile is present, but image build/scanning, deploy, smoke and
post-deploy verification are not implemented. They are required before a
deployment workflow is enabled. Protect branches and configure GitHub
environments/reviewers outside this repository before release. Never expose
credentials to untrusted pull requests.
