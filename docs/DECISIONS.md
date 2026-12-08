# Decisions

- Use one shared TypeScript package for the role, token status and event type vocabularies. The server and browser workspaces both depend on it.
- Bind the local development PostgreSQL port to loopback. Compose reads the database password from the environment.
- Service dates and configured service hours use UTC throughout the prototype. The seed initializes today's GM counter only if absent so reseeding never reuses a number.
