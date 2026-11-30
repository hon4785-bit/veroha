mock_provider "aws" {}

run "manual_dev_branch" {
  command = plan

  variables {
    aws_account_id = "123456789012"
    amplify_app_id = "d12345"
  }

  assert {
    condition     = aws_amplify_branch.dev.branch_name == "dev" && aws_amplify_branch.dev.stage == "DEVELOPMENT" && !aws_amplify_branch.dev.enable_auto_build
    error_message = "The dev branch must remain a manually deployed development branch."
  }
}

run "reject_invalid_account" {
  command = plan

  variables {
    aws_account_id = "invalid"
    amplify_app_id = "d12345"
  }

  expect_failures = [var.aws_account_id]
}
