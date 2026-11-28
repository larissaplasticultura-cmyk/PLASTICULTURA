# Security Specification — Plasticultura Fazendas (El Ciruelo)

## 1. Data Invariants
1. **Verified Identity & Zero-Trust Default**: All Firestore reads and writes require `request.auth != null && request.auth.token.email_verified == true`. Unmatched paths default to `allow read, write: if false;`.
2. **Bootstrapped Admin & RBAC Isolation**: `larissaplasticultura@gmail.com` (when `email_verified == true`) is the bootstrapped Admin. Only verified Admins can manage `/admins/{uid}`, `/users/{userId}`, and `/accessLinks/{inviteId}`. Non-admin users cannot elevate their `role` or `permissions` (`access_user_management` is locked to `Administrador`).
3. **PII Isolation**: User profiles (`/users/{userId}`) and access links (`/accessLinks/{inviteId}`) are strictly isolated to Admins or the authenticated record owner (`authUid == request.auth.uid`), never readable via blanket `isSignedIn()` queries.
4. **Relational Integrity**: Sectors, parcels, stock items, stock movements, installations, removals, operational activities, and plan activities must reference a valid existing (or same-batch) `farmId` under `/farms/{farmId}` via `existsAfter(...)`.
5. **Immutable Ownership & Temporal Integrity**: `ownerUid`, `workspaceId`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on creation and `updatedAt == request.time` on both creation and update.
6. **Terminal State Locking**: Revoked access links (`status == 'Revogado'`), concluded installations (`status == 'CONCLUIDO_RETIRADO'`), concluded operational activities (`status == 'Concluída'`), and finalized plan activities (`status == 'Finalizada'`) cannot be mutated by non-admin accounts.
7. **Strict Schema & Size Guards**: Every document ID matches `^[a-zA-Z0-9_-]{1,128}$`, every string enforces `.size()` bounds, every array enforces bounded `.size()` and element type checks, and every `create`/`update` enforces `keys().hasAll(...)`, `keys().hasOnly(...)`, and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated Read/Write**: Reading `/farms/farm-lab1` or creating `/parcels/p1` with `auth: null`.
2. **Unverified Email Spoof**: Writing `/users/user-hacker` using `email: "larissaplasticultura@gmail.com"` with `email_verified: false`.
3. **Self-Admin Escalation**: Non-admin user creating `/admins/{uid}` or updating `/users/{uid}` to set `role: "Administrador"`.
4. **Ghost Field / Shadow Write**: Creating `/farms/farm-x` with an unexpected `"isVerified": true` shadow property.
5. **Document ID Poisoning**: Creating `/parcels/../../../etc/passwd` or a 200-character ID violating `^[a-zA-Z0-9_-]+$`.
6. **1MB String Exhaustion (Denial of Wallet)**: Creating `/activities/act-1` with a 5,000-character `serviceDescription`.
7. **Client Timestamp Forgery**: Creating `/farms/farm-x` with a backdated `createdAt` instead of `request.time`.
8. **Immutable Owner Tampering**: Updating `/parcels/parcel-1` to change `ownerUid` or `workspaceId`.
9. **Orphaned Parcel Creation**: Creating `/parcels/p-orphan` referencing a non-existent `farmId: "farm-ghost"`.
10. **PII Blanket Scraping**: Non-admin authenticated user executing `list` on `/users` or `/accessLinks`.
11. **Terminal State Reopening**: Non-admin user updating `/activities/act-done` (`status: "Concluída"`) back to `"Pendente"`.
12. **Array Type Poisoning**: Creating `/catalogItems/cat-1` with `farmIds: [12345]` instead of strings or exceeding max list size.
