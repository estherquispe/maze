variable "aws_region" {
  description = "AWS region for the Amplify app."
  type        = string
}

variable "project" {
  description = "Project name, used in resource names and tags."
  type        = string
  default     = "glow-maze"
}

variable "environment" {
  description = "Environment name."
  type        = string
  default     = "dev"
}

variable "repository_url" {
  description = "GitHub repository URL."
  type        = string
}

variable "branch_name" {
  description = "Branch deployed to dev."
  type        = string
  default     = "main"
}

variable "github_access_token" {
  description = "GitHub PAT for Amplify. Pass via TF_VAR_github_access_token, never in a tfvars file."
  type        = string
  sensitive   = true
}

variable "basic_auth_username" {
  description = "Optional basic-auth username to keep dev private."
  type        = string
  default     = null
}

variable "basic_auth_password" {
  description = "Optional basic-auth password. Pass via TF_VAR_basic_auth_password."
  type        = string
  default     = null
  sensitive   = true
}

variable "domain_name" {
  description = "Optional custom domain, with its Route 53 zone in this AWS account (e.g. example.com)."
  type        = string
  default     = null
}

variable "subdomain_prefix" {
  description = "Subdomain for the site (e.g. game). Empty means the root domain."
  type        = string
  default     = ""
}
