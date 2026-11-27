# Infrastructure Instructions

Follow the root [instructions](../AGENTS.md). Local development uses Docker Compose with PostgreSQL; Terraform provisions the Google Cloud VM deployment. Keep deployment changes cost-aware and consistent with the serverless target.

Consult `main.tf`, `variables.tf`, `outputs.tf`, and `startup.sh.tmpl` before changing infrastructure. Check the root [README](../README.md) and deployment configuration for relevant environment variables, including `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `GEO_BLOCK_ENABLED`, and Google OAuth settings.
