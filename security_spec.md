# Security Specification — project1 Multiplayer Sudoku

## Data Invariants
1. No PII (email, phone, address) is stored in `/rooms` or `/rooms/{roomCode}/players`.
2. Every write requires an authenticated, email-verified Firebase user (`request.auth != null && request.auth.token.email_verified == true`).
3. `/rooms` forbids `list` queries entirely — players may only `get` a specific room by its exact 6-character uppercase code.
4. A room supports at most `8` players (`maxPlayers == 8`) and requires at least `2` players (`minPlayers == 2`) to transition from `lobby` to `playing`.
5. Room `hostUid`, `code`, `createdAt`, `maxPlayers`, and `minPlayers` are immutable after creation.
6. Only the room host (`existing().hostUid == request.auth.uid`) can start a match (`lobby -> playing`) or reset a finished round back to `lobby` (`finished -> lobby` with `roundNumber + 1`).
7. Joining/leaving a room atomically updates `playerCount` (`+1`/`-1`) and creates/deletes the caller's own `/rooms/{roomCode}/players/{request.auth.uid}` document in the same batch (`existsAfter` / `!existsAfter`).
8. A player document can only be created, updated, or deleted by the matching user (`playerUid == request.auth.uid`).
9. Winner fields (`winnerUid`, `winnerName`, `winnerTimeSeconds`) can only be claimed once when transitioning `playing -> finished`, and `winnerUid` must equal `request.auth.uid`.
10. All timestamps (`createdAt`, `updatedAt`, `joinedAt`, `startedAt`) must match `request.time`.

## Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated room create**: `auth: null`, create `/rooms/AB12CD`.
2. **Unverified email write**: `email_verified: false`, create `/rooms/AB12CD`.
3. **Room scraping list query**: `list /rooms`.
4. **Shadow/ghost field on room create**: add `isAdmin: true` to `/rooms/AB12CD`.
5. **Host spoofing on room create**: set `hostUid: "victim_uid"` while signed in as `"attacker_uid"`.
6. **Over-capacity join**: join when `playerCount == 8` (attempt `playerCount: 9`).
7. **Solo match start**: host attempts `lobby -> playing` while `playerCount == 1`.
8. **Non-host match start**: guest attempts `lobby -> playing`.
9. **Spoofed winner claim**: player sets `winnerUid: "other_uid"` when finishing.
10. **Winner overwrite**: player attempts to overwrite `winnerUid` after `status == "finished"`.
11. **Cross-player vote tampering**: player A attempts to update `/rooms/AB12CD/players/playerB`.
12. **Client-forged timestamp / oversized puzzle**: pass `updatedAt: 2099-01-01` or `puzzle` with length != 81 while playing.
