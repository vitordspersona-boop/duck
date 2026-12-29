# Security Specification — Nosso Estudo

## 1. Data Invariants
1. **User Isolation (`users/{userId}`)**: Only the verified authenticated owner (`request.auth.uid == userId`) can read or write their own profile document. No listing allowed.
2. **Space Ownership & Membership (`spaces/{spaceId}`)**: A space has an immutable `ownerUid` and an optional `partnerUid`. Only `ownerUid` or `partnerUid` may read or list the space. Only `ownerUid` may delete the space.
3. **Invite Lookup (`invites/{inviteCode}`)**: Get-only by signed-in verified users who know the exact code (`allow list: if false`). Only the space owner can create or delete the invite document, and on create the referenced `spaceId` must exist and belong to `request.auth.uid`.
4. **Partner Join Integrity**: A verified user who is not yet a member may update `partnerUid` ONLY when `existing().partnerUid == ""`, `incoming().partnerUid == request.auth.uid`, `affectedKeys().hasOnly(['partnerUid', 'updatedAt'])`, and the invite doc exists and points to `spaceId`.
5. **Master Gate on Subcollections**: Access to `subjects`, `sessions`, and `activeTimers` requires `isSpaceMember(spaceId)` (verified via `get()` on `/spaces/{spaceId}`).
6. **Subject Referential Integrity**: Creating a `StudySession` verifies via `exists()` that `/spaces/{spaceId}/subjects/{subjectId}` exists.
7. **Strict Validation & Immutable Fields**: Every `create` and `update` enforces `hasAll` + `hasOnly` / `affectedKeys().hasOnly(...)`, strict types, size bounds, regex IDs, and `request.time` timestamps.

## 2. The "Dirty Dozen" Malicious Payloads
1. **Identity Spoofing on User Profile**: Create `/users/victimUid` with `uid: "victimUid"` signed in as `attackerUid`. Expected: `PERMISSION_DENIED`.
2. **Privilege Escalation / Ghost Field on Space**: Create `/spaces/sp1` with extra key `isAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **Overwriting Existing Partner**: Signed in as `intruderUid`, update `/spaces/sp1` where `partnerUid == "gfUid"` to `partnerUid: "intruderUid"`. Expected: `PERMISSION_DENIED`.
4. **Owner Hijack on Space Update**: Signed in as `partnerUid`, update `/spaces/sp1` changing `ownerUid`. Expected: `PERMISSION_DENIED`.
5. **Blanket Space Listing**: Unauthenticated or arbitrary list query on `/spaces` without matching `ownerUid` or `partnerUid`. Expected: `PERMISSION_DENIED`.
6. **Scraping Invite Codes**: Execute `list` on `/invites`. Expected: `PERMISSION_DENIED`.
7. **Orphan Subject Injection**: Create `/spaces/nonexistent/subjects/sub1` or as non-member. Expected: `PERMISSION_DENIED`.
8. **ID Poisoning**: Create `/spaces/sp1/subjects/<130-char-invalid-id!@#>` with oversized/invalid characters. Expected: `PERMISSION_DENIED`.
9. **Value Poisoning on Session Duration**: Create `/spaces/sp1/sessions/s1` with `durationMinutes: 999999` or string `"60"`. Expected: `PERMISSION_DENIED`.
10. **Forged Timestamp**: Create `/spaces/sp1/sessions/s1` with client `createdAt` not equal to `request.time`. Expected: `PERMISSION_DENIED`.
11. **Shadow Field on ActiveTimer**: Update `/spaces/sp1/activeTimers/partner1` with extra field `hacked: true`. Expected: `PERMISSION_DENIED`.
12. **Unverified Email Write**: Attempt any write when `request.auth.token.email_verified == false`. Expected: `PERMISSION_DENIED`.
