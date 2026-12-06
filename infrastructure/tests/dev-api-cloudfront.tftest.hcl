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

run "http_origin_cannot_be_enabled" {
  command = plan
  variables {
    environment               = "dev"
    aws_account_id            = "123456789012"
    enable_dev_api_cloudfront = true
  }
  expect_failures = [var.enable_dev_api_cloudfront]
}
