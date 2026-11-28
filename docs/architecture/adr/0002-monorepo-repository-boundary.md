# ADR 0002: Keep Day-1 Work in One Repository

- **Status:** Accepted
- **Date:** 2026-11-28
- **Scope:** Repository boundaries for the Day-1 foundation

## Context

The current system has a Next.js storefront, one NestJS modular-monolith API,
Terraform, shared architecture guidance, and one CI workflow that validates
the application and infrastructure together. The frontend and backend can be
deployed independently, but versioned API schemas and shared packages are not
implemented. No separate team, access-control, or release-ownership boundary
has been established.

## Decision

Keep the Day-1 foundation in one repository with `frontend/`, `backend/`,
`infrastructure/`, `docs/`, and `.github/`. Keep CI checks scoped to each
application and Terraform, and keep future deployment approvals independently
gated.

Do not create separate `veroha-web`, `veroha-api`, `veroha-infrastructure`, or
`veroha-shared` repositories for the current foundation.

## Rationale

- The backend is one modular monolith, not a set of independently owned
  services.
- The frontend and backend have no implemented cross-repository API package
  or generated client that would justify contract publication and versioning.
- One repository keeps the current CI, architecture documents, and change
  review aligned without adding release and dependency coordination overhead.
- Infrastructure code belongs with the application foundation until separate
  ownership or access-control needs are demonstrated.

## Consequences

- Frontend, backend, and infrastructure remain separate deployable units with
  independent validation and approval gates.
- A shared contracts repository is deferred until stable, versioned contracts
  or multiple consumers make it valuable.
- Reconsider repository boundaries if independent teams, security boundaries,
  release ownership, or a separately versioned shared package emerge.
