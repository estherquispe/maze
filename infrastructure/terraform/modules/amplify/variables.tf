# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------
variable "app_name" {
  description = "Name of the Amplify app (e.g. glow-maze-dev)."
  type        = string
}

variable "description" {
  description = "Description shown in the Amplify console."
  type        = string
  default     = "Glow Maze static website"
}

variable "repository_url" {
  description = "HTTPS URL of the Git repository (e.g. https://github.com/owner/repo)."
  type        = string
}

variable "github_access_token" {
  description = "GitHub personal access token Amplify uses to read the repo and create its webhook. Stored in Terraform state: keep state encrypted."
  type        = string
  sensitive   = true
}

variable "app_root" {
  description = "Folder in the repo that holds the static site."
  type        = string
  default     = "website"
}

variable "artifact_files" {
  description = "Globs (relative to app_root) that get published. Keeps Dockerfile/README out of the public site."
  type        = list(string)
  default     = ["index.html", "css/**/*", "js/**/*"]
}

variable "iam_service_role_arn" {
  description = "Optional IAM service role for Amplify. Not needed for a static site."
  type        = string
  default     = null
}

variable "environment_variables" {
  description = "Environment variables available during the Amplify build."
  type        = map(string)
  default     = {}
}

variable "enable_security_headers" {
  description = "Add standard security headers (HSTS, nosniff, frame deny, referrer policy) to every response."
  type        = bool
  default     = true
}

# ---------------------------------------------------------------------------
# Branch
# ---------------------------------------------------------------------------
variable "branch_name" {
  description = "Git branch to deploy."
  type        = string
  default     = "main"
}

variable "stage" {
  description = "Amplify branch stage."
  type        = string
  default     = "PRODUCTION"

  validation {
    condition     = contains(["PRODUCTION", "BETA", "DEVELOPMENT", "EXPERIMENTAL", "PULL_REQUEST"], var.stage)
    error_message = "stage must be one of PRODUCTION, BETA, DEVELOPMENT, EXPERIMENTAL, PULL_REQUEST."
  }
}

variable "enable_auto_build" {
  description = "Build and deploy automatically on every push to the branch."
  type        = bool
  default     = true
}

variable "basic_auth_username" {
  description = "If set (with password), protects the branch with HTTP basic auth. Handy for dev."
  type        = string
  default     = null
}

variable "basic_auth_password" {
  description = "Password for basic auth."
  type        = string
  default     = null
  sensitive   = true
}

# ---------------------------------------------------------------------------
# Custom domain (optional)
# ---------------------------------------------------------------------------
variable "domain_name" {
  description = "Optional custom domain (e.g. example.com). If it is a Route 53 zone in the same account, Amplify creates the DNS records."
  type        = string
  default     = null
}

variable "subdomain_prefix" {
  description = "Subdomain for the branch: \"\" for the apex, \"www\", \"dev\", etc."
  type        = string
  default     = ""
}

variable "tags" {
  description = "Tags applied to all resources."
  type        = map(string)
  default     = {}
}
