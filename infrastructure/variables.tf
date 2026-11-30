variable "environment" {
  description = "This root currently provisions the isolated DEV foundation only."
  type        = string

  validation {
    condition     = var.environment == "dev"
    error_message = "This infrastructure root is DEV-only; UAT and production require separate reviewed configuration."
  }
}

variable "aws_account_id" {
  description = "Explicit target AWS account ID, verified against the environment before planning."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account ID."
  }
}

variable "additional_tags" {
  description = "Non-sensitive additional resource tags. Mandatory tags take precedence."
  type        = map(string)
  default     = {}
}

variable "vpc_cidr" {
  description = "CIDR for the new, dedicated DEV VPC. This root never adopts or changes the default VPC."
  type        = string
  default     = "10.42.0.0/16"

  validation {
    condition     = can(cidrnetmask(var.vpc_cidr)) && can(regex("/16$", var.vpc_cidr))
    error_message = "vpc_cidr must be a valid IPv4 /16 block for the configured subnet layout."
  }
}

variable "certificate_arn" {
  description = "Optional ACM certificate ARN in ap-south-1. Required before running ECS tasks."
  type        = string
  default     = null
  nullable    = true

  validation {
    condition     = var.certificate_arn == null || can(regex("^arn:aws(-us-gov|-cn)?:acm:ap-south-1:[0-9]{12}:certificate/[0-9a-fA-F-]+$", var.certificate_arn))
    error_message = "certificate_arn must be an ACM certificate ARN in ap-south-1."
  }
}

variable "api_hostname" {
  description = "Optional DNS hostname covered by certificate_arn. DNS is managed outside this Terraform root."
  type        = string
  default     = null
  nullable    = true

  validation {
    condition = var.api_hostname == null ? true : (
      length(var.api_hostname) <= 253 && alltrue([
        for label in split(".", var.api_hostname) :
        length(label) <= 63 && can(regex("^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?$", label))
      ])
    )
    error_message = "api_hostname must be a DNS hostname without a scheme or path."
  }

  validation {
    condition     = var.certificate_arn == null || var.api_hostname != null
    error_message = "api_hostname must be set when certificate_arn is configured."
  }

  validation {
    condition     = var.api_hostname == null || var.certificate_arn != null
    error_message = "certificate_arn must be set when api_hostname is configured."
  }
}

variable "db_master_username" {
  description = "Non-secret RDS master username; RDS generates and manages its password in Secrets Manager."
  type        = string
  default     = "veroha_admin"

  validation {
    condition     = can(regex("^[A-Za-z][A-Za-z0-9_]{0,62}$", var.db_master_username))
    error_message = "db_master_username must be a valid PostgreSQL username."
  }
}

variable "database_name" {
  description = "Initial PostgreSQL database name."
  type        = string
  default     = "veroha_dev"

  validation {
    condition     = can(regex("^[A-Za-z][A-Za-z0-9_]{0,62}$", var.database_name))
    error_message = "database_name must be a valid PostgreSQL database name."
  }
}

variable "db_final_snapshot_identifier" {
  description = "Unique final snapshot identifier. Change it before any approved DB replacement if a prior snapshot already uses the value."
  type        = string
  default     = "veroha-dev-postgres-final"

  validation {
    condition     = can(regex("^[A-Za-z][A-Za-z0-9-]{0,253}[A-Za-z0-9]$", var.db_final_snapshot_identifier))
    error_message = "db_final_snapshot_identifier must start with a letter and contain only letters, numbers, or hyphens."
  }
}

variable "backend_image" {
  description = "Immutable backend image URI. Leave null for the initial ECR-only apply; set after a scanned image is pushed."
  type        = string
  default     = null
  nullable    = true

  validation {
    condition = var.desired_count == 0 ? true : (
      var.backend_image == null ? false : trimspace(var.backend_image) != ""
    )
    error_message = "backend_image must be set before desired_count is greater than zero."
  }
}

variable "desired_count" {
  description = "DEV ECS task count. Keep at zero until an immutable image has been built, scanned, and pushed."
  type        = number
  default     = 0

  validation {
    condition     = contains([0, 1], var.desired_count) && (var.desired_count == 0 || var.certificate_arn != null)
    error_message = "DEV desired_count must be 0 or 1, and a certificate_arn is required before running tasks."
  }
}
