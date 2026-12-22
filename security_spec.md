# Royal Threads — Firestore Security Specification

## 1. Data Invariants

1. Public visitors may only `get` or `list` `products` where `status == 'published'`.
2. Public visitors may only `get` or `list` `promotions` where `isApproved == true && isActive == true`.
3. Public visitors may only `get` or `list` `reviews` where `verified == true && status == 'approved'`.
4. New reviews submitted by authenticated users MUST start with `verified == false`, `status == 'pending'`, and `authorId == request.auth.uid`.
5. `newsletter_subscriptions/{subId}` holds PII (`email`) and is NEVER readable or listable by non-admins. Every creation MUST atomically create `newsletter_index/{subId}` via `existsAfter()`.
6. `users/{userId}` holds PII (`email`, `phone`, `defaultAddress`) and is readable/updatable only by the verified owner or admin. Customers cannot elevate `role`.
7. `users/{userId}/bag/{itemId}` requires an existing referenced `/products/{productId}` document on create/update and belongs exclusively to `userId`.
8. `contact_inquiries/{inquiryId}` accepts validated `status == 'open'` creations and restricts reads/updates/deletes exclusively to admins.
9. `admins/{userId}` is read-only for the owning authenticated user; writes are forbidden via client SDKs.
10. All timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`. All document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` chars.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Review Create**: Authenticated user A creates review with `authorId: "user_B"`. → `PERMISSION_DENIED`.
2. **Self-Verified Review Attack**: Customer creates review with `verified: true, status: "approved"`. → `PERMISSION_DENIED`.
3. **Privilege Escalation on Profile Create**: Customer creates `/users/u1` with `role: "admin"`. → `PERMISSION_DENIED`.
4. **Role Tampering on Profile Update**: Customer updates `/users/u1` setting `role: "admin"`. → `PERMISSION_DENIED`.
5. **Shadow Field Injection on Inquiry**: Visitor submits inquiry with extra key `isResolved: true`. → `PERMISSION_DENIED`.
6. **Non-Admin Draft Product Read**: Public visitor reads product with `status: "draft"`. → `PERMISSION_DENIED`.
7. **Non-Admin Expired/Unapproved Promo Read**: Public visitor lists promotions without `isApproved == true && isActive == true`. → `PERMISSION_DENIED`.
8. **PII Leak on Newsletter List**: Non-admin runs `list` on `/newsletter_subscriptions`. → `PERMISSION_DENIED`.
9. **Orphaned Newsletter Write**: Attacker creates `/newsletter_subscriptions/abc` without matching `/newsletter_index/abc` in the same batch. → `PERMISSION_DENIED`.
10. **PII Read on Another User**: User A reads `/users/user_B`. → `PERMISSION_DENIED`.
11. **Oversized ID Poisoning**: Attacker creates `/contact_inquiries/<200-char-string>` or `/contact_inquiries/bad$id`. → `PERMISSION_DENIED`.
12. **Timestamp Forgery / Bag Orphan**: User writes bag item pointing to nonexistent `productId` or forged `updatedAt` in the past. → `PERMISSION_DENIED`.
