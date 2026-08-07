variable "project_id" {
  description = "GCP project ID (from backend/.env GOOGLE_PROJECT_ID)"
  type        = string
  # no default — must be provided via -var or terraform.tfvars
}

variable "region" {
  description = "GCP region — Must be us-central1/us-west1/us-east1 for Always Free e2-micro"
  type        = string
  default     = "us-central1"
}

variable "zone" {
  description = "GCP zone — free tier eligible zones: us-central1-a/b/c, us-west1-a/b/c, us-east1-b/c/d"
  type        = string
  default     = "us-central1-a"
}

variable "vm_name" {
  description = "VM instance name"
  type        = string
  default     = "meal-scheduler"
}

variable "repo_url" {
  description = "Git repo URL to clone on VM (startup script). Leave empty to skip clone."
  type        = string
  default     = ""
}

variable "db_name" {
  type    = string
  default = "mealscheduler"
}
