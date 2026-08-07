output "vm_name" {
  value       = google_compute_instance.meal_scheduler.name
  description = "VM instance name"
}

output "vm_external_ip" {
  value       = google_compute_instance.meal_scheduler.network_interface[0].access_config[0].nat_ip
  description = "External IP — point meals.leeyuheng.com and api.leeyuheng.com A records here"
}

output "vm_internal_ip" {
  value       = google_compute_instance.meal_scheduler.network_interface[0].network_ip
  description = "Internal IP"
}

output "ssh_command" {
  value       = "gcloud compute ssh ${google_compute_instance.meal_scheduler.name} --zone=${google_compute_instance.meal_scheduler.zone}"
  description = "SSH into VM"
}

output "next_steps" {
  value       = "1) gcloud compute ssh ${google_compute_instance.meal_scheduler.name} --zone=${google_compute_instance.meal_scheduler.zone}  2) cat /var/log/startup-script.log  3) DNS A meals/api -> ${google_compute_instance.meal_scheduler.network_interface[0].access_config[0].nat_ip}"
  description = "Post-apply steps"
}

output "frontend_url" {
  value       = "https://meals.leeyuheng.com"
  description = "Frontend after DNS + Caddy"
}

output "backend_url" {
  value       = "https://api.leeyuheng.com/health"
  description = "Backend health check"
}
