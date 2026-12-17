module "amplify" {
  source = "../../modules/amplify"

  app_name            = "${var.project}-${var.environment}"
  description         = "Glow Maze (${var.environment})"
  repository_url      = var.repository_url
  github_access_token = var.github_access_token

  branch_name       = var.branch_name
  stage             = "DEVELOPMENT"
  enable_auto_build = true

  basic_auth_username = var.basic_auth_username
  basic_auth_password = var.basic_auth_password

  # Tags come from the provider's default_tags.
}
