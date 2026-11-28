provider "aws" {
  region              = "ap-south-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = merge(var.additional_tags, {
      Project     = "VEROHA"
      Environment = var.environment
      ManagedBy   = "Terraform"
    })
  }
}

# Deliberately no AWS resources. Add services only with a reviewed design,
# cost estimate, security controls, recovery plan, and approval.
