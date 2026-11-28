terraform {
  required_version = ">= 1.10.5, < 2.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "= 5.83.1"
    }
  }

  # No backend is provisioned here. Initialization requires explicit
  # environment-specific backend configuration.
  backend "s3" {}
}
