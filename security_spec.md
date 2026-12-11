# Security Specification & Invariants

## 1. Data Invariants
1. **Identity Integrity**:
   - `/users/{userId}` can only be read, created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId` and `data.uid == request.auth.uid`.
   - `/analyses/{analysisId}` can only be read, listed, created, updated, or deleted by the authenticated, email-verified user where `ownerId == request.auth.uid`.
2. **PII Isolation**:
   - User email and display name live exclusively inside `/users/{userId}` with zero cross-user read or list access.
3. **Temporal & Relational Immutability**:
   - `createdAt` and `ownerId` (or `uid`) are strictly immutable after document creation.
   - `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **Schema & Payload Bounds**:
   - No shadow/unexpected fields allowed on create (`keys().hasAll(...) && keys().hasOnly(...)`) or update (`affectedKeys().hasOnly(...)`).
   - All document IDs match `^[a-zA-Z0-9_-]+$` and length `<= 128`.
   - All strings and lists enforce explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Identity spoofing on create**: `ownerId: "other_user_uid"` when `auth.uid == "user_1"` -> `PERMISSION_DENIED`.
4. **Shadow field injection on create**: `{ ...validAnalysis, isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Shadow field injection on update**: `affectedKeys` includes `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
6. **Cross-user PII read**: User B reads `/users/userA` -> `PERMISSION_DENIED`.
7. **Blanket list query scraping**: `allow list` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
8. **ID path poisoning**: `analysisId` of length > 128 or containing spaces/symbols -> `PERMISSION_DENIED`.
9. **String resource exhaustion**: `title` > 160 chars or `businessContext` > 1000 chars -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: `createdAt` or `updatedAt` set to client `Date` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Negative / invalid numeric counters**: `rowCount: -1` or `totalMissingPct: 150` -> `PERMISSION_DENIED`.
12. **Unbounded array injection**: `profile.columns.size() > 80` or `recommendations.analytical_objectives.size() > 20` -> `PERMISSION_DENIED`.
