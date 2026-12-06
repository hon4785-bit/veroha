# AWS-provided endpoints and verified origin TLS

**Assessment:** 2026-12-06. Design exploration only; deployment and customer
traffic remain gated on verification and approval. ADR 0004's synthetic DEV HTTP-origin exception is
superseded. HTTP origins are prohibited, including in DEV. The Terraform
variable validation now rejects `enable_dev_api_cloudfront = true`; retain it.
This assessment does not approve API Gateway, Lambda, new permissions, PKI,
or a change to the locked architecture. Those require a new ADR and reviews.

## Previously recorded environment observations

The following inventory and repository observations were recorded by the
prior assessment; they were **not** re-inventoried or re-tested for this
documentation review. Treat the AWS resource inventory as point-in-time
evidence, not a current-state assertion.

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

## Expanded endpoint and origin options

**Evidence status (2026-12-06):** AWS documentation and service/pricing
references linked below were read for this review. No AWS account inventory,
Terraform plan/apply, resource creation, live endpoint call, certificate
validation, AWS Support inquiry, or integration test was performed. A
documented feature is not evidence that the feature is configured or
interoperates in this account. Statements about unconfigured certificate
trust are explicitly identified as unknown rather than inferred.

| Design | Request flow, hostname and trust | Mumbai and constraints | Terraform / operations / cost | Finding |
|---|---|---|---|---|
| **HTTP API + VPC Link v2 + private ALB** | Browser → HTTPS `execute-api` regional API hostname → HTTP API VPC Link → **HTTPS** private ALB → ECS. The API Gateway AWS hostname is the public client TLS identity; the ALB listener uses a distinct origin certificate. AWS documents that private integration defaults to HTTP and TLS can be enabled with `tlsConfig`; `serverNameToVerify` is sent as SNI and used for certificate-hostname verification. | API Gateway regional endpoints include `ap-south-1`. HTTP API VPC Link private integrations support ALB and NLB. The API Gateway reference exposes `serverNameToVerify`, but no customer-configurable CA bundle/trust-store field is documented there. **Whether this integration accepts a private-CA-issued ALB certificate is unresolved**; do not infer acceptance or rejection. A public certificate for a controlled non-AWS hostname would avoid that trust uncertainty, but conflicts with the no-custom-domain constraint. HTTP API direct WAF association is not documented as supported; do not assume REST API WAF support applies to HTTP APIs. | Terraform would add `aws_apigatewayv2_api`, `aws_apigatewayv2_vpc_link`, `aws_apigatewayv2_integration`, routes/stage/logs and SG rules; VPC Link lifecycle, stage-path mapping, timeouts/quotas and CORS need design. API Gateway request pricing and data transfer apply; confirm the current VPC Link meter for selected type/region. | **Best architectural fit if—and only if—AWS confirms private-CA trust behavior and an authorized Mumbai test proves strict chain and hostname validation.** Not integration-tested. Do not configure HTTP as a workaround. |
| **API Gateway → Lambda proxy → VPC Lattice HTTPS service → private backend** | Browser → AWS-hosted API HTTPS endpoint → Lambda proxy → HTTPS to the Lattice-generated service DNS name from Lambda in a VPC connected to the Lattice service network → Lattice HTTPS listener → target. Lattice documents an AWS-provisioned/managed certificate for the generated FQDN. | VPC Lattice, API Gateway and Lambda regional control planes have Mumbai endpoints. API Gateway's documented direct VPC Link targets are ALB, NLB or Cloud Map—not VPC Lattice. Lambda proxying to the Lattice endpoint is the documented-composition candidate, not an integration tested here. Lattice-to-target HTTPS encrypts but does **not** validate target certificates. | Add Lattice service/listener/target group/service network and associations, auth policy, target SG rules, and a VPC-attached Lambda proxy plus API integration/permissions. VPC Lattice meters service hours, processed GB and HTTP requests (per its pricing page); Lambda/API Gateway, backend and logging costs are additional. | **Promising way to obtain an AWS-managed HTTPS identity for the Lambda-to-private-origin hop without custom domain or private CA. Not end-to-end verified TLS.** |
| **CloudFront VPC origin + private ALB** | Browser → HTTPS CloudFront AWS hostname → CloudFront VPC origin → private ALB → ECS. CloudFront VPC origins support private ALBs and use a CloudFront-managed private connection. HTTPS origin TLS still requires the origin certificate to be trusted and its name to match the configured origin domain (or forwarded `Host`, if used). | AWS lists Mumbai (`ap-south-1`) for VPC origins. The ALB-generated `amazonaws.com` name is not a customer-controlled certificate identity. CloudFront origin TLS documentation requires trusted-CA certificates; no supported private-CA trust injection for this origin path was found. Do not assume a self-signed/private CA certificate is trusted or that an AWS-owned DNS name can be publicly certified. CloudFront VPC origins explicitly disallow **NLB TLS listeners** (an ALB is supported). This adds a separate CloudFront distribution, explicitly deferred for v1. | Terraform would add `aws_cloudfront_vpc_origin`, `aws_cloudfront_distribution` and the origin SG rule/policies; allow for origin provisioning/propagation and edge behavior. Costs include CloudFront requests/data transfer and any WAF, plus ALB, ECS and applicable regional transfer. No price estimate was calculated. | **No-go under current hostname/trust constraints.** VPC-origin regional support is confirmed; certificate feasibility is not. |
| **Regional REST API + Lambda proxy + private ALB** | Browser → HTTPS REST API `execute-api` hostname → API Gateway Lambda proxy service integration → VPC-attached Lambda → HTTPS private ALB → ECS. API Gateway invokes Lambda as an AWS service integration, not an HTTP origin. Lambda code can pin a private CA and explicitly verify an internal certificate SAN while connecting to the ALB DNS name. | API Gateway is available in Mumbai. REST API stages can be associated with WAF. This adds a code proxy and changes the direct trust path: documentation does not establish a configurable TLS certificate/hostname check for the API Gateway-to-Lambda AWS service invocation. Lambda-to-ALB private-CA TLS is implementable in application code but was not tested. Private PKI is a prerequisite absent another valid, trusted origin identity. | Add REST API resources/methods/integrations, Lambda package, VPC attachment/ENI permissions, execution role, API invoke permission, WAF association, logs, alarms and CA bundle rotation. Terraform API resources include `aws_api_gateway_rest_api`, methods/integrations, deployment/stage and WAF association. REST API request/data charges, Lambda invocation/duration, WAF, logs, ALB and VPC networking costs apply. Proxy semantics, payload and timeout limits require implementation tests. | **Technically conditional, but not a transparent replacement.** It does not satisfy a requirement to verify TLS on every service-to-service hop merely by using API Gateway. Existing assessment's conditional alternative remains unapproved. |
| **Lambda Function URL proxy + private ALB** | Browser → HTTPS generated Lambda Function URL hostname → Lambda proxy in VPC → HTTPS private ALB → ECS. The URL is an AWS-provided endpoint; Lambda can perform explicit private-CA chain and hostname verification to the ALB. | AWS documentation says Function URLs are accessible through the **public internet only**; attaching the function to a VPC does not make the URL private. URL auth choices are `AWS_IAM` and `NONE`: IAM-signed browser requests are an integration burden; `NONE` means public invocation and requires application authentication/authorization. AWS says Function URLs are not available in all Regions and points to its regional feature catalog; **Mumbai availability was not confirmed in this review**. No API Gateway protections are gained automatically. | Add `aws_lambda_function_url`, Lambda deployment/VPC, IAM, resource policy, CORS, logs/alarms and CA bundle lifecycle. Cost is Lambda requests/duration and transfer, plus ALB, VPC networking and observability; check the current Lambda pricing page, including response-stream processed-byte charges if streaming is chosen. A custom proxy must preserve webhook bytes/headers and avoid unsafe retries. | **Possible public AWS-hostname front door only with a proxy and private PKI.** Not a private API endpoint, and no integration was tested. |
| **App Runner** | Browser → HTTPS generated App Runner service domain → App Runner service; optionally, service code can call a private ALB through its outbound VPC connector. If App Runner replaces NestJS runtime, this does not retain ECS Fargate. If used as a proxy to ECS, it adds another application hop. | AWS lists an App Runner regional endpoint in Mumbai, but its current documentation states App Runner is **no longer open to new customers**; existing customers may continue using it. Account eligibility was not checked. Its documented VPC connector configures **outgoing** traffic to VPC resources; it is not evidence that inbound traffic to the public service URL becomes private. A private VPC ingress path is not a public browser endpoint. | Requires a runtime/release/observability decision and App Runner service/IAM/networking IaC; outbound VPC connector adds startup and networking considerations. Pricing uses compute and request meters per current App Runner pricing; private ALB and transfer are additional. | **Do not select unless AWS confirms this account is an existing App Runner customer and the owner accepts a public managed-runtime endpoint or runtime replacement.** Not aligned with private ECS as backend. |
| **NLB TLS termination or TCP pass-through** | With TLS listener: API/NLB HTTPS endpoint → NLB terminates TLS → targets. With TCP: an upstream TLS client can connect to a TCP listener and the encrypted stream passes through to a TLS-speaking target. As a private API Gateway integration, VPC Link can target NLB; as CloudFront VPC origin, an NLB TLS listener is expressly unsupported, while TCP pass-through does not remove CloudFront origin certificate requirements. | NLB TLS termination requires a server certificate, so its AWS DNS hostname alone does not solve the certificate-name/trust issue. TCP pass-through means the **target**, not the NLB, presents the certificate; the upstream client still must trust it and verify its name. NLB TLS target groups also do not validate target certificates. It adds a load-balancer tier and does not resolve API Gateway's undocumented private-CA trust behavior. | Adds NLB, listeners/target groups, target TLS configuration and health checks, VPC Link if used, and new SG/routing/monitoring rules. Costs include NLB hours/NLCUs and any API Gateway/VPC Link/CloudFront charges. No price quote or NLB integration test was made. | **Not a trust workaround.** Use only if an independently justified network requirement calls for NLB. |
| **Direct public ALB HTTPS with AWS ALB DNS** | Browser → HTTPS `*.elb.amazonaws.com` → ALB → ECS. | The ALB HTTPS listener requires a configured certificate; its generated AWS DNS name is not itself a certificate. No customer-controlled matching certificate identity is available under the stated constraints. It also violates the private-ALB requirement. | Existing ALB changes/second ALB have listener, SG, certificate and cutover implications; ALB hours/LCUs remain. | **Does not meet the constraints.** |

### VPC Lattice generated-DNS HTTPS origin

**Documented AWS behavior:** An HTTPS listener can use the Lattice-generated
FQDN without a custom domain. AWS says it provisions and manages the TLS
certificate associated with that FQDN; the service API returns
`dnsEntry.domainName` as the service DNS name. HTTPS listeners terminate
TLS 1.2/1.3 at Lattice and use SNI. This is a material alternative to an ALB
AWS DNS name that has no matching customer-owned certificate. The Lattice
service DNS name is not a public-browser origin just because the API calls it
a public DNS name: AWS says a client must be in a VPC associated with the
service network or connected through a service-network VPC endpoint to make
requests.

```mermaid
flowchart LR
  B[Browser] -->|HTTPS AWS execute-api hostname| G[Regional API Gateway]
  G -->|Lambda service integration; not HTTP origin| L[VPC-attached Lambda proxy]
  L -->|HTTPS; generated Lattice DNS; managed listener certificate| V[VPC Lattice HTTPS listener]
  V -->|HTTPS target group; target certificate NOT validated| A[Private ALB HTTPS listener]
  A -->|HTTPS target group; target certificate NOT validated| E[ECS Fargate]
```

**API Gateway and Lambda reachability:** AWS documents HTTP API VPC Link
private integrations to ALB, NLB or AWS Cloud Map service discovery; it does
not document a VPC Lattice service as a direct VPC Link integration target.
Do not pass the Lattice DNS name as an assumed-supported direct integration
URI. A Lambda proxy is a distinct option: API Gateway invokes Lambda through
the AWS Lambda integration, and the Lambda function can be VPC-attached in
`ap-south-1`. To reach Lattice, associate that VPC with the Lattice service
network or connect it using a supported service-network VPC endpoint. The
Lambda must use the generated service DNS name, an HTTPS client with normal
certificate/hostname verification enabled, and suitable IAM/network
permissions. Lattice service auth can be `AWS_IAM` (requires an auth policy)
or `NONE`; prefer the narrow IAM policy and SigV4-signed Lambda request if
that fits the integration. API Gateway-to-Lambda is an AWS service
invocation, not an HTTP origin; AWS documentation reviewed here does not
establish a customer-configurable certificate/hostname check for that
service invocation. No routing, DNS resolution, certificate-chain, SigV4,
or Lambda-to-Lattice test was run. AWS documents that it manages the listener
certificate, but the cited guide does not spell out its trust-chain root;
verify it with the Lambda runtime's normal trust store in an approved test.
Do not disable verification if the test fails.

**TLS to targets is a separate boundary:** With an HTTPS Lattice listener and
an HTTPS target group, Lattice terminates client TLS and establishes another
TLS connection to the target, but AWS explicitly says it does **not** validate
the target certificate (expired/self-signed certificates can be accepted).
For a private ALB target, set Lattice-to-ALB to HTTPS to avoid cleartext; the
ALB must have a matching HTTPS listener. The ALB's HTTPS target group to ECS
also encrypts but does not validate ECS target certificates. For ECS task IP
targets directly, Lattice-to-task HTTPS has the same no-validation
limitation. Thus managed Lattice TLS can solve the hostname/certificate
identity for **Lambda → Lattice**, not Lattice → ALB/task, and cannot be
described as verified end-to-end TLS. If the requirement is only encrypted
private backend hops plus verified Lambda-to-Lattice TLS, this is a plausible
candidate subject to testing and an explicit acceptance of the Lattice and
ALB target trust boundaries.

VPC Lattice also supports TLS listeners that pass encrypted traffic through
without terminating it, but that path does **not** use the managed certificate
for the generated FQDN: AWS requires a custom domain name for TLS listeners,
uses that name as SNI, and says a service certificate supplied at creation is
not used. TLS listeners only forward to TCP target groups and limit auth
policies to anonymous principals. This conflicts with the no-custom-domain
and controlled-authentication requirements; it is not a workaround for
target-certificate validation here. A private-CA TLS passthrough design would
need separate review and would change the constraints.

**Mumbai, Terraform and operations:** AWS's service-endpoint references list
`vpc-lattice.ap-south-1.amazonaws.com`, `lambda.ap-south-1.amazonaws.com`,
and API Gateway's Mumbai endpoint. This verifies regional service API
endpoints, not that any resources exist or that the proposed integration has
been tested. Terraform would add `aws_vpclattice_service` without a
custom domain (to use generated DNS/managed cert), an HTTPS listener,
`aws_vpclattice_target_group` with `HTTPS` protocol, service network,
service-network/service and VPC associations, an auth policy, and narrowly
scoped target ingress. To preserve the ALB, register its internal listener as
an ALB target and use HTTPS; alternatively, use IP targets for ECS tasks and
remove the ALB from this route. Do not silently add an HTTP target group,
wide-open target SGs or an unapproved public bypass. A new VPC-attached
Lambda proxy introduces package, IAM/VPC ENI, logging, API integration,
timeouts, payload/webhook handling, alarms and rollback work. Lattice's
pricing page lists per-service hourly, processed-data and HTTP-request meters;
VPC associations and service-network endpoints are listed as no additional
cost. Add Lambda/API Gateway, ALB/ECS, logs and network transfer as applicable.
No Mumbai price quote or Terraform plan was generated.

**Assessment:** Unlike direct API Gateway VPC Link to ALB, the Lattice
generated-FQDN HTTPS listener is a viable *candidate* to avoid a custom
domain/private CA on Lambda-to-origin TLS. It still adds a new networking
service and proxy, is not a direct API Gateway integration, and does not
provide target-certificate verification. Owner approval and isolated
validation remain prerequisites.

### Origin-hop distinction and decision gate

“HTTPS endpoint” can describe only browser-to-edge TLS, or it can require
certificate-chain and hostname validation on every hop. These are different
requirements. AWS states that ALB HTTPS target groups encrypt traffic but do
**not** validate target certificates; AWS describes VPC packet-level
authentication for this connection instead. VPC Lattice likewise does not
validate target certificates for HTTPS target groups. Therefore, if the
policy means verified X.509 identity on every hop, both Lattice-to-target and
ALB-to-Fargate are blockers even when HTTPS is configured. If policy instead
requires strict certificate validation from the public edge to a managed
private origin and encryption (not certificate validation) on subsequent
private hops, the Lattice candidate may fit, but the unverified internal
boundaries must be explicitly accepted and must not be described as
end-to-end verified TLS.

**Smallest owner decision:** confirm (1) whether private ECS Fargate plus a
private ALB is mandatory, (2) whether the requirement is strict
certificate/hostname validation on every hop or only to the private
edge/origin, and (3) whether encrypted-but-unverified TLS on Lattice/ALB
target connections is an acceptable boundary. If verified TLS on every hop
is mandatory, no compliant Lattice HTTPS-listener design is established by
this review. If the owner accepts the documented target-verification limits,
authorize an isolated Lambda-to-Lattice test using the generated DNS name and
normal certificate verification, plus HTTPS-only target connections and
security-boundary validation. No such test was run. HTTP API VPC Link to ALB
remains an alternative only if AWS confirms and testing proves its private-CA
trust behavior. No custom domain, private CA, API Gateway, VPC Lattice,
CloudFront distribution or proxy is approved by this assessment.

### Pricing method and uncertainty

No monetary estimate is asserted. AWS pricing is region-, tier-, traffic-,
duration-, transfer- and configuration-dependent. 50,000 visits/hits per
month is not a count of API requests, bytes, payload-size billing units,
Lambda duration, WAF requests or load-balancer capacity units. Before a
decision, price a measured workload in AWS Pricing Calculator and current
Mumbai pricing tables. Include API request units/data transfer and VPC Link
charges if used; CloudFront requests/transfer and WAF if used; Lambda
requests/duration/logging; App Runner compute/request meters if eligible;
ALB/NLB hours and capacity units; NAT/VPC transfer; and private-CA
creation/operation/renewal if selected. Include overlap costs for a staged
cutover. The pricing pages are authoritative references, but this assessment
did not fetch a dated Mumbai quote or resolve every link-specific meter.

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

The following AWS sources were checked for this assessment; service behavior
above is limited to what these sources document. Pricing-page references are
meter sources, not a dated quote.

* [CloudFront origin HTTPS and certificate requirements](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-cloudfront-to-custom-origin.html);
  [VPC origins and supported regions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html).
* [HTTP API private integrations](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-private.html);
  [`serverNameToVerify` and SNI field (no trust-store field documented)](https://docs.aws.amazon.com/apigatewayv2/latest/api-reference/apis-apiid-integrations-integrationid.html);
  [HTTP API quotas](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html);
  [API Gateway regional service endpoints](https://docs.aws.amazon.com/general/latest/gr/apigateway.html).
* [REST API Lambda proxy integration](https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-lambda-proxy-integrations.html);
  [WAF with REST API](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-control-access-aws-waf.html);
  [Lambda VPC attachment and ENI permissions](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc.html).
* [VPC Lattice HTTPS listeners and managed generated-FQDN certificate](https://docs.aws.amazon.com/vpc-lattice/latest/ug/https-listeners.html);
  [VPC Lattice TLS passthrough limitations](https://docs.aws.amazon.com/vpc-lattice/latest/ug/tls-listeners.html);
  [VPC Lattice target protocols and explicit no-certificate-validation behavior](https://docs.aws.amazon.com/vpc-lattice/latest/ug/target-groups.html);
  [service-network client/VPC connectivity](https://docs.aws.amazon.com/vpc-lattice/latest/ug/service-networks.html);
  [service API fields, generated DNS and auth types](https://docs.aws.amazon.com/vpc-lattice/latest/APIReference/API_CreateService.html);
  [VPC Lattice regional API endpoints](https://docs.aws.amazon.com/general/latest/gr/vpc-lattice-service.html);
  [Lambda regional API endpoints](https://docs.aws.amazon.com/general/latest/gr/lambda-service.html);
  [VPC Lattice pricing meters](https://aws.amazon.com/vpc/lattice/pricing/).
* [Lambda Function URLs, public access and configuration](https://docs.aws.amazon.com/lambda/latest/dg/urls-configuration.html);
  [Function URL authentication](https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html);
  [AWS regional product/service availability](https://aws.amazon.com/about-aws/global-infrastructure/regional-product-services/).
* [App Runner outgoing VPC networking and availability notice](https://docs.aws.amazon.com/apprunner/latest/dg/network.html);
  [App Runner service creation/default domain](https://docs.aws.amazon.com/apprunner/latest/dg/manage-create.html);
  [App Runner regional endpoints](https://docs.aws.amazon.com/general/latest/gr/apprunner.html).
* [ACM import prerequisites](https://docs.aws.amazon.com/acm/latest/userguide/import-certificate-prerequisites.html);
  [imported certificate renewal](https://docs.aws.amazon.com/acm/latest/userguide/import-certificate.html);
  [ALB HTTPS certificates](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/https-listener-certificates.html);
  [ALB target TLS and validation](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html).
* [NLB listener protocols, TLS termination and TCP pass-through](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-listeners.html);
  [NLB target TLS and certificate validation](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-target-groups.html).
* [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/);
  [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/);
  [App Runner pricing](https://aws.amazon.com/apprunner/pricing/);
  [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html);
  [Lambda pricing](https://aws.amazon.com/lambda/pricing/);
  [ALB pricing](https://aws.amazon.com/elasticloadbalancing/pricing/);
  [NLB pricing](https://aws.amazon.com/elasticloadbalancing/pricing/);
  [VPC pricing](https://aws.amazon.com/vpc/pricing/);
  [Private CA pricing](https://aws.amazon.com/private-ca/pricing/).
