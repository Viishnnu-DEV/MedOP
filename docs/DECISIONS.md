# Decisions

- Use one shared TypeScript package for the role, token status and event type vocabularies. The server and browser workspaces both depend on it.
- Bind the local development PostgreSQL port to loopback. Compose reads the database password from the environment.
- Service dates and configured service hours use UTC throughout the prototype. The seed initializes today's GM counter only if absent so reseeding never reuses a number.
- Administrative delete deactivates a hospital, department or staff account to preserve history. Each staff account can manage existing records only within its hospital. Department service hours map UTC weekday numbers (Sunday = 0) to a start/end `HH:mm` pair; an empty map means unrestricted hours.
- Use the npm-pinned Solidity compiler for reproducible local builds. Local RPC binds to loopback; the node wrapper suppresses Hardhat's account/key banner. Local deployment uses unlocked development account zero.
- Promote an odd unpaired Merkle node unchanged. Keep each batch within one hospital so authorizing a batch verification never exposes another hospital's events. Reserve leaves in a database transaction before performing any RPC operation.
