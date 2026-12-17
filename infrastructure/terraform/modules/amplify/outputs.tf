output "app_id" {
  description = "Amplify app ID."
  value       = aws_amplify_app.this.id
}

output "app_arn" {
  description = "Amplify app ARN."
  value       = aws_amplify_app.this.arn
}

output "default_domain" {
  description = "Amplify default domain (xxxx.amplifyapp.com)."
  value       = aws_amplify_app.this.default_domain
}

output "branch_url" {
  description = "Public URL of the deployed branch."
  value       = "https://${aws_amplify_branch.this.branch_name}.${aws_amplify_app.this.default_domain}"
}

output "custom_domain_url" {
  description = "Custom domain URL, if one was configured."
  value       = var.domain_name == null ? null : "https://${var.subdomain_prefix == "" ? "" : "${var.subdomain_prefix}."}${var.domain_name}"
}

output "first_build_command" {
  description = "Terraform does not trigger the first build. Run this once after apply (or push a commit)."
  value       = "aws amplify start-job --app-id ${aws_amplify_app.this.id} --branch-name ${aws_amplify_branch.this.branch_name} --job-type RELEASE"
}
