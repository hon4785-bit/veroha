terraform {
  required_version = ">= 1.10.5, < 2.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "= 5.83.1"
    }
  }

  backend "s3" {}
}

variable "aws_account_id" {
  description = "AWS account verified before provisioning."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account ID."
  }
}

variable "amplify_app_id" {
  description = "Existing manually deployed VEROHA Amplify app ID."
  type        = string

  validation {
    condition     = can(regex("^d[a-z0-9]{1,19}$", var.amplify_app_id))
    error_message = "amplify_app_id must be a valid Amplify app ID."
  }
}

provider "aws" {
  region              = "ap-south-1"
  allowed_account_ids = [var.aws_account_id]
}

resource "aws_amplify_branch" "dev" {
  app_id            = var.amplify_app_id
  branch_name       = "dev"
  stage             = "DEVELOPMENT"
  enable_auto_build = false

  tags = {
    Project     = "VEROHA"
    Environment = "dev"
    ManagedBy   = "Terraform"
  }

  lifecycle {
    prevent_destroy = true
  }
}
