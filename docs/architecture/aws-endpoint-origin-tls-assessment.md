# AWS-provided endpoints and verified origin TLS

**Assessment:** 2026-12-06. Design exploration only; deployment and customer
traffic remain gated on verification and approval. ADR 0004's synthetic DEV HTTP-origin exception is
superseded. HTTP origins are prohibited, including in DEV. The Terraform
variable validation now rejects `enable_dev_api_cloudfront = true`; retain it.
This assessment does not approve API Gateway, Lambda, new permissions, PKI,
or a change to the locked architecture. Those require a new ADR and reviews.

## What exists and what was checked

Read-only AWS CLI inventory in `ap-south-1` found the `veroha-web` Amplify
app and `main`/`dev` branches; `veroha-dev-api` is an internet-facing ALB
with a port-80 HTTP listener, default fixed response, and `/health` forwarding
rule. The backend ECS service reports desired/running counts of 0/0. No ACM
certificates, Lambda functions, API Gateway HTTP APIs or REST APIs, CloudFront
distributions, or CloudFront VPC origins were returned by the corresponding
account/region lists (CloudFront is global). These are point-in-time results,
not proof that other regions contain no resources.

Repository inspection: `compute.tf` uses HTTP to task port 3000, including
the target group and health checks, and enforces a zero-task precondition;
it has a public HTTP listener when no certificate is set and a redirect
listener when one is set. Its container health probe is also HTTP on
loopback. `network.tf` permits public ALB ports 80/443. The optional
`dev-api-cloudfront.tf` sets `http-only`, internal ALB HTTP port 80,
and HTTP target/health checks on 3000; its ECS attachment is extra to the
public ALB's. `variables.tf` now rejects enabling this experiment.
Historical code and the existing public listener do not meet the new policy;
do not use them as an exception. No origin integration test was possible:
there is no provisioned private HTTPS origin or edge, and tasks are stopped.
No HTTP endpoint was called.

## Constraint analysis

| Candidate | Result under the stated constraints |
|---|---|
| Amplify default frontend | The existing AWS-assigned `*.amplifyapp.com` branch URL is the managed frontend path. Keep it; no extra frontend distribution or purchased domain. Browser-to-frontend HTTPS is not evidence about API origins. |
| Public ALB default DNS | An ALB HTTPS listener needs a certificate; its AWS-generated `*.elb.amazonaws.com` DNS name does not itself supply one. A certificate must match the name actually verified by the client. A private ALB is also explicitly required. |
| CloudFront VPC origin + private ALB | CloudFront provides an AWS `cloudfront.net` viewer name, but origin HTTPS needs a certificate from a CA trusted by CloudFront, matching the configured origin domain or forwarded viewer `Host`. The current origin domain is the ALB-generated name and the policy removes viewer Host. Do not assume one can obtain a publicly trusted certificate for either AWS-owned name. Changing only `http-only` to `https-only` is insufficient; self-signed/private CA is not an accepted CloudFront trust substitute. |
| HTTP API + VPC Link + private ALB | `execute-api` supplies the viewer URL; private integration is HTTP by default. `tlsConfig.serverNameToVerify` enables HTTPS and supplies the verification name and SNI, independently of the listener ARN used for routing. The referenced AWS API documents hostname verification but does not establish a configurable custom trust store for this integration. Do not assert that a private CA or an arbitrary synthetic name will be trusted; obtain AWS confirmation and test. A publicly trusted certificate for a controlled origin name could be viable, but the request rules out buying/managing a domain here and no suitable certificate was found. |
| API Gateway + Lambda proxy + private ALB | A conditional engineering path, described below. The Lambda client can explicitly trust a private CA and verify a synthetic internal certificate identity, independently of the ALB DNS used to route packets. API Gateway invokes Lambda via an AWS service integration, **not an HTTP origin**. It is not a direct API Gateway-to-ALB TLS connection. This introduces a proxy, PKI and IAM dependencies and is not yet demonstrated or approved. |

AWS says ALB HTTPS target groups encrypt traffic but **do not validate target
certificates**; expired or self-signed target certificates can be accepted.
AWS also describes VPC packet-level authentication for this hop, which is not
X.509 chain or hostname verification. Therefore no ALB-to-ECS target group
configuration alone satisfies a requirement for certificate-trusted,
hostname-verified TLS on *every* hop. If that is the user's intent rather than
edge-to-ALB verification plus encrypted target traffic, this is a hard blocker
for this ALB design. Do not claim end-to-end peer-authenticated TLS.

## Conditional alternative: API Gateway REST API and a validating proxy

```mermaid
flowchart LR
  B[Browser] -->|HTTPS / AWS hostname| A[Amplify frontend]
  B -->|HTTPS / execute-api hostname| G[Regional REST API + WAF]
  G -->|AWS Lambda proxy invocation| L[VPC Lambda proxy]
  L -->|HTTPS: private CA + SNI + hostname verification| P[Private ALB :443]
  P -->|HTTPS; target cert NOT validated by ALB| E[ECS Fargate NestJS]
```

Regional REST API is proposed rather than HTTP API because AWS documents WAF
association with a REST API stage; confirm regional availability, quotas and
cost. It preserves an AWS-provided client hostname and the private ALB and
modular monolith, but adds an intermediary. Lambda's VPC attachment supplies
private reachability; API Gateway invokes Lambda using the supported Lambda
proxy integration and permission, not a VPC Link. AWS service invocation is a
separate trust boundary: the cited integration documentation does **not**
establish a customer-configurable TLS certificate/hostname check for the
API-Gateway-to-Lambda service invocation. If the requirement includes such a
check for that internal service hop, feasibility remains unproven and this
alternative must not be presented as satisfying it.

Use an illustrative non-public identity such as `origin.veroha.invalid`, not
the ALB's generated name or a real unapproved domain. An operator-managed
private CA issues a server-auth X.509 certificate with that exact DNS SAN;
the trusted root/intermediates are explicitly configured in the proxy client.
ACM supports importing a valid private-CA-signed certificate and key for an
ALB listener. The proxy connects to the private ALB's AWS DNS name for routing,
but sets TLS SNI and its explicit certificate hostname check to the SAN above,
and rejects an untrusted, expired, wrong-name or incomplete chain. TLS hostname
and HTTP `Host` are different; explicitly set a safe backend Host and never
derive the trust name from an incoming request. No DNS record or owned domain
is needed for that internal identity. This is a proposed design, not an
observed integration: validate certificate algorithm, SAN, chain, client
implementation, ALB listener/SNI behavior and rotation in an approved test.
Never disable certificate verification or fall back to HTTP.

Private PKI is a real prerequisite, not a free AWS-generated matching ALB
certificate. Key generation, issuer security, issuance, import, renewal,
revocation, expiration alerts and dual-trust rotation need an approved owner.
Do not place private keys in source, Terraform configuration, state, logs,
environment variables, or this assessment. A future Terraform plan should
consume only a separately provisioned ACM certificate ARN and non-secret CA
trust bundle. ACM imported certificates are not automatically renewed.
Using AWS Private CA instead is a separately priced and governed option, not
an assumption and not a customer-managed KMS requirement.

## Proposed Terraform change set — not an apply instruction

1. Retain `enable_dev_api_cloudfront = false` and its rejecting validation;
   do not reuse its HTTP listener, target group, CloudFront origin or tests as
   an operational route. In a separate reviewed change, replace the
   opt-in-HTTP mock tests with negative validation tests. Preserve the existing
   zero-task gate until all catalog, database, TLS and security gates pass.
2. Introduce a new, default-off design flag with fail-closed validation of
   supplied internal SAN, certificate ARN in the same account/region as the
   ALB, trusted CA bundle reference, target TLS configuration and endpoint
   policy. Do not silently accept the generated ALB DNS as the certificate
   name. Terraform string checks cannot prove chain, SAN or runtime trust.
   Certificate issuance/import occurs outside Terraform/state under a separate
   authorized workflow; no keys in variables, plans, artifacts or state.
3. Add a dedicated **internal** `aws_lb` in application subnets, SG allowing
   TCP 443 only from the Lambda SG, HTTPS listener using the supplied ACM ARN
   and an approved TLS policy, and an HTTPS IP target group and HTTPS `/health`
   check. Explicitly configure only needed target ports and reciprocal SG
   references. A separate target group is required for a second ALB; attach it
   to `aws_ecs_service.backend` and use a TLS-capable task image/port. Remove
   HTTP target, listener and health paths from any enabled route, including
   the existing loopback probe if policy includes local probes. ALB HTTPS
   target checks remain encryption without certificate verification.
4. Add a versioned Lambda proxy deployment artifact and VPC configuration,
   distinct SG with egress only to private ALB 443, execution role, scoped log
   permissions, required Lambda VPC ENI permissions and a narrowly scoped
   `aws_lambda_permission` for the API execution ARN. This needs new IAM
   permissions and code; **neither is authorized by this assessment**. Use
   AWS-documented least privilege and verify VPC attachment prerequisites.
   Package a reviewed CA bundle and enforce TLS validation in code. Avoid
   logging authorization, cookies, OTPs, bodies and personal data.
5. Add `aws_api_gateway_rest_api`, proxy resource `/{proxy+}` plus root
   method, `AWS_PROXY` Lambda integrations, deployment/stage and access logs,
   route/method restrictions, throttling and `aws_wafv2_web_acl_association`
   for that REST stage. Preserve default `execute-api` HTTPS. Define exact
   Amplify-origin CORS including preflight and error responses; application
   authorization and signed/idempotent Razorpay webhooks remain mandatory.
   Review WAF, authorizers and rate limits for webhook and browser behavior.
6. Prevent bypass: the current public ALB cannot be made internal by changing
   its SG alone. In a separately reviewed cutover, detach the ECS target
   group from the public listener/service and remove or tightly close public
   ingress and HTTP listeners. Confirm no task route remains through it.
   ALB scheme replacement is disruptive; stage the new private ALB alongside
   the old one instead of silently replacing a stateful resource. Any
   frontend API configuration switch is separately approved and must not
   route customers to an unverified endpoint.
7. Update outputs, alarms, deployment checks, IAM and offline mock tests for
   the new resources only in a future implementation PR. Review a saved
   Terraform plan for creates, replacements, deletions, security groups,
   certificate references and task changes, especially RDS, ECR, networking
   and the public ALB. Stop on unexpected changes. No apply, plan against
   AWS, provision, DNS write, secret creation or IAM expansion was performed
   for this assessment.

The proxy must faithfully handle methods, path, query parameters, binary
payloads, request/response headers, multiple `Set-Cookie` headers, status
codes, timeouts and errors. API Gateway proxy event transformations can lose
original ordering or change representation; test raw webhook signature
verification rather than assuming byte preservation. Never auto-retry
non-idempotent mutations. HTTP API and Lambda have different payload limits:
AWS documents 10 MB for HTTP APIs and 6 MB synchronous Lambda invocation
request/response; REST API limits, base64/event envelope overhead, integration
timeout and concrete route sizes must be checked separately. Do not assume
streaming, large uploads, WebSockets or long-running requests work through
this proxy. Lambda concurrency, cold starts, VPC ENI lifecycle and ALB target
health add failure modes.

## Rollback, cost, and acceptance tests

**Rollback:** Before any future deployment, retain the previous known-good
*policy-compliant* frontend/API configuration and immutable proxy and task
versions. On failure, stop traffic/cutover, restore those versions and
configuration, and roll back new resources in dependency order after approval.
The existing HTTP ALB and blocked CloudFront experiment are **not** acceptable
rollback endpoints; if there is no compliant previous API, fail closed and
keep the API unavailable. Preserve database/state and do not destroy shared
resources. Certificate rotation must permit overlapping CA trust with a
tested rollback and expiry monitoring. Global edge propagation and DNS/client
cache behavior must be considered if a future design changes the edge.

**Cost:** Estimate Mumbai regional REST API requests/data transfer, WAF
ACL/rules/requests, Lambda invocations/duration/provisioned concurrency if
used, CloudWatch logs, private ALB hourly/LCUs, task CPU/memory, NAT/data
transfer and PKI issuance/renewal, alongside existing resources. A parallel
ALB during migration costs extra. Private CA has separate charges if selected;
imported-cert operations also have operational cost. Obtain current AWS
Pricing Calculator estimates with actual request counts, sizes, latency and
duration; 50,000 visits is not a request or cost estimate. Compare HTTP API
plus VPC Link and CloudFront plus ALB only if their certificate constraints
are solved. No price quote is asserted.

**Exact tests, only after separate authorization and provisioning:**

* Offline: Terraform negative test `enable_dev_api_cloudfront=true` must fail;
  test default-off, internal scheme, no public CIDRs, port 443-only origin,
  HTTPS target/health checks, preserved zero-task precondition, no key material
  in plan/state, and prohibited HTTP origins. Test proxy TLS with a local
  test CA: correct SAN/chain succeeds; wrong SAN, untrusted root, expired
  leaf, missing intermediate, protocol downgrade and HTTP fallback all fail.
* In an isolated approved synthetic environment, first inspect ACM SAN/expiry,
  listener and SGs read-only. From an approved VPC test client, connect to the
  private ALB DNS on 443 with SNI and hostname verification set to the
  synthetic SAN and only the intended CA trusted. Verify a successful chain,
  then repeat with wrong hostname and wrong CA and require failures; never use
  an insecure verification bypass. Verify expiry/rotation and fail-closed
  behavior with separate test certificates. Do not perform negative tests by
  altering a live listener.
* Against the AWS-provided API HTTPS endpoint with synthetic data only: check
  viewer certificate/hostname and HTTP rejection, root and proxy routes,
  exact CORS/preflight, authentication/authorization, methods, repeated
  query/cookie headers, binary payloads, response cookies, error mapping and
  maximum supported sizes. Validate webhook signature over known raw bytes,
  duplicates/idempotency and no automatic unsafe retries. Confirm the proxy
  fails closed on upstream TLS errors and no token/body is logged.
* Verify private-origin reachability only from the proxy SG; test denial from
  an unrelated SG and public network, no public ALB bypass, HTTPS target
  health and absence of HTTP origin paths. Independently document that ALB
  does not verify task certificates. Test target loss, Lambda concurrency,
  timeouts, WAF behavior, alarms, version rollback and recovery. No real
  customer, payment or production data until separate launch approval.

None of these integration tests was run: the required endpoint and private
TLS origin do not exist in the inspected region, and creation or modification
is out of scope. AWS inventory is not an end-to-end TLS test.

For the approved VPC-client test, substitute the actual private ALB DNS and
local public CA bundle in these examples; the synthetic SAN must equal the
certificate SAN. No private keys are required:

```sh
printf '' | openssl s_client -connect PRIVATE_ALB_DNS:443 -servername origin.veroha.invalid -verify_hostname origin.veroha.invalid -CAfile TRUSTED_CA.pem -verify_return_error
printf '' | openssl s_client -connect PRIVATE_ALB_DNS:443 -servername origin.veroha.invalid -verify_hostname wrong.veroha.invalid -CAfile TRUSTED_CA.pem -verify_return_error
printf '' | openssl s_client -connect PRIVATE_ALB_DNS:443 -servername origin.veroha.invalid -verify_hostname origin.veroha.invalid -CAfile UNRELATED_CA.pem -verify_return_error
```

The first must exit successfully; the second and third must fail verification.
These probes test the listener, not the proxy implementation or ALB-to-task
validation. Proxy negative tests must independently exercise its own trust
configuration.

## Primary sources

* [CloudFront origin HTTPS and certificate requirements](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-cloudfront-to-custom-origin.html);
  [VPC origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html).
* [HTTP API private integrations](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-private.html);
  [`serverNameToVerify` and SNI](https://docs.aws.amazon.com/apigatewayv2/latest/api-reference/apis-apiid-integrations-integrationid.html).
* [REST API Lambda proxy integration](https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html);
  [WAF with REST API](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-control-access-aws-waf.html);
  [Lambda VPC attachment and ENI permissions](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc.html).
* [ACM import prerequisites](https://docs.aws.amazon.com/acm/latest/userguide/import-certificate-prerequisites.html);
  [imported certificate renewal](https://docs.aws.amazon.com/acm/latest/userguide/import-certificate.html);
  [ALB HTTPS certificates](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/https-listener-certificates.html);
  [ALB target TLS and validation](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html).
* [HTTP API quotas](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html);
  [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html);
  [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/);
  [Lambda pricing](https://aws.amazon.com/lambda/pricing/);
  [ALB pricing](https://aws.amazon.com/elasticloadbalancing/pricing/);
  [Private CA pricing](https://aws.amazon.com/private-ca/pricing/).
