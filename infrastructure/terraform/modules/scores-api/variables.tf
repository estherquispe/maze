variable "name" {
  description = "Prefix for the resource names (e.g. glow-maze-dev)."
  type        = string
}

# ---------------------------------------------------------------------------
# Access
# ---------------------------------------------------------------------------
variable "cognito_user_pool_id" {
  description = "User pool whose players can use the API."
  type        = string
}

variable "cognito_client_id" {
  description = "App client ID of the website. Tokens issued to other clients are rejected."
  type        = string
}

variable "allowed_origins" {
  description = "Site addresses whose pages can call the API (CORS), without a final slash."
  type        = list(string)

  validation {
    condition     = alltrue([for o in var.allowed_origins : can(regex("^https?://[^/*]+$", o))])
    error_message = "Each origin must be scheme and host only: no final slash, path or wildcard."
  }
}

variable "throttling_rate_limit" {
  description = "Average requests per second allowed for the whole API."
  type        = number
  default     = 10
}

variable "throttling_burst_limit" {
  description = "Requests allowed in a short peak."
  type        = number
  default     = 20
}

# ---------------------------------------------------------------------------
# Data and logs
# ---------------------------------------------------------------------------
variable "deletion_protection" {
  description = "Block deletion of the scores table, including by terraform destroy."
  type        = bool
  default     = true
}

variable "point_in_time_recovery" {
  description = "Continuous backups of the scores table. Has an extra cost."
  type        = bool
  default     = true
}

variable "log_retention_days" {
  description = "Days to keep the Lambda and API logs."
  type        = number
  default     = 14
}

variable "tags" {
  description = "Tags applied to all resources."
  type        = map(string)
  default     = {}
}
