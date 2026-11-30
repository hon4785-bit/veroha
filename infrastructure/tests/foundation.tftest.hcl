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
}

run "running_tasks_require_tls" {
  command = plan

  variables {
    environment    = "dev"
    aws_account_id = "123456789012"
    desired_count  = 1
    backend_image  = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/veroha-dev-backend:dev-test"
  }

  expect_failures = [var.desired_count]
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
