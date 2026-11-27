# Frontend Instructions

The frontend uses React, Vite, Router, and Context. Follow the root [instructions](../AGENTS.md) and existing component and context patterns.

## Week and group state

- `getWeekStart(date, firstDay)` supports Sunday (`0`) and Monday (`1`, the default). Keep navigation within 12 weeks in either direction, provide Today, and make past dates read-only.
- Persist `firstDay` in context, `localStorage`, and `user_settings`; changing it recalculates the week and re-fetches schedules.
- Persist `selectedGroupId` in `localStorage`, rehydrate its placeholder through `GroupList onGroupsLoaded`, and clear it on leave, logout, or a stale ID.

## Schedule grid

- Keep the grid at seven days by three meals and cycle `null -> in -> out -> null`.
- Use optimistic `PATCH /groups/:id/schedules` updates with a Saved indicator and rollback on failure; retain `aria-pressed`.
- Show `X In · Y Out · Z Not set` per slot using the weekly schedule response.

See the [frontend README](README.md) for development and build commands.
