variable "environment" {
  description = "Deployment environment; select the matching state and tfvars files."
  type        = string

  validation {
    condition     = contains(["dev", "uat", "prod"], var.environment)
    error_message = "environment must be dev, uat, or prod."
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
