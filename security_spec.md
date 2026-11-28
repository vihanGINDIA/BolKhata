# BolKhata Firestore Security Specification

## 1. Data Invariants
1. **Authentication & Verification Gate**: Every read and write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Strict Ownership**: A user (`uid`) may only read, list, create, update, or delete their own `/users/{userId}` document and `/users/{userId}/entries/{entryId}` subcollection documents where `userId == request.auth.uid` and `resource.data.ownerId == request.auth.uid`.
3. **Path Variable Hardening**: Every document ID (`userId`, `entryId`) must satisfy `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `size() <= 128`) on `get`, `create`, `update`, and `delete`.
4. **Master Gate Relational Sync**: Every subcollection operation under `/users/{userId}/entries/{entryId}` verifies ownership against `userId == request.auth.uid` and requires the incoming `ownerId` to match `request.auth.uid`.
5. **Immutable Fields**: `uid` on `UserProfile` and `ownerId` + `createdAt` on `LedgerEntry` cannot be altered after creation.
6. **Temporal Integrity**: `createdAt == request.time` on `create` and `updatedAt == request.time` on `create` and `update`.
7. **Strict Schema & Bounds**: Unknown/ghost fields are rejected via `keys().hasAll(...) && keys().hasOnly(...)` on `create` and `diff(...).affectedKeys().hasOnly(...)` on `update`. All strings have `.size()` bounds; `amount` is a number in `[0, 10000000]`; `paymentType` is `'Udhaar' | 'Cash'`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Read `/users/u1/entries` with `request.auth == null`.
2. **Unverified Email**: Write entry with `request.auth.token.email_verified == false`.
3. **Cross-Tenant Read (`get`)**: User `u2` reads `/users/u1/entries/e1`.
4. **Cross-Tenant List (`list`)**: User `u2` queries `/users/u1/entries`.
5. **Identity Spoofing on Create**: User `u1` creates `/users/u1/entries/e1` with `ownerId: "u2"`.
6. **Ghost / Shadow Field Injection**: User `u1` creates entry with extra `isAdmin: true` or `isVerified: true`.
7. **ID Poisoning**: Create document with `entryId = "a".repeat(300)` or `"bad/id$1"`.
8. **Negative / Non-Numeric Amount**: Create entry with `amount: -500` or `amount: "500"`.
9. **Invalid Payment Type**: Create entry with `paymentType: "Bitcoin"`.
10. **String Exhaustion (DoW)**: Create entry with `items` of 5,000 characters (`> 240`).
11. **Timestamp Forgery**: Create or update entry with client-forged `createdAt` or `updatedAt != request.time`.
12. **Immutable Field Mutation on Update**: Update `ownerId` or `createdAt` via `updateDoc`.
