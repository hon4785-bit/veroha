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

data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  name_prefix            = "veroha-${var.environment}"
  backend_repository_url = "${var.aws_account_id}.dkr.ecr.ap-south-1.amazonaws.com/veroha-${var.environment}-backend"
  azs                    = slice(data.aws_availability_zones.available.names, 0, 2)

  public_subnets = {
    for index, az in local.azs : az => {
      cidr = cidrsubnet(var.vpc_cidr, 8, index)
      az   = az
    }
  }

  application_subnets = {
    for index, az in local.azs : az => {
      # /20 allocations 8 and 9 are within the /16's valid /20 range (0-15)
      # and do not overlap the public /24s or database /24s.
      cidr = cidrsubnet(var.vpc_cidr, 4, index + 8)
      az   = az
    }
  }

  database_subnets = {
    for index, az in local.azs : az => {
      cidr = cidrsubnet(var.vpc_cidr, 8, index + 48)
      az   = az
    }
  }
}
