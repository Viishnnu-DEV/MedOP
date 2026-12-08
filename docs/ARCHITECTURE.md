# Architecture

The browser uses a same-origin `/api` proxy and secure cookie sessions. Public registration only produces patients. API handlers validate Zod input and enforce role, hospital scope, patient ownership or doctor assignment before returning data. Refresh credentials are rotated, represented in PostgreSQL by a digest and revoked on logout. Changing staff permissions affects existing sessions because each request reloads the current user.

## Operational path

Issuance locks and increments the department/date counter, inserts the token and inserts its first hashed event in one transaction. Constraints reject duplicate numbers, sequences and overlapping active visits. Call-next selects the lowest waiting sequence with `FOR UPDATE SKIP LOCKED`. Explicit transitions lock the token row, check the state machine, persist the change and append its event together. A database trigger protects event history. Socket.IO sends refetch notifications only after commit. Ten-second polling covers disconnects and changes farther up a queue.

Wait estimates multiply the number ahead by recent consultation durations (or the department default). The interface presents a rounded range and sample-based confidence, not an appointment time.

## Audit path

The hash input has an explicit version, ordered fields, random token and department references, and UTC timestamps with milliseconds. Its UTF-8 encoding is hashed with keccak256. Neither free text nor patient, actor or sequential token identifiers enter this input.

The worker reserves pending events in a transaction, stores sorted-pair Merkle proofs and a random batch ID, then releases the database locks before calling RPC. An odd unpaired node is promoted. A claim deadline permits another worker to recover after a crash. Retries first read the existing commitment, wait for pending transactions and back off on RPC failures. The contract rejects duplicate IDs. Events become anchored only after confirmation; a failed RPC does not roll back a visit.

Verification recomputes the event hash and proof root before checking `getAnchor`. `MISMATCH` means **Flagged for investigation**; absence of confirmation and inability to reach the chain are separate outcomes. Local chain results display the transaction hash and network directly.

## Deployment boundary

Only the backend communicates with the contract. The local launcher uses unlocked Hardhat development account zero on loopback. For a supported testnet, configure RPC, chain ID, address, confirmations and a backend signer separately; verify network status before use. Testnet tokens have no monetary value. Production ownership should be a multisig and requires independent contract review.
