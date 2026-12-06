# DEV preparation only. No ingress is granted until AWS has created its
# service-managed VPC-origin security group.
resource "aws_security_group" "private_api_alb" {
  count       = var.enable_dev_api_cloudfront ? 1 : 0
  name        = "${local.name_prefix}-private-api-alb"
  description = "Private API ALB; inbound only from CloudFront's VPC-origin security group."
  vpc_id      = aws_vpc.dev.id

}

resource "aws_vpc_security_group_egress_rule" "private_api_to_application" {
  count                        = var.enable_dev_api_cloudfront ? 1 : 0
  security_group_id            = aws_security_group.private_api_alb[0].id
  referenced_security_group_id = aws_security_group.application.id
  from_port                    = 3000
  to_port                      = 3000
  ip_protocol                  = "tcp"
  description                  = "API targets only"
}

resource "aws_lb" "private_api" {
  count              = var.enable_dev_api_cloudfront ? 1 : 0
  name               = "${local.name_prefix}-private-api"
  internal           = true
  load_balancer_type = "application"
  security_groups    = [aws_security_group.private_api_alb[0].id]
  subnets            = [for subnet in aws_subnet.application : subnet.id]
  idle_timeout       = 60
}

# A target group cannot be shared between different ALBs.
resource "aws_lb_target_group" "private_api" {
  count       = var.enable_dev_api_cloudfront ? 1 : 0
  name        = "${local.name_prefix}-private-api"
  port        = 3000
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = aws_vpc.dev.id

  health_check {
    enabled             = true
    path                = "/health"
    protocol            = "HTTP"
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
}

resource "aws_lb_listener" "private_api" {
  count             = var.enable_dev_api_cloudfront ? 1 : 0
  load_balancer_arn = aws_lb.private_api[0].arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.private_api[0].arn
  }
}

resource "aws_security_group" "private_api_tasks" {
  count       = var.enable_dev_api_cloudfront ? 1 : 0
  name        = "${local.name_prefix}-private-api-tasks"
  description = "Additional task ingress only from the private API ALB."
  vpc_id      = aws_vpc.dev.id

  ingress {
    description     = "Private API ALB to backend tasks"
    from_port       = 3000
    to_port         = 3000
    protocol        = "tcp"
    security_groups = [aws_security_group.private_api_alb[0].id]
  }
  egress = []
}

resource "aws_cloudfront_vpc_origin" "dev_api" {
  count = var.enable_dev_api_cloudfront ? 1 : 0

  vpc_origin_endpoint_config {
    name                   = "${local.name_prefix}-private-api"
    arn                    = aws_lb.private_api[0].arn
    http_port              = 80
    https_port             = 443
    origin_protocol_policy = "http-only"

    # Required by the provider even for HTTP-only; does not enable origin TLS.
    origin_ssl_protocols {
      items    = ["TLSv1.2"]
      quantity = 1
    }
  }

  depends_on = [aws_internet_gateway.dev, aws_lb_listener.private_api]
}

# AWS creates and manages this SG when the VPC origin is created. The lookup
# must fail closed if AWS changes the name or returns more than one match.
data "aws_security_group" "cloudfront_vpc_origin" {
  count = var.enable_dev_api_cloudfront ? 1 : 0

  filter {
    name   = "vpc-id"
    values = [aws_vpc.dev.id]
  }
  filter {
    name   = "group-name"
    values = ["CloudFront-VPCOrigins-Service-SG*"]
  }

  depends_on = [aws_cloudfront_vpc_origin.dev_api]
}

resource "aws_vpc_security_group_ingress_rule" "cloudfront_to_private_api" {
  count                        = var.enable_dev_api_cloudfront ? 1 : 0
  security_group_id            = aws_security_group.private_api_alb[0].id
  referenced_security_group_id = data.aws_security_group.cloudfront_vpc_origin[0].id
  from_port                    = 80
  to_port                      = 80
  ip_protocol                  = "tcp"
  description                  = "AWS-managed CloudFront VPC-origin SG only"
}

resource "aws_cloudfront_distribution" "dev_api" {
  count           = var.enable_dev_api_cloudfront ? 1 : 0
  enabled         = true
  is_ipv6_enabled = false
  comment         = "DEV API only; private HTTP origin is not approved for sensitive traffic"

  origin {
    domain_name = aws_lb.private_api[0].dns_name
    origin_id   = "dev-private-api"

    vpc_origin_config {
      vpc_origin_id = aws_cloudfront_vpc_origin.dev_api[0].id
    }
  }

  default_cache_behavior {
    target_origin_id       = "dev-private-api"
    viewer_protocol_policy = "https-only"
    allowed_methods        = ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"]
    cached_methods         = ["GET", "HEAD"]
    # AWS-managed CachingDisabled and AllViewerExceptHostHeader. The latter
    # forwards Authorization, CORS headers, all cookies and query strings.
    cache_policy_id          = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
    origin_request_policy_id = "b689b0a8-53d0-40ab-baf2-68738e2966ac"
    compress                 = false
  }

  # CloudFront can cache errors independently of the cache policy.
  dynamic "custom_error_response" {
    for_each = [400, 403, 404, 405, 414, 416, 500, 501, 502, 503, 504]
    content {
      error_code            = custom_error_response.value
      error_caching_min_ttl = 0
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  depends_on = [aws_vpc_security_group_ingress_rule.cloudfront_to_private_api]
}
