# Coding Agent Instructions

Build and maintain the meal scheduler with clean, cost-aware, secure code.

## Repository map

- [Backend instructions](backend/AGENTS.md): Express API, PostgreSQL, validation, and security.
- [Frontend instructions](frontend/AGENTS.md): React UI, week navigation, and scheduling.
- [Infrastructure instructions](terraform/AGENTS.md): Terraform and deployment.
- [README](README.md): project overview, setup, and feature requirements.

## General principles

- Use modern JavaScript and follow the existing controller/middleware patterns.
- Keep queries lightweight and serverless-ready; do not load whole tables into memory.
- Analyze the affected area, plan briefly, implement the complete change, and verify it against the relevant README requirements.

## Git workflow

- Complete one task at a time and verify that all tests and linters pass before committing. If a check cannot run or fails, report it and do not commit.
- Stage only the task's changes and commit them atomically; keep unrelated changes in separate commits.
- Do not push to a remote unless explicitly asked.
