variable "project_id" {
  description = "GCP project ID or AWS account ID"
  type        = string
  default     = "meal-scheduler"
}

variable "region" {
  description = "Cloud region (must be SG for geo compliance, e.g., asia-southeast1)"
  type        = string
  default     = "asia-southeast1"
}

variable "db_name" {
  type    = string
  default = "mealscheduler"
}
