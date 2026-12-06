# ADR 0004: Optional DEV API CloudFront VPC Origin

- **Status:** Superseded as an activation option; historical repository preparation is blocked
- **Date:** 2026-12-06
- **Scope:** DEV API only; amends ADR 0003's CloudFront deferral for this experiment

## Decision

**2026-12-06 clarification:** HTTP origins are prohibited in every environment,
including synthetic DEV tests. The earlier synthetic DEV exception is
explicitly rejected: no exception is currently authorized for this HTTP
origin. `enable_dev_api_cloudfront` defaults to `false` and
its Terraform variable validation rejects `true`. Do not remove or bypass that
gate. The code below is historical preparation, not an available path.
Any replacement requires a separately reviewed TLS design and ADR. See
[AWS-provided endpoint and origin TLS assessment](../aws-endpoint-origin-tls-assessment.md).

The original proposal was to evaluate an opt-in API-only CloudFront
distribution to obtain an AWS-provided `cloudfront.net` HTTPS endpoint without
a custom domain or public HTTP API listener. A separate internal ALB in private
subnets is a VPC origin;
its ingress accepts only the AWS-managed CloudFront VPC-origin security group.
The existing public ALB and zero-task gate remain in place. A separate target
group and ECS load-balancer attachment are necessary because target groups
cannot be shared by ALBs. An additional task security group permits the new
ALB without mixing inline and separate rules on the existing task group.
No deployment or task startup is authorized.

CloudFront terminates viewer TLS. CloudFront-to-ALB and ALB-to-task HTTP are
unencrypted even though private and prohibited for all traffic, including DEV.
The default certificate does not provide a custom hostname. Evaluate
end-to-end TLS, WAF, abuse controls, logging/privacy, readiness, CORS and
rollback before any real traffic. The separate CloudFront distribution for the
Amplify frontend remains deferred; this decision does not change it.

AWS-managed CachingDisabled and AllViewerExceptHostHeader policies disable
normal caching and forward viewer headers (including Authorization and CORS
preflight), cookies and query strings, except Host. Forwarding all cookies and
headers is broader than an application-specific allowlist and requires privacy
review. Error caching minimum TTLs are zero; origin cache headers and actual
behavior require validation. HTTPS-only rejects HTTP requests rather than
redirecting potentially sensitive requests. CloudFront and the additional ALB
incur request, transfer and ALB hourly/capacity charges even at low traffic.

## Verification and prerequisites

AWS creates the VPC-origin managed SG after VPC-origin creation; Terraform
looks it up in the same VPC and fails closed on zero or multiple matches.
The exact AWS-created name, lookup timing and VPC-origin creation without
prior ingress remain unverified; offline mocks cannot establish these service
behaviors. Their verification would not authorize this prohibited HTTP-origin
configuration. Do not substitute broader CIDR ingress.
Confirm supported AZs, available private IPv4 capacity, VPC internet gateway,
service-linked role prerequisites, quotas, default NACL return traffic and
regional support before provisioning. Review the plan for unintended changes.
The managed SG must not be edited. VPC origins do not support gRPC or
origin-facing Lambda@Edge triggers; inbound NACL rules are not evaluated.

AWS references: [VPC origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html),
[managed origin request policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html),
[managed cache policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html).

## Assessment: API Gateway HTTP API, CloudFront VPC origin, and direct ALB

**Assessment date:** 2026-12-06. This is an architecture comparison, not
authorization to provision or change AWS resources.

### Recommendation

Do not enable the optional CloudFront path or send real customer/admin traffic
through either candidate yet. With no owned hostname at all, neither an
internet-facing ALB nor either proxy-to-private-ALB design establishes
verified TLS on every hop. An AWS-assigned viewer hostname solves only the
viewer-to-edge TLS leg. Treat HTTP from the edge to the ALB and HTTP from the
ALB to the ECS task as unencrypted, even when the network path is private.

For a future API-specific edge, prefer evaluating **API Gateway HTTP API with
a VPC Link** over adding CloudFront solely to obtain a `cloudfront.net`
hostname. First evaluate whether the Link can safely use the existing ALB
listener; that could avoid a second ALB. The current ALB is internet-facing
and its security group permits public ingress, so this reuse is not approved
as-is: verify the supported listener/scheme and restrict ingress to the VPC
Link security group before considering it. If that cannot be done safely, a
private ALB and its additional target group/task attachment are required.
HTTP API provides API routes, proxy integration,
JWT/Lambda authorization options and managed CORS; its default
`execute-api` hostname supplies viewer HTTPS without a client-facing custom
domain. This is only a conditional preference: private integrations default
to HTTP, and using HTTPS requires an origin certificate that API Gateway can
verify, with a matching `serverNameToVerify`. A separately owned hostname and
trusted certificate for the origin may therefore still be required even if
clients continue to use the AWS `execute-api` URL. Confirm the trusted CA
requirements and certificate/hostname behavior before selecting that design.
The listener-to-task hop also needs its own TLS treatment if the requirement
is encryption all the way to the application. An ALB HTTPS target group
encrypts that hop but does not validate target certificates; it therefore
does not by itself establish authenticated, hostname-verified TLS to tasks.

Keep the existing CloudFront VPC-origin Terraform as a disabled DEV
experiment, not the recommended production API edge. It already obtains an
AWS-managed `cloudfront.net` viewer certificate and limits the private ALB
security-group ingress to the CloudFront VPC-origin managed security group,
but adds a distribution and a second ALB and has no API-native authorizer.
Its current origin protocol is explicitly HTTP. If a custom domain and
matching certificates are acceptable, revisit the simpler baseline of one
ALB with HTTPS and a domain-validated ACM certificate; do not choose public
HTTP as a substitute for TLS.

### Comparison

| Option | TLS and hostname | API behavior and exposure | Cost and operational shape |
|---|---|---|---|
| Direct public ALB | The ALB's AWS DNS name is not an AWS-provided ALB TLS certificate. An HTTPS listener needs a deployed X.509 certificate whose domain matches the hostname clients request. Without a domain/certificate, direct HTTPS has no verified matching certificate; direct HTTP is not an acceptable customer API. | Fewest components and no proxy path. The current DEV ALB is public; Terraform exposes HTTP/HTTPS ingress, but without a certificate its HTTP listener allows only `/health` and returns 503 for other paths. Exposing a public ALB behind another edge also leaves a bypass path unless that ALB is made private or its ingress is explicitly restricted. | No additional edge service, but ALB hourly/capacity charges remain. Simplest Terraform only when an owned hostname and certificate are available. |
| API Gateway HTTP API + VPC Link | The default `execute-api` URL provides managed viewer HTTPS without a custom client hostname. Private integration is HTTP by default. For HTTPS, configure `tlsConfig`; API Gateway uses `serverNameToVerify` to verify the integration certificate hostname and sends it as SNI. Do not assume the ALB AWS DNS name can be covered by an owned certificate. | Use an HTTP proxy integration to the ALB listener, normally with an `ANY /{proxy+}` route plus any required root route. Proxy requests carry the API request body, query and headers subject to API Gateway's documented transformations/limits; allow the methods the application needs. API Gateway can enforce JWT (including Cognito-compatible JWT issuer/audience) or Lambda authorization. Configured CORS handles preflight and API Gateway ignores backend CORS headers, so configure exact storefront origins, allowed methods/headers and credentials intentionally. The API endpoint is public; the VPC Link only makes its integration path private. Reusing the internet-facing ALB avoids a second ALB only if its listener/scheme is supported and its public security-group ingress is removed/restricted to the Link. Otherwise use a private ALB. | API calls and data transfer are metered; price the VPC Link/network, ALB, logs and any WAF separately for `ap-south-1`. Adds HTTP API, routes/stage, integration, authorizer/CORS/logging and VPC Link ENIs. A private ALB, target group and task attachment are additional if the current ALB cannot safely be reused. VPC Link v2 subnets and security groups are immutable after creation and the link becomes `INACTIVE` after 60 idle days. Terraform rollback must retain a tested prior endpoint while frontend configuration is switched back. |
| CloudFront VPC origin + private ALB (current opt-in Terraform) | The default `cloudfront.net` hostname provides managed viewer HTTPS. The configured origin protocol is HTTP. If changed to HTTPS, CloudFront requires an origin certificate and verifies it against the origin hostname; the current origin hostname is the AWS ALB DNS name, so a matching, trusted certificate must be solved before claiming TLS. | CloudFront can forward `GET`, `HEAD`, `OPTIONS`, `PUT`, `PATCH`, `POST` and `DELETE` when configured for all methods. It forwards request bodies for supported methods. Authorization, CORS headers, cookies and query strings must be forwarded deliberately. The current `AllViewerExceptHostHeader` policy forwards all viewer headers/cookies/query strings (except `Host`), which is broader than an API allowlist; `CachingDisabled` and zero error-cache TTLs avoid caching API/error responses. Authentication remains an application concern; CloudFront does not provide API Gateway's JWT route authorizer. A public ALB left in place can bypass CloudFront unless separately restricted. | CloudFront request/data-transfer charges plus the additional private ALB hourly/capacity charges; the existing public ALB remains unless the topology is deliberately changed. Adds a distribution, VPC origin, origin security group/lookup, second target group/listener and ECS attachment. Global distribution deployment/rollback is not immediate; keep the prior endpoint available and validate the switched frontend before removing it. |

The existing Terraform already uses separate ALB target groups because a
target group cannot be shared between ALBs, and attaches the additional group
to the ECS service. API Gateway VPC Link would also require its own private
integration path and security-group rules; it does not make the current public
ALB private automatically. Either design must prevent an unintended direct
public-ALB bypass before launch. The public ALB and ECS zero-task gate are
not to be changed as part of this assessment.

Cost comparison is directional only. The launch planning assumption of
approximately 50,000 monthly visits/hits does not define API requests, bytes,
cache behavior or ALB capacity. Estimate from measured API request counts and
transfer, then use the AWS Pricing Calculator for `ap-south-1`; no price quote
or AWS state inspection was performed for this assessment.

### Unencrypted-origin risk and approval gate

For the current CloudFront configuration, the client-to-CloudFront leg is
HTTPS, but CloudFront-to-private-ALB is HTTP on port 80 and private-ALB-to-ECS
is HTTP on port 3000. A VPC Link integration left at its default likewise
uses HTTP from API Gateway to the private ALB; the current ALB target group
uses HTTP from ALB to ECS. Private addressing, security groups, or an AWS
service-managed VPC path restrict reachability but do **not** encrypt or
authenticate these HTTP connections. A party or compromised component able
to observe or alter traffic on either origin leg could read or tamper with
request/response bodies and headers, including bearer/session tokens,
authentication/OTP data, personal addresses, cart/order data and payment
workflow details. HTTPS at the viewer edge does not protect these origin
legs.

**Gate:** The former synthetic DEV HTTP-origin exception is superseded and
revoked; HTTP origins are prohibited even in DEV. Variable validation blocks
the current CloudFront experiment. Before any replacement path is used, require a reviewed
TLS design for both hops, successful certificate-chain/hostname and protocol
tests, private-origin reachability controls, application auth, CORS, logging
and abuse/WAF review, and explicit approval appropriate to the environment.
ALB target TLS does not itself meet a requirement for certificate and hostname
validation on that hop. Do not treat successful
HTTPS from a browser to CloudFront or API Gateway as proof of origin TLS.

### Evidence (AWS documentation)

- [Create private integrations for HTTP APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-private.html):
  private integration traffic defaults to HTTP; configure `tlsConfig` for
  HTTPS.
- [API Gateway HTTP API integration API reference](https://docs.aws.amazon.com/apigatewayv2/latest/api-reference/apis-apiid-integrations-integrationid.html):
  `serverNameToVerify` verifies the integration certificate hostname and is
  sent in TLS SNI.
- [Set up VPC links V2](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vpc-links.html):
  links are private integration paths, have immutable subnets/security groups,
  and become inactive after 60 days without traffic.
- [Configure CORS for HTTP APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-cors.html):
  API Gateway answers preflight when CORS is configured and ignores CORS
  headers returned by the backend integration.
- [Use HTTPS between CloudFront and a custom origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-cloudfront-to-custom-origin.html):
  HTTPS origin protocol and an origin SSL/TLS certificate are required; the
  certificate must chain to a Mozilla-trusted CA and include the origin
  domain (or the forwarded `Host`). Self-signed certificates are not accepted.
- [CloudFront request/response behavior for custom origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html):
  documents the supported forwarded methods and origin request behavior.
- [ALB SSL certificates](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/https-listener-certificates.html):
  a secure listener requires an X.509 certificate and its domain must match
  the client-requested hostname.
- [ALB target groups](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html):
  ALB HTTPS target connections do not validate the target certificates.
- [CloudFront viewer HTTPS](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https.html):
  CloudFront supplies the certificate for its assigned distribution hostname;
  HTTPS to viewers is distinct from HTTPS to origins.
- [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/) and
  [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/): use current
  regional request/data-transfer pricing and a calculator estimate; do not
  infer a monthly bill from visit counts alone.
