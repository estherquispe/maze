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

  # Amplify creates the certificate and the Route 53 records itself.
  domain_name      = var.domain_name
  subdomain_prefix = var.subdomain_prefix

  # Tags come from the provider's default_tags.
}

locals {
  # Cognito needs an exact match, so keep the final slash.
  site_urls = concat(
    [
      "${module.amplify.branch_url}/",
      "http://localhost:8000/",
    ],
    var.domain_name == null ? [] : ["${module.amplify.custom_domain_url}/"],
  )
}

module "cognito" {
  source = "../../modules/cognito"

  name = "${var.project}-${var.environment}"

  # The Amplify app ID makes the prefix unique in the region.
  domain_prefix = "${var.project}-${var.environment}-${module.amplify.app_id}"

  callback_urls = local.site_urls
  logout_urls   = local.site_urls

  allow_self_signup   = true
  deletion_protection = false # dev only: lets terraform destroy remove the pool
}

module "scores_api" {
  source = "../../modules/scores-api"

  name = "${var.project}-${var.environment}"

  cognito_user_pool_id = module.cognito.user_pool_id
  cognito_client_id    = module.cognito.client_id

  # Browsers send the origin without the final slash.
  allowed_origins = [for url in local.site_urls : trimsuffix(url, "/")]

  # dev only: no backups, and terraform destroy can remove the table.
  deletion_protection    = false
  point_in_time_recovery = false
}
