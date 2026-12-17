output "app_id" {
  description = "Amplify app ID."
  value       = module.amplify.app_id
}

output "site_url" {
  description = "Dev site URL."
  value       = module.amplify.branch_url
}

output "first_build_command" {
  description = "Run once after the first apply to trigger the initial deploy."
  value       = module.amplify.first_build_command
}
