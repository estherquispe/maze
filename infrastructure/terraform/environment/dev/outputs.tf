output "app_id" {
  description = "Amplify app ID."
  value       = module.amplify.app_id
}

output "site_url" {
  description = "Dev site URL."
  value       = module.amplify.branch_url
}

output "custom_domain_url" {
  description = "Site URL on the custom domain, if one is set."
  value       = module.amplify.custom_domain_url
}

output "first_build_command" {
  description = "Run once after the first apply to trigger the initial deploy."
  value       = module.amplify.first_build_command
}

# Values for website/js/config.js. None of them are secrets.
output "cognito_region" {
  description = "Cognito region."
  value       = module.cognito.region
}

output "cognito_user_pool_id" {
  description = "Cognito user pool ID."
  value       = module.cognito.user_pool_id
}

output "cognito_client_id" {
  description = "Cognito app client ID."
  value       = module.cognito.client_id
}

output "cognito_login_domain" {
  description = "Base URL of the Cognito login page."
  value       = module.cognito.login_domain
}

output "scores_api_url" {
  description = "Base URL of the scores API."
  value       = module.scores_api.api_url
}
