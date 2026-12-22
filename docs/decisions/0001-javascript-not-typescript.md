# 0001: JavaScript, not TypeScript

- **Status:** Accepted (requested by the project owner)
- **Date:** 2026-12-11

## Context

The backend is TypeScript. The project owner asked for the admin panel in plain JavaScript.

## Decision

Write the panel in JavaScript (`.js` with JSX), using `jsconfig.json` for the `@/` alias.
Document data shapes in [modules.md](../modules.md) and with short JSDoc on service
methods, rather than in type files.

## Consequences

- The response types from the backend's OpenAPI schema aren't checked at build time.
  Mistakes in field names show up at runtime, so keep mapping in the services and
  check the shapes in Swagger UI when wiring a module.
- If we move to TypeScript later, it can be done file by file (`allowJs`), and the
  services are the natural place to start.
