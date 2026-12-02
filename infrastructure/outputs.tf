output "backend_image_repository_url" {
  description = "Private ECR repository URI. Push a scanned, immutable image before enabling ECS desired_count."
  value       = aws_ecr_repository.backend.repository_url
}

output "backend_endpoint" {
  description = "Configured HTTPS hostname, if any; DNS is managed separately and this does not imply the API is ready."
  value       = var.certificate_arn == null ? null : "https://${var.api_hostname}"
}

output "database_endpoint" {
  description = "Private RDS endpoint hostname; no database credentials are output."
  value       = aws_db_instance.postgres.address
}
