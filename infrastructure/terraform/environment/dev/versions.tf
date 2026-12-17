terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.4"
    }
  }

  # Partial config: bucket/region come from backend.hcl.
  #   terraform init -backend-config=backend.hcl
  backend "s3" {
    bucket = "game-tfstate-estherquispe"
    region = "us-east-1"
    key          = "glow-maze/dev/terraform.tfstate"
    encrypt      = true
    use_lockfile = true # native S3 state locking, no DynamoDB table needed
  }
}
