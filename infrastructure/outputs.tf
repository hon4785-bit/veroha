output "backend_image_repository_url" {
  description = "Private ECR repository URI. Push a scanned, immutable image before enabling ECS desired_count."
  value       = aws_ecr_repository.backend.repository_url
}

output "backend_endpoint" {
  description = "DEV endpoint; with TLS this is the configured certificate-covered hostname, whose DNS alias must be managed separately."
  value = var.certificate_arn == null ? "http://${aws_lb.backend.dns_name}" : (
    var.api_hostname == null ? null : "https://${var.api_hostname}"
  )
}

output "database_endpoint" {
  description = "Private RDS endpoint hostname; no database credentials are output."
  value       = aws_db_instance.postgres.address
}
