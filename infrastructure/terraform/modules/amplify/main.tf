locals {
  basic_auth_enabled = var.basic_auth_username != null && var.basic_auth_password != null

  # No build step: Amplify just publishes the files under app_root.
  build_spec = yamlencode({
    version = 1
    frontend = {
      phases = {
        build = {
          commands = ["echo 'Static site: nothing to build'"]
        }
      }
      artifacts = {
        baseDirectory = var.app_root
        files         = var.artifact_files
      }
    }
  })

  custom_headers = yamlencode({
    customHeaders = [
      {
        pattern = "**/*"
        headers = [
          { key = "Strict-Transport-Security", value = "max-age=31536000; includeSubDomains" },
          { key = "X-Content-Type-Options", value = "nosniff" },
          { key = "X-Frame-Options", value = "DENY" },
          { key = "Referrer-Policy", value = "strict-origin-when-cross-origin" },
        ]
      }
    ]
  })
}

resource "aws_amplify_app" "this" {
  name         = var.app_name
  description  = var.description
  repository   = var.repository_url
  access_token = var.github_access_token
  platform     = "WEB"

  build_spec           = local.build_spec
  custom_headers       = var.enable_security_headers ? local.custom_headers : null
  iam_service_role_arn = var.iam_service_role_arn

  environment_variables = var.environment_variables

  # Serve a friendly 404 for unknown paths instead of an S3-style error.
  custom_rule {
    source = "/<*>"
    target = "/index.html"
    status = "404-200"
  }

  tags = var.tags
}

resource "aws_amplify_branch" "this" {
  app_id      = aws_amplify_app.this.id
  branch_name = var.branch_name
  stage       = var.stage

  enable_auto_build = var.enable_auto_build

  enable_basic_auth      = local.basic_auth_enabled
  basic_auth_credentials = local.basic_auth_enabled ? base64encode("${var.basic_auth_username}:${var.basic_auth_password}") : null

  tags = var.tags
}

resource "aws_amplify_domain_association" "this" {
  count = var.domain_name == null ? 0 : 1

  app_id                = aws_amplify_app.this.id
  domain_name           = var.domain_name
  wait_for_verification = false

  sub_domain {
    branch_name = aws_amplify_branch.this.branch_name
    prefix      = var.subdomain_prefix
  }
}
