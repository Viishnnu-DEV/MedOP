# Data boundaries and retention

| Destination | Data |
|---|---|
| Operational PostgreSQL | Patient contact, password hashes, roles, assignments, token state and restricted reason text |
| QR symbol | Site URL with a random 32-byte opaque reference; PostgreSQL stores its SHA-256 digest and expiry |
| Authenticated realtime rooms | Token ID alone, or department ID and service date; clients refetch authorized details |
| Audit API | Non-identifying event type, transition, timestamps, hashes, proofs and batch metadata |
| Contract | Random batch ID, Merkle root, block timestamp and submitting address |
| Application QR log | Fixed event name and success/failure flag |

A QR code identifies a token, not a person. Verify identity per hospital procedure. Replacing a QR invalidates the previous reference. Do not collect diagnoses, medical notes or clinical priority information. Public/shared queue views use token numbers, never names.

Off-chain identifying data is deletable or anonymizable under an operator-defined retention policy. A real deployment must specify retention intervals, authenticated deletion procedures, backup expiry and handling of restricted reason text. Preserve append-only event integrity; delete or anonymize contact details separately from the random references used for verification. The prototype does not automate a statutory retention policy.

On-chain commitments are permanent on a persistent network. They contain no patient data. Do not publish identifying links, sensitive metadata, the raw QR references, signed cookies, request bodies, or signing keys in logs. Configure any production reverse proxy, monitoring and database diagnostics accordingly; the local Hardhat wrapper suppresses its development-key banner.
