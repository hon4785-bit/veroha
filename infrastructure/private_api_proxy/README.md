# Private-origin API proxy preparation

This directory contains an isolated Lambda proxy implementation, offline
tests, and a packager. **There is intentionally no candidate Terraform
deployment configuration in this repository yet.** The architecture is not
deployable: certificate delivery/rotation, ECS runtime compatibility,
database access, and public API controls remain unresolved. Do not treat the
proxy ZIP or these tests as deployment approval.

No existing ECS service, ALB, RDS security group, DNS, frontend, or Terraform
environment configuration was changed.

## Proxy contract

The handler accepts API Gateway REST API payload-format v1 events. It connects
to one configured NLB DNS name on TCP/443, sets fixed TLS SNI and certificate
hostname verification (`origin.veroha.invalid`), trusts only the packaged
public CA bundle, and uses Node's strict chain verification. There is no HTTP
mode, verification bypass, incoming-host routing, retry, or request/response
body logging. Upstream errors map to generic 502/504 replies. The proxy
preserves binary bodies, repeated query values, and repeated response headers
such as `Set-Cookie`, subject to API Gateway transformations. Payloads are
bounded to 4 MiB; larger requests/responses are rejected.

The public execute-api endpoint, API Gateway/WAF policy, authentication,
authorization, CORS, payload handling, and webhook fidelity have **not** been
configured or tested against AWS. Do not route customer, payment, webhook, or
other sensitive traffic to this handler until those controls are reviewed.
The AWS API Gateway-to-Lambda service invocation is a separate trust hop; this
code verifies Lambda-to-NLB TLS only.

## Controlled CA packaging

The Lambda trust bundle is public certificate material, never a private key.
Supply it from the separately controlled CA source and package it with:

```sh
python3 infrastructure/private_api_proxy/package.py \
  /absolute/path/to/approved-ca-chain.pem \
  /absolute/path/to/private-api-proxy.zip
```

The packager rejects relative paths, private-key PEM markers, and
non-certificate content. The ZIP manifest records the CA bundle SHA-256; a
future reviewed Terraform configuration should verify both that digest and
the ZIP content hash. No private key or customer secret belongs in this
archive.

## ECS certificate-file contract

The intended backend contract is `TLS_CERT_FILE` and `TLS_KEY_FILE` as
absolute file paths. A future isolated task would receive the certificate/key
pair from an externally provisioned Secrets Manager secret using a separate
rootless helper, write it to an ephemeral shared volume with owner-only
permissions, and start the backend only after successful validation. The app
would mount the volume read-only. The secret value/private key must never be
Terraform input, environment value, source, artifact, log, or state.

No sidecar implementation/image or pre-provisioned secret is available here.
Fargate shared-volume ownership and permissions have not been proven. The
task role is shared by containers in an ECS task, so a helper's secret access
would also be available to the backend container. Rotation would require a
new secret version and task redeployment; issuance, revocation, expiry
monitoring, overlapping trust, and rollback are not designed or tested.

## Exact blockers to Terraform preparation

- **Certificate lifecycle:** issuer/CA, key custody, secret writer, renewal,
  revocation, expiry alerting, trusted-root rollout, rollback, and accountable
  operator are not approved or verified. A secret ARN and public CA file are
  inputs, not a lifecycle.
- **ECS TLS runtime:** the backend implements the file contract and can fail
  startup for absent, unreadable, malformed, or mismatched material when TLS
  is required. The proxy must validate the certificate's expiry and SAN.
  A non-root helper must safely populate the ephemeral volume. The updated
  backend image and this complete path have not been built or verified on ECS.
- **Database:** no candidate DB role, credential, network route, or RDS
  security-group rule is provided. Any isolated service that needs RDS requires
  a separately reviewed, narrow rule and least-privilege role. The existing
  RDS security group is untouched.
- **Public API controls:** authn/authz, allowed routes/methods, CORS, WAF and
  rate policy, request/response size limits, webhook byte fidelity, logging,
  alarms, latency, and rollback need a reviewed design and AWS integration
  tests. API Gateway invoking Lambda does not provide a configurable
  customer-owned X.509 check for that service hop.
- **Plan/cost/approval:** obtain a reviewed Terraform change set and regional
  cost estimate with actual request, payload, concurrency, and duration
  assumptions before apply or deployment approval. The existing DEV root
  plan does not include this candidate. See the illustrative estimate in
  [deployment status](../../docs/operations/day1-deployment-status.md).

The TLS tests use synthetic certificates and local servers only. They do not
prove API Gateway transformations, live NLB behavior, Fargate volume access,
AWS IAM, RDS connectivity, or a production-ready certificate lifecycle.
