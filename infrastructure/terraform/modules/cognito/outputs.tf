output "region" {
  description = "Region of the user pool."
  value       = aws_cognito_user_pool.this.region
}

output "user_pool_id" {
  description = "User pool ID."
  value       = aws_cognito_user_pool.this.id
}

output "user_pool_arn" {
  description = "User pool ARN."
  value       = aws_cognito_user_pool.this.arn
}

output "client_id" {
  description = "App client ID used by the website. Not a secret."
  value       = aws_cognito_user_pool_client.web.id
}

output "login_domain" {
  description = "Base URL of the Cognito login page."
  value       = "https://${aws_cognito_user_pool_domain.this.domain}.auth.${aws_cognito_user_pool.this.region}.amazoncognito.com"
}
