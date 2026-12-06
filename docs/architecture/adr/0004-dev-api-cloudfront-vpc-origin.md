# ADR 0004: Optional DEV API CloudFront VPC Origin

- **Status:** Repository preparation only; provisioning and use require approval
- **Date:** 2026-12-06
- **Scope:** DEV API only; amends ADR 0003's CloudFront deferral for this experiment

## Decision

Evaluate an opt-in, default-off API-only CloudFront distribution to obtain an
AWS-provided `cloudfront.net` HTTPS endpoint without a custom domain or public
HTTP API listener. A separate internal ALB in private subnets is a VPC origin;
its ingress accepts only the AWS-managed CloudFront VPC-origin security group.
The existing public ALB and zero-task gate remain in place. A separate target
group and ECS load-balancer attachment are necessary because target groups
cannot be shared by ALBs. An additional task security group permits the new
ALB without mixing inline and separate rules on the existing task group.
No deployment or task startup is authorized.

CloudFront terminates viewer TLS. CloudFront-to-ALB and ALB-to-task HTTP are
unencrypted even though private: **not approved for customer, authentication,
payment or other sensitive traffic** without explicit security review and
approval. The default certificate does not provide a custom hostname. Evaluate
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
prior ingress remain **provisioning blockers** until independently verified;
offline mocks cannot establish these service behaviors. Any DEV verification
that writes to AWS requires separate human approval. Do not substitute broader
CIDR ingress if verification fails.
Confirm supported AZs, available private IPv4 capacity, VPC internet gateway,
service-linked role prerequisites, quotas, default NACL return traffic and
regional support before provisioning. Review the plan for unintended changes.
The managed SG must not be edited. VPC origins do not support gRPC or
origin-facing Lambda@Edge triggers; inbound NACL rules are not evaluated.

AWS references: [VPC origins](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html),
[managed origin request policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html),
[managed cache policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html).
