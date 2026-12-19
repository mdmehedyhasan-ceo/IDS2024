# IDS Multi-User & RBAC Security Specification

## 1. Data Invariants
1. **Shared Society + Strict RBAC**: All shared IDS society records live under `/societies/ids_main/...`. Access requires an authenticated, email-verified user AND an `accountStatus == 'active'` record in `/societies/ids_main/users/{uid}` (except bootstrapping super-owners `md.mehedyy@gmail.com` and `mehedy.official@gmail.com`).
2. **No Self-Assigned Roles**: Regular users creating their `/societies/ids_main/users/{uid}` record may ONLY create `role: 'member'`, `accountStatus: 'pending'`, `linkedMemberId: ''` (unless consuming an Owner-created email invite in `/societies/ids_main/invites/{email}`). Only `owner` can assign `'accounts'` or `'owner'` roles or activate pending users.
3. **Accounts Approval Workflow**: Users with `role == 'member'` may ONLY create payments with `status == 'pending_approval'`, `submittedByUid == request.auth.uid`, and empty approval fields (`approvedByUid == ''`). Only `accounts` or `owner` may transition `pending_approval` -> `active` (approved) or `rejected`.
4. **PII Isolation**: `/societies/ids_main/userProfiles/{userId}` is strictly readable and writable only by `request.auth.uid == userId`. `/societies/ids_main/documents` is strictly restricted to `accounts` and `owner`.
5. **Immutable Audit Fields & Server Timestamps**: `societyId`, `recordId`, `submittedByUid`, and `createdAt` are immutable after creation; `createdAt` / `updatedAt` must equal `request.time`.
6. **No Member Deletion**: `members` documents cannot be deleted (`allow delete: if false`).

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/societies/ids_main/payments/p1` -> DENIED.
2. Unverified email (`email_verified: false`) creating user doc -> DENIED.
3. Self-assigned privilege escalation: non-owner creating `/societies/ids_main/users/{uid}` with `role: 'accounts'` or `role: 'owner'` or `accountStatus: 'active'` without an Owner invite -> DENIED.
4. Self-promotion on update: user updating their own `role` or `accountStatus` in `/societies/ids_main/users/{uid}` -> DENIED.
5. Pending/suspended user listing `/societies/ids_main/members` or `/societies/ids_main/payments` -> DENIED.
6. Member bypassing Accounts approval: creating a payment with `status: 'active'` -> DENIED.
7. Member approving their own pending payment (`pending_approval` -> `active`) -> DENIED.
8. Cross-user PII snooping: user B reading `/societies/ids_main/userProfiles/{userA}` -> DENIED.
9. Accounts role trying to assign roles or edit `/societies/ids_main/invites` -> DENIED.
10. Negative payment amount (`amount: -2000`) or invalid `status` enum -> DENIED.
11. Attempting to delete a member (`/societies/ids_main/members/mem_01`) -> DENIED.
12. Ghost/shadow field injection or faking `updatedAt != request.time` -> DENIED.
