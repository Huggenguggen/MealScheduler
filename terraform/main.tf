# Terraform stub for POC — Provider: AWS/GCP TBD — local POC uses docker-compose
# Post-POC: define provider (aws/google), Cloud Run / Lambda, RDS/Cloud SQL, WAF (SG geo-block)

terraform {
  required_version = ">= 1.5.0"
  # required_providers {
  #   aws = { source = "hashicorp/aws", version = "~> 5.0" }
  #   google = { source = "hashicorp/google", version = "~> 5.0" }
  # }
}

# Placeholder resources — uncomment and configure when deploying
# resource "aws_wafv2_web_acl" "sg_only" {
#   name  = "meal-scheduler-sg-only"
#   scope = "REGIONAL"
#   # ... geo match statement for SG only
# }
