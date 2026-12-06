mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = {
      names = ["ap-south-1a", "ap-south-1b"]
    }
  }
  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }
  mock_data "aws_security_group" {
    defaults = {
      id = "sg-cloudfront-managed"
    }
  }
  mock_resource "aws_ecr_repository" {
    defaults = {
      repository_url = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend"
    }
  }
  mock_resource "aws_iam_role" {
    defaults = {
      arn = "arn:aws:iam::123456789012:role/mock-role"
    }
  }
  mock_resource "aws_lb" {
    defaults = {
      arn      = "arn:aws:elasticloadbalancing:ap-south-1:123456789012:loadbalancer/app/mock/1234567890123456"
      dns_name = "mock.internal.example"
    }
  }
  mock_resource "aws_lb_target_group" {
    defaults = {
      arn = "arn:aws:elasticloadbalancing:ap-south-1:123456789012:targetgroup/mock/1234567890123456"
    }
  }
  mock_resource "aws_lb_listener" {
    defaults = {
      arn = "arn:aws:elasticloadbalancing:ap-south-1:123456789012:listener/app/mock/1234567890123456/1234567890123456"
    }
  }
  mock_resource "aws_ecs_task_definition" {
    defaults = {
      arn = "arn:aws:ecs:ap-south-1:123456789012:task-definition/mock:1"
    }
  }
}

override_resource {
  target = aws_lb_target_group.private_api[0]
  values = {
    arn = "arn:aws:elasticloadbalancing:ap-south-1:123456789012:targetgroup/private/1234567890123456"
  }
}

run "disabled_by_default" {
  command = plan
  variables {
    environment    = "dev"
    aws_account_id = "123456789012"
  }

  assert {
    condition = (
      !var.enable_dev_api_cloudfront &&
      length(aws_cloudfront_distribution.dev_api) == 0 &&
      length(aws_cloudfront_vpc_origin.dev_api) == 0 &&
      length(aws_lb.private_api) == 0 &&
      length(aws_lb_target_group.private_api) == 0 &&
      length(aws_lb_listener.private_api) == 0 &&
      length(aws_security_group.private_api_alb) == 0 &&
      length(aws_security_group.private_api_tasks) == 0 &&
      length(aws_vpc_security_group_ingress_rule.cloudfront_to_private_api) == 0 &&
      length(aws_vpc_security_group_egress_rule.private_api_to_application) == 0 &&
      output.dev_api_cloudfront_endpoint == null &&
      length(aws_ecs_service.backend.load_balancer) == 1
    )
    error_message = "The API CloudFront path must be completely absent by default."
  }
}

run "enabled_private_api" {
  command = apply
  variables {
    environment               = "dev"
    aws_account_id            = "123456789012"
    enable_dev_api_cloudfront = true
  }

  assert {
    condition = (
      aws_lb.private_api[0].internal &&
      toset(aws_lb.private_api[0].subnets) == toset([for subnet in aws_subnet.application : subnet.id]) &&
      length(aws_security_group.private_api_alb[0].ingress) == 0 &&
      aws_vpc_security_group_ingress_rule.cloudfront_to_private_api[0].referenced_security_group_id == "sg-cloudfront-managed" &&
      aws_vpc_security_group_ingress_rule.cloudfront_to_private_api[0].from_port == 80 &&
      aws_vpc_security_group_ingress_rule.cloudfront_to_private_api[0].to_port == 80 &&
      aws_vpc_security_group_ingress_rule.cloudfront_to_private_api[0].cidr_ipv4 == null &&
      aws_vpc_security_group_ingress_rule.cloudfront_to_private_api[0].cidr_ipv6 == null &&
      aws_vpc_security_group_egress_rule.private_api_to_application[0].referenced_security_group_id == aws_security_group.application.id &&
      aws_vpc_security_group_egress_rule.private_api_to_application[0].from_port == 3000 &&
      aws_vpc_security_group_egress_rule.private_api_to_application[0].to_port == 3000 &&
      length(aws_security_group.private_api_tasks[0].ingress) == 1 &&
      one(aws_security_group.private_api_tasks[0].ingress).security_groups == toset([aws_security_group.private_api_alb[0].id]) &&
      one(aws_security_group.private_api_tasks[0].ingress).from_port == 3000 &&
      one(aws_security_group.private_api_tasks[0].ingress).to_port == 3000 &&
      length(aws_security_group.private_api_tasks[0].egress) == 0 &&
      contains(aws_ecs_service.backend.network_configuration[0].security_groups, aws_security_group.private_api_tasks[0].id)
    )
    error_message = "Only the AWS-managed CloudFront SG may reach the internal ALB, which alone may reach task port 3000."
  }

  assert {
    condition = (
      aws_cloudfront_vpc_origin.dev_api[0].vpc_origin_endpoint_config[0].origin_protocol_policy == "http-only" &&
      aws_lb_listener.private_api[0].protocol == "HTTP" &&
      aws_cloudfront_distribution.dev_api[0].default_cache_behavior[0].viewer_protocol_policy == "https-only" &&
      aws_cloudfront_distribution.dev_api[0].viewer_certificate[0].cloudfront_default_certificate &&
      aws_cloudfront_distribution.dev_api[0].aliases == null
    )
    error_message = "The viewer must use default CloudFront HTTPS; the private origin is explicitly HTTP."
  }

  assert {
    condition = (
      toset(aws_cloudfront_distribution.dev_api[0].default_cache_behavior[0].allowed_methods) == toset(["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"]) &&
      aws_cloudfront_distribution.dev_api[0].default_cache_behavior[0].cache_policy_id == "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" &&
      aws_cloudfront_distribution.dev_api[0].default_cache_behavior[0].origin_request_policy_id == "b689b0a8-53d0-40ab-baf2-68738e2966ac" &&
      length(aws_cloudfront_distribution.dev_api[0].custom_error_response) == 11 &&
      alltrue([for response in aws_cloudfront_distribution.dev_api[0].custom_error_response : response.error_caching_min_ttl == 0])
    )
    error_message = "Use full API methods, AWS CachingDisabled and AllViewerExceptHostHeader policies, and zero error cache TTL."
  }

  assert {
    condition = (
      var.desired_count == 0 &&
      aws_ecs_service.backend.desired_count == 0 &&
      length(aws_ecs_service.backend.load_balancer) == 2 &&
      aws_lb.backend.internal == false &&
      aws_lb_listener.http_unavailable[0].default_action[0].fixed_response[0].status_code == "503"
    )
    error_message = "The existing public HTTP restriction and zero-task gate remain in place."
  }
}

run "enabled_does_not_bypass_task_gate" {
  command = plan
  variables {
    environment                 = "dev"
    aws_account_id              = "123456789012"
    enable_dev_api_cloudfront   = true
    certificate_arn             = "arn:aws:acm:ap-south-1:123456789012:certificate/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    api_hostname                = "api.dev.example.com"
    backend_image               = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    catalog_database_secret_arn = "arn:aws:secretsmanager:ap-south-1:123456789012:secret:veroha-dev-catalog-database-url-AbCd12"
    desired_count               = 1
  }
  expect_failures = [aws_ecs_service.backend]
}
