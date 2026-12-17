# Non-secret settings for dev. Secrets go in env vars:
#   export TF_VAR_github_access_token=...
#   export TF_VAR_basic_auth_password=...   (optional)
aws_region     = "us-east-1"
repository_url = "https://github.com/estherquispe/maze"
branch_name    = "main"

# Site address: https://game.estherquispe.click
domain_name      = "estherquispe.click"
subdomain_prefix = "game"

# Uncomment to password-protect the dev site:
# basic_auth_username = "dev"
