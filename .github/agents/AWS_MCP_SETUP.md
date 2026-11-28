# VEROHA AWS MCP and Permissions

## Principle
Agents should use the actual MCP servers configured in your GitHub Copilot/IDE environment. Do not hard-code assumed MCP tool names.

GitHub's current custom-agent configuration supports scoped tools and MCP server configuration. Tool names can be aliases such as `read`, `edit`, `search`, `execute`, `agent`, and can also reference MCP tools by server/tool namespace.

## Recommended separation

### Orchestrator
Read/search/plan/delegate. Avoid direct unrestricted production write permissions.

### DevOps
AWS/IaC/CI/CD permissions for non-production. Production-changing permissions should be protected by a release approval boundary.

### QA
Repository read/edit/execute and Playwright where configured. No production mutation.

### Security
Read/search/execute plus approved security tooling. No destructive production mutation.

### Release Manager
Read/execute for release validation; production deployment capability should still be controlled by the CI/CD approval mechanism.

## AWS permissions
Prefer:
- GitHub Actions OIDC / short-lived credentials
- IAM roles
- least privilege
- separate dev/uat/prod roles/accounts where feasible
- CloudTrail auditing.

Never:
- store AWS access keys in Git
- grant AdministratorAccess for convenience
- give every agent production write access.

## Initial AWS services
Route 53, Amplify, WAF, ALB, ECS/Fargate, ECR, RDS, S3, Cognito, CloudWatch, CloudTrail, Secrets Manager, IAM.

Optional: SQS, SES.

Deferred: API Gateway, separate CloudFront for Amplify frontend, Redis/Valkey, customer-managed KMS.

## Important
AWS-managed encryption remains enabled. The initial architecture simply does not require VEROHA to operate its own customer-managed KMS key.
