# KurdBarber Multi-Barber Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` may only be read, created, or updated by its owner (`request.auth.uid == userId`) or a verified admin. No client listing is permitted.
2. A `BarberShop` at `/barberShops/{ownerId}` contains zero email/phone PII. Any verified user can create and manage ONLY their own shop document where `ownerId == request.auth.uid`. Active shops are publicly browsable; inactive shops are readable only by their owner or an admin. The `services` array is strictly bounded (`1 <= size <= 12`).
3. A `BarberSlot` at `/barberSlots/{slotId}` stores zero PII (`shopOwnerId`, `date`, `time`, `bookingId`, `active`, `createdAt`). Creation requires an atomic matching `Booking` document in the same batch whose `clientId == request.auth.uid`.
4. A `Booking` at `/bookings/{bookingId}` references an existing `/barberShops/{shopOwnerId}`, requires `clientId == request.auth.uid`, initial `status == 'pending'`, server timestamps, and `existsAfter()` confirming its `barberSlots/{slotId}` lock. Only the client, the shop owner (`shopOwnerId`), or a verified admin can read it.
5. Terminal booking statuses (`completed` or `cancelled`) cannot be reopened by clients. Shop owners can confirm, complete, or cancel their shop's bookings.
6. A `Conversation` at `/conversations/{conversationId}` uses deterministic ID `${clientId}_${shopOwnerId}` and stores zero email/phone PII. Only the `clientId`, `shopOwnerId`, or verified admin can read or update it.
7. A `Message` at `/conversations/{conversationId}/messages/{messageId}` is immutable after creation, enforces `senderRole` matching client vs shop owner/admin identity, and requires atomically updating parent `lastMessageAt == request.time`.
8. Admin email bootstrap (`rayanshelby7878@gmail.com`) strictly requires `request.auth.token.email_verified == true`.

## 2. Attack Scenarios Verified
- Spoofing another barber's `ownerId` on `/barberShops/{otherUid}` -> DENIED.
- Injecting shadow fields (`isVerified`, `rating`) into `/barberShops` -> DENIED (`hasOnly`).
- Flooding `/barberShops.services` with 50 entries -> DENIED (`size() <= 12`).
- Reading another shop's `/bookings` -> DENIED (`resource.data.shopOwnerId == request.auth.uid`).
- Self-confirming a booking on creation -> DENIED (`incoming().status == 'pending'`).
- Orphan booking without atomic slot lock -> DENIED (`existsAfter`).
- Spoofing `senderRole: 'barber'` as a client -> DENIED.
- Reading another user's private `/conversations/{id}/messages` -> DENIED (Master Gate).
- Unverified email claiming admin status -> DENIED (`isVerified()`).
- Reopening cancelled booking as client -> DENIED (terminal state lock).
