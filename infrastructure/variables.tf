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

variable "enable_alb_access_logs" {
  description = "Create a private, 30-day-retention S3 bucket and enable DEV ALB access logs. ALB logs may contain request paths and query strings."
  type        = bool
  default     = false
}

variable "enable_ecs_task_monitoring" {
  description = "Enable ECS Container Insights and a running-task alarm when Terraform desired_count is positive. Container Insights may incur additional charges."
  type        = bool
  default     = false
}

variable "enable_alarm_notifications" {
  description = "Attach existing SNS topic actions to CloudWatch alarms. Does not create a topic or subscribe recipients."
  type        = bool
  default     = false

  validation {
    condition     = !var.enable_alarm_notifications || var.alarm_notification_topic_arn != null
    error_message = "Set an existing alarm_notification_topic_arn before enabling alarm notifications."
  }
}

variable "alarm_notification_topic_arn" {
  description = "Existing SNS topic ARN in ap-south-1 and this account; required only when alarm notifications are enabled."
  type        = string
  default     = null
  nullable    = true

  validation {
    condition = var.alarm_notification_topic_arn == null ? true : can(regex(
      "^arn:aws:sns:ap-south-1:${var.aws_account_id}:[A-Za-z0-9_-]{1,256}$",
      var.alarm_notification_topic_arn
    ))
    error_message = "alarm_notification_topic_arn must identify an SNS topic in ap-south-1 and the target account."
  }
}

variable "enable_dev_api_cloudfront" {
  description = "Historical HTTP-origin experiment; activation is blocked pending a verified TLS design."
  type        = bool
  default     = false

  validation {
    condition     = !var.enable_dev_api_cloudfront
    error_message = "The HTTP-origin CloudFront experiment cannot be enabled; verified origin TLS is required even in DEV."
  }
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
    condition     = var.certificate_arn == null ? true : can(regex("^arn:aws:acm:ap-south-1:${var.aws_account_id}:certificate/[0-9a-fA-F-]+$", var.certificate_arn))
    error_message = "certificate_arn must be an ACM certificate ARN in the target account and ap-south-1."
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
  description = "Backend image pinned by sha256 digest in this environment's ECR repository. Leave null for foundation bootstrap."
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

variable "catalog_database_secret_arn" {
  description = "ARN of the dedicated Secrets Manager secret containing the least-privilege catalog DATABASE_URL with Prisma sslmode=require and sslaccept=strict; never the RDS master secret."
  type        = string
  default     = null
  nullable    = true

  validation {
    condition = var.catalog_database_secret_arn == null ? true : can(regex(
      "^arn:aws:secretsmanager:ap-south-1:${var.aws_account_id}:secret:veroha-dev-catalog-database-url-[A-Za-z0-9]{6}$",
      var.catalog_database_secret_arn
    ))
    error_message = "catalog_database_secret_arn must be the full ARN of the dedicated veroha-dev-catalog-database-url secret in the target account and region."
  }
}

variable "desired_count" {
  description = "DEV ECS task count. Catalog deployment is currently blocked; keep at zero."
  type        = number
  default     = 0

  validation {
    condition     = contains([0, 1], var.desired_count) && (var.desired_count == 0 || var.certificate_arn != null)
    error_message = "DEV desired_count must be 0 or 1, and a certificate_arn is required before running tasks."
  }

  validation {
    condition     = var.desired_count == 0 || var.catalog_database_secret_arn != null
    error_message = "A dedicated catalog database secret is required before running tasks."
  }
}
