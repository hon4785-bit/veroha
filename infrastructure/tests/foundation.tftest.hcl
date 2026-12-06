mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = {
      names = ["ap-south-1a", "ap-south-1b"]
    }
  }

  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"sts:AssumeRole\",\"Principal\":{\"Service\":\"ecs-tasks.amazonaws.com\"},\"Resource\":\"*\"}]}"
    }
  }

  mock_resource "aws_db_instance" {
    defaults = {
      address = "database.example.invalid"
    }
  }

  mock_resource "aws_cloudwatch_log_group" {
    defaults = {
      name = "mock-log-group"
    }
  }

  mock_resource "aws_ecr_repository" {
    defaults = {
      repository_url = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend"
    }
  }
}

run "dev_foundation_plan" {
  command = plan

  variables {
    environment    = "dev"
    aws_account_id = "123456789012"
  }

  assert {
    condition     = local.public_subnets["ap-south-1a"].cidr == "10.42.0.0/24"
    error_message = "The first public subnet must use its reserved /24."
  }

  assert {
    condition     = local.application_subnets["ap-south-1a"].cidr == "10.42.128.0/20"
    error_message = "The first application subnet must be a valid, non-overlapping /20."
  }

  assert {
    condition     = local.database_subnets["ap-south-1a"].cidr == "10.42.48.0/24"
    error_message = "The first database subnet must use its reserved /24."
  }

  assert {
    condition     = var.desired_count == 0
    error_message = "The initial DEV service must remain stopped."
  }

  assert {
    condition     = aws_lb_listener.http_unavailable[0].default_action[0].type == "fixed-response" && aws_lb_listener.http_unavailable[0].default_action[0].fixed_response[0].status_code == "503"
    error_message = "Without a certificate HTTP must not forward to the service."
  }

  assert {
    condition     = length(aws_lb_listener_rule.http_health) == 1 && local.backend_health_paths == ["/health"]
    error_message = "Without a certificate only the non-sensitive health path may associate the target group with the ALB."
  }

  assert {
    condition     = output.backend_endpoint == null && length(aws_iam_role_policy.catalog_secret) == 0
    error_message = "The bootstrap must not advertise HTTP or grant secret access."
  }

  assert {
    condition = (
      one([for item in local.backend_environment : item.value if item.name == "ENABLE_GUEST_CART"]) == "false" &&
      one([for item in local.backend_environment : item.value if item.name == "CART_CORS_ORIGINS"]) == "https://main.d3i8hh32hc6gck.amplifyapp.com" &&
      length(local.backend_secrets) == 0
    )
    error_message = "Guest cart must be explicitly disabled and no bootstrap secret injected."
  }

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.target_5xx.metric_name == "HTTPCode_Target_5XX_Count" &&
      aws_cloudwatch_metric_alarm.target_5xx.threshold == 1 &&
      aws_cloudwatch_metric_alarm.target_5xx.period == 300 &&
      aws_cloudwatch_metric_alarm.target_5xx.evaluation_periods == 1 &&
      aws_cloudwatch_metric_alarm.unhealthy_targets.metric_name == "UnHealthyHostCount" &&
      aws_cloudwatch_metric_alarm.unhealthy_targets.threshold == 1 &&
      aws_cloudwatch_metric_alarm.unhealthy_targets.period == 300 &&
      aws_cloudwatch_metric_alarm.unhealthy_targets.evaluation_periods == 2 &&
      aws_cloudwatch_metric_alarm.unhealthy_targets.treat_missing_data == "notBreaching"
    )
    error_message = "Backend target 5xx and unhealthy target alarms must use the reviewed thresholds."
  }
}

run "running_tasks_require_tls" {
  command = plan

  variables {
    environment                 = "dev"
    aws_account_id              = "123456789012"
    desired_count               = 1
    backend_image               = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    catalog_database_secret_arn = "arn:aws:secretsmanager:ap-south-1:123456789012:secret:veroha-dev-catalog-database-url-AbCd12"
  }

  expect_failures = [var.desired_count]
}

run "dedicated_secret_injection_and_https" {
  command = plan

  variables {
    environment                 = "dev"
    aws_account_id              = "123456789012"
    certificate_arn             = "arn:aws:acm:ap-south-1:123456789012:certificate/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    api_hostname                = "api.dev.example.com"
    backend_image               = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    catalog_database_secret_arn = "arn:aws:secretsmanager:ap-south-1:123456789012:secret:veroha-dev-catalog-database-url-AbCd12"
  }

  assert {
    condition = (
      length(local.backend_secrets) == 1 &&
      one([for item in local.backend_secrets : item.valueFrom if item.name == "DATABASE_URL"]) == var.catalog_database_secret_arn &&
      alltrue([for item in local.backend_environment : !contains(["DATABASE_URL", "DB_PASSWORD", "DATABASE_PASSWORD"], item.name)])
    )
    error_message = "Only the dedicated secret ARN may supply DATABASE_URL; credentials must not appear in plaintext task environment."
  }

  assert {
    condition = (
      jsondecode(aws_iam_role_policy.catalog_secret[0].policy).Statement[0].Action == ["secretsmanager:GetSecretValue"] &&
      jsondecode(aws_iam_role_policy.catalog_secret[0].policy).Statement[0].Resource == [var.catalog_database_secret_arn] &&
      aws_iam_role_policy.catalog_secret[0].role == aws_iam_role.execution.name
    )
    error_message = "Only the execution role may read the exact catalog secret."
  }

  assert {
    condition     = aws_lb_listener.http_redirect[0].default_action[0].type == "redirect" && aws_lb_listener.https[0].protocol == "HTTPS" && output.backend_endpoint == "https://api.dev.example.com"
    error_message = "TLS configuration must use HTTPS and redirect HTTP."
  }

  assert {
    condition     = length(aws_lb_listener_rule.http_health) == 0
    error_message = "The HTTP-only health rule must not exist when HTTPS is configured."
  }
}

run "catalog_stays_blocked_even_with_inputs" {
  command = plan

  variables {
    environment                 = "dev"
    aws_account_id              = "123456789012"
    certificate_arn             = "arn:aws:acm:ap-south-1:123456789012:certificate/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    api_hostname                = "api.dev.example.com"
    backend_image               = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    catalog_database_secret_arn = "arn:aws:secretsmanager:ap-south-1:123456789012:secret:veroha-dev-catalog-database-url-AbCd12"
    desired_count               = 1
  }

  expect_failures = [aws_ecs_service.backend]
}

run "master_secret_cannot_be_selected" {
  command = plan

  variables {
    environment                 = "dev"
    aws_account_id              = "123456789012"
    catalog_database_secret_arn = "arn:aws:secretsmanager:ap-south-1:123456789012:secret:rds!db-example-AbCd12"
  }

  expect_failures = [var.catalog_database_secret_arn]
}

run "mutable_image_tag_rejected" {
  command = plan

  variables {
    environment    = "dev"
    aws_account_id = "123456789012"
    backend_image  = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend:dev-test"
  }

  expect_failures = [aws_ecs_task_definition.backend]
}

run "images_must_come_from_environment_repository" {
  command = plan

  variables {
    environment    = "dev"
    aws_account_id = "123456789012"
    backend_image  = "public.ecr.aws/example/backend:dev-test"
  }

  expect_failures = [aws_ecs_task_definition.backend]
}
