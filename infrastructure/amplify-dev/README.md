# Amplify DEV branch

This separate Terraform root manages only the `dev` branch of the existing
manual Amplify app. It does not manage or change the app, its production
branch, custom domains or DNS. The branch has auto-build disabled and
requires an explicit manual deployment. Deletion is protected in Terraform.
Its state uses the existing encrypted DEV state bucket under the separate key
`veroha/amplify-dev/terraform.tfstate`; do not use the backend foundation key.

The AWS-assigned branch URL needs no domain registration or Route 53 hosted
zone. Amplify storage and delivery may incur charges beyond any available
free-tier credits. This is a public DEV site: never deploy customer data,
secrets or test-only API endpoints.

Validate without AWS credentials:

```sh
terraform -chdir=infrastructure/amplify-dev init -backend=false -input=false -lockfile=readonly
terraform -chdir=infrastructure/amplify-dev validate
terraform -chdir=infrastructure/amplify-dev test
```

Before provisioning, verify the AWS account, the existing app and branch
inventory, the separate backend key and a reviewed plan. A short-lived
least-privilege role is preferred; temporary root use was explicitly
authorized by the owner for this critical delivery and is not the steady
state. The existing app remains manually managed outside Terraform.
