# ---------------------------------------------------------------------------
# User pool
# ---------------------------------------------------------------------------
variable "name" {
  description = "Name of the user pool, also used as prefix for the app client (e.g. glow-maze-dev)."
  type        = string
}

variable "allow_self_signup" {
  description = "true: anyone can register with their email. false: only an admin can create users."
  type        = bool
  default     = true
}

variable "password_minimum_length" {
  description = "Minimum password length."
  type        = number
  default     = 12

  validation {
    condition     = var.password_minimum_length >= 8 && var.password_minimum_length <= 99
    error_message = "password_minimum_length must be between 8 and 99."
  }
}

variable "deletion_protection" {
  description = "Block deletion of the user pool (and all its users), including by terraform destroy."
  type        = bool
  default     = true
}

# ---------------------------------------------------------------------------
# Login page
# ---------------------------------------------------------------------------
variable "domain_prefix" {
  description = "Prefix of the login page address: https://<prefix>.auth.<region>.amazoncognito.com. Must be unique in the region."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$", var.domain_prefix)) && !can(regex("aws|amazon|cognito", var.domain_prefix))
    error_message = "domain_prefix allows 1-63 lowercase letters, numbers and inner hyphens, and can't contain aws, amazon or cognito."
  }
}

variable "callback_urls" {
  description = "URLs Cognito may return to after sign-in. Must match exactly what the site sends, including the final slash."
  type        = list(string)

  validation {
    condition     = length(var.callback_urls) > 0 && alltrue([for u in var.callback_urls : can(regex("^(https://|http://localhost[:/])", u))])
    error_message = "Set at least one callback URL. Each must use https://, except http://localhost."
  }
}

variable "logout_urls" {
  description = "URLs Cognito may return to after sign-out. Must match exactly, including the final slash."
  type        = list(string)
}

# ---------------------------------------------------------------------------
# Sessions
# ---------------------------------------------------------------------------
variable "refresh_token_days" {
  description = "Days a player stays signed in before having to log in again."
  type        = number
  default     = 7
}

variable "tags" {
  description = "Tags applied to the user pool."
  type        = map(string)
  default     = {}
}
