# VM deploy for Always Free e2-micro in us-central1-a
# Usage: cd terraform && terraform init && terraform apply -var="project_id=YOUR_PROJECT"
# Prereqs: gcloud auth application-default login  AND  gcloud config set project <project_id>
# Expects DNS: meals.leeyuheng.com and api.leeyuheng.com A -> vm_external_ip (output)

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}

# Use default VPC (Always Free) — create if missing is out of scope
data "google_compute_network" "default" {
  name = "default"
}

resource "google_compute_firewall" "allow_http_https" {
  name    = "meal-scheduler-allow-http-https"
  network = data.google_compute_network.default.id

  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }

  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["meal-scheduler"]
  description   = "Allow HTTP/HTTPS to meal-scheduler VM"
}

resource "google_compute_firewall" "allow_ssh" {
  name    = "meal-scheduler-allow-ssh"
  network = data.google_compute_network.default.id

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }

  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["meal-scheduler"]
  description   = "Allow SSH (restrict to your IP in prod)"
}

resource "google_compute_instance" "meal_scheduler" {
  name         = var.vm_name
  machine_type = "e2-micro" # Always Free eligible only in us-central1, us-west1, us-east1
  zone         = var.zone

  # Always Free requires Standard disk (not Balanced) and 30GB max
  boot_disk {
    initialize_params {
      image = "ubuntu-os-cloud/ubuntu-2204-lts"
      size  = 30
      type  = "pd-standard"
    }
  }

  network_interface {
    network = "default"
    access_config {
      # Ephemeral external IP (free while in use). For static IP: create google_compute_address separately.
    }
  }

  tags = ["meal-scheduler", "http-server", "https-server"]

  # Swap + Docker + Caddy + auto-git-deploy via startup script
  metadata_startup_script = templatefile("${path.module}/startup.sh.tmpl", {
    repo_url = var.repo_url
  })

  # Ensure firewall exists first
  depends_on = [google_compute_firewall.allow_http_https, google_compute_firewall.allow_ssh]

  allow_stopping_for_update = true

  # Scheduling: free tier must be non-preemptible (default)
  scheduling {
    automatic_restart = true
    preemptible       = false
  }
}

# Optional static IP (free while attached to running VM) — uncomment if you want stable DNS
# resource "google_compute_address" "static" {
#   name   = "meal-scheduler-ip"
#   region = var.region
# }
# Then add: nat_ip = google_compute_address.static.address inside access_config
