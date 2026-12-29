# StayPilot Firestore Security Specification

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections is strictly isolated to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. Every document stores an immutable `ownerId` matching `request.auth.uid` and `userId`.
3. `createdAt` and `updatedAt` timestamps must match server `request.time`; `createdAt` and `ownerId` are immutable on updates.
4. All path IDs match `^[a-zA-Z0-9_\-]+$` with `size() <= 128`.
5. No shadow fields are permitted: `create` enforces `hasAll` + `hasOnly`; `update` enforces `affectedKeys().hasOnly(...)` inside action branches.
6. Relational parent integrity is checked on `create` with `exists(...)` for `propertyId`, `roomId`, and `guestId`.
7. PII (`guests`, `staff`, `users`) is never readable by any other signed-in user.
8. Terminal states (`checked_out`, `cancelled`, `no_show` bookings; `completed` tasks; `resolved` maintenance) lock subsequent updates.

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1/guests/g1`.
2. Cross-tenant list of `/users/u1/bookings` while signed in as `u2`.
3. Creating a property with `ownerId: "victim"` while signed in as `u1`.
4. Creating a guest with an extra shadow field `isAdmin: true`.
5. Spoofed `email_verified: false` write to `/users/u1/properties/p1`.
6. Client-supplied fake `createdAt` timestamp not equal to `request.time`.
7. Oversized `propertyId` (>128 chars) or invalid characters in document ID (`bad id!`).
8. Creating a room pointing to a non-existent `propertyId: "ghost-prop"`.
9. Updating `ownerId` on an existing booking from `u1` to `u2`.
10. Updating a `cancelled` booking back to `confirmed` (terminal state lock).
11. Updating a guest with a 5KB `firstName` (value poisoning).
12. Deleting or mutating `/test/connection` or any undeclared collection path.
