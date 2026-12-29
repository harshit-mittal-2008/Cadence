# Security Specification — Cadence Kanban Workspace

## 1. Data Invariants & Master Gate Relationships

- **PII Isolation**: User email addresses live strictly in `/users/{userId}/private/info`, accessible only when `request.auth.uid == userId`. `/users/{userId}` holds only `uid`, `displayName`, and `photoURL`.
- **Board Membership Master Gate**: Access to every board, task, comment, and AI chat message is governed by the existence of `/boards/{boardId}/members/{request.auth.uid}`. Removing a member instantly revokes access to all subcollections.
- **No Global Listing**: `/boards`, `/boardInvites`, and `/users` explicitly disallow blanket `list` queries. Users list their own boards via `/users/{request.auth.uid}/boardRefs`.
- **Controlled Team Join**: Users can only self-create `/boards/{boardId}/members/{uid}` as `editor` by supplying an active `inviteCodeUsed` matching `/boardInvites/{code}` whose `boardId` equals `{boardId}` and `active == true`. Owner bootstrap requires `getAfter(/boards/{boardId}).data.ownerId == request.auth.uid`.
- **Kanban Column Transitions**: Unlike terminal financial records, `completed` is a movable Kanban column so users can re-open tasks back into `in_progress`, `todo`, or `backlog`. All other invariants (`createdBy`, `createdAt`, key allowlists, size bounds, server timestamps) remain strictly enforced.

## 2. The "Dirty Dozen" Attack Payloads

1. **Identity Spoofing (Board Create)**: Creating `/boards/b1` with `ownerId: "victimUid"` when `request.auth.uid == "attackerUid"`. → *Must fail (`incoming().ownerId == request.auth.uid`).*
2. **Unverified Email Write**: Creating a task with `request.auth.token.email_verified == false`. → *Must fail (`isVerified()` gate).*
3. **Shadow Field Injection**: Updating a task with `{ title: "Hi", isAdmin: true, updatedAt: serverTimestamp() }`. → *Must fail (`affectedKeys().hasOnly(...)` and `hasOnly(...)` schema check).*
4. **PII Leak Read**: Reading `/users/victimUid/private/info` as `attackerUid`. → *Must fail (`isOwner(userId)`).*
5. **Blanket Board Listing**: Querying `collection(db, 'boards')` without membership. → *Must fail (`allow list: if false;`).*
6. **Unauthorized Invite Code Enumeration**: Querying `collection(db, 'boardInvites')`. → *Must fail (`allow list: if false;`).*
7. **Self-Promote to Owner on Join**: Creating `/boards/b1/members/attackerUid` with `role: "owner"` on another user's board. → *Must fail (owner bootstrap requires `getAfter` ownerId match).*
8. **Fake Invite Code Join**: Creating `/boards/b1/members/attackerUid` with `role: "editor"` and `inviteCodeUsed: "FAKECODE"`. → *Must fail (`exists()` + `active == true` + `boardId == boardId`).*
9. **Resource Exhaustion / ID Poisoning**: Creating a task with document ID length `> 128` or containing `$#/` or `title` length `> 120`. → *Must fail (`isValidId()` + `.size()` caps).*
10. **Unbounded Array Bomb**: Updating a task with `subtasks` array containing 500 entries or non-map first element. → *Must fail (`subtasks.size() <= 20` and `subtasks[0] is map`).*
11. **Timestamp Forgery**: Creating a comment or task with a client-supplied past `createdAt` instead of `request.time`. → *Must fail (`incoming().createdAt == request.time`).*
12. **Immutable Field Mutation**: Updating a task's `createdBy` or a board's `ownerId`. → *Must fail (`incoming().createdBy == existing().createdBy`, `incoming().ownerId == existing().ownerId`).*

## 3. Verification Note

Rules are linted with `@firebase/eslint-plugin-security-rules` in `eslint.config.mjs` before finalizing `firestore.rules` and deploying via `fax.DeployRules`.
