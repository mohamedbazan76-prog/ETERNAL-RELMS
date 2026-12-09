# Eternal Realms — Firestore Security Specification

## 1. Data Invariants
1. **Character Ownership**: A character document at `/characters/{characterId}` can only be created, read, updated, or deleted by the authenticated user whose `request.auth.uid == ownerUid`, where `characterId` matches `request.auth.uid` (legacy primary slot) or `^ch_[a-zA-Z0-9_-]{1,125}$` (multi-character slots owned by `request.auth.uid`).
2. **No Shadow / Unknown Fields**: Character creates must satisfy `keys().hasAll(...) && keys().hasOnly(...)`; character updates enforce `diff(resource.data).affectedKeys().hasOnly(...)` so unknown fields are always rejected without breaking legacy documents.
3. **Immutable Audit & Monotonic Save Sequence**: `ownerUid` and `createdAt` on `/characters/{characterId}`, `leaderUid` and `createdAt` on `/guilds/{guildId}`, and `uid` and `joinedAt` on `/guilds/{guildId}/members/{memberUid}` cannot change after creation (except one-time `createdAt` backfill if missing/non-timestamp on legacy doc). When `saveSeq` is present as an `int` on `/characters/{characterId}`, updates enforce `incoming().saveSeq >= existing().saveSeq`.
4. **Server Timestamp Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update.
5. **Bounded Progression & Wealth Per Write**:
   - Update increases per write are capped using easy-to-tune helper functions in `firestore.rules`:
     - `maxLevelGainPerWrite = 10`
     - `maxXpGainPerWrite = 50000`
     - `maxGoldGainPerWrite = 250000`
     - `maxBankGoldGainPerWrite = 250000`
   - Create caps block absurd initial injections (`level <= 100`, `xp <= 500000`, `gold <= 250000`, `bankGold <= 250000`).
6. **Bounded Containers, Stacks & Types**:
   - `backpack` `<= 24` slots, `depot` `<= 40` slots, with first/last item shape validation (`uid`, `itemId`, `qty` `1..100`), `ammoCount` `0..100`, `blessings` `0..5`.
   - `skills` validates all 7 skills (`magic`, `sword`, `axe`, `club`, `distance`, `shielding`, `fishing`), `appearance` validates presets, `zone` validates all 14 zones, `floor` `[-3..0]`.
7. **Master Gate on Subcollections**: `/guilds/{guildId}/members/{memberUid}` verifies parent guild existence and restricts edits to the member or guild leader.

## 2. Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Character Read/Create**: `GET /characters/userA` or `CREATE` with `auth == null`.
2. **Cross-User Read/Update/Delete**: `GET`/`UPDATE`/`DELETE` signed in as `userB` on `userA`'s character.
3. **Identity Spoofing**: `CREATE` with `ownerUid: "userA"` as `userB`, or changing `ownerUid` on update.
4. **Shadow / Unknown Field Injection**: `CREATE` or `UPDATE` adding `isAdmin: true` or any non-schema key.
5. **Save Sequence Regression**: `UPDATE` with `saveSeq < existing().saveSeq`.
6. **Per-Write Cheat Jumps**: `UPDATE` jumping `level` by `> 10`, `xp` by `> 50000`, `gold` by `> 250000`, or `bankGold` by `> 250000`, or `CREATE` with `level: 500` / `gold: 999999999`.
7. **Backpack & Depot Flood / Invalid Stacks**: `backpack.size() > 24`, `depot.size() > 40`, item `qty <= 0` or `qty > 100`, `ammoCount > 100`, `blessings > 5`.
8. **Client Timestamp Tampering**: `createdAt` or `updatedAt` != `request.time`.
9. **Unauthorized Guild Charter Edit / Self-Promotion / Orphan Member**: Non-leader modifying guild description/name, promoting self to leader, or creating member under missing guild.
