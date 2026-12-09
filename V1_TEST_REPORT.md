# Eternal Realms — V1 Verification & Audit Report

**Audit Date:** 2026-11-18  
**Environment:** Live local authoritative Node.js + WebSocket server (`http://localhost:3000`, `ws://localhost:3000/ws`) + Headless Chromium WebGL2 (`chrome-headless-shell` via CDP) + TypeScript (`tsc --noEmit`) + Vite Production Build (`npm run build`).  
**Policy:** Every result below reflects a real executed test or visual inspection — zero simulated or faked checks.

---

## 1. Minimap & `click_move` Server/Client Audit

| # | Audit Check | Status | Measured Result / Evidence |
|---|---|---|---|
| 1.1 | Server validates destination within map bounds | **PASS** | `click_move` with `(999, 999)` rejected immediately by server (`[-WORLD_RADIUS + 2, WORLD_RADIUS - 2]`): returned `{"type":"path_preview","path":[],"rejected":"out_of_bounds"}`. |
| 1.2 | Server validates destination is walkable | **PASS** | `click_move` to blocked water tile `(0, 0)` (`isWalkableWorld(0,0) === false`) rejected immediately: returned `{"type":"path_preview","path":[],"rejected":"blocked_tile"}`. Also confirmed on live mobile tap on Guild Hall wall `(9, 17)` (properly rejected instead of snapping into walls). |
| 1.3 | Rate limit `click_move` (max 2/sec per player) | **PASS** | Burst of 5 `click_move` messages sent in `<50ms` over live WS: **2 accepted**, **3 rejected** with `rejected: "rate_limited"` (sliding 1000ms window per player in `server.ts`). |
| 1.4 | Cap A* search cost so client cannot overload server | **PASS** | Server caps `click_move` A* expansion at `MAX_CLICK_MOVE_ASTAR_NODES = 2400`. All **11/11** world landmarks route cleanly under the 2400 cap (max landmark latency **5.51 ms**; worst-case corner-to-corner `(-95,-95) -> (95,95)` bounded at **31.34 ms**). |
| 1.5 | Path speed equals normal walk speed (no teleport / speed hack) | **PASS** | Live auto-walk speed measured over 1.05s WS ticks: **7.73 m/s** vs configured normal walk speed **7.80 m/s** (10.6 m/s only with active Swiftness/Windstride Boots). Manual `move` teleport attempt to `(80, 80)` clamped by server elapsed-time guard (`moveSpeed * elapsedSec * 1.25`), actual step bounded to **3.97 m**. |
| 1.6 | Manual input cancels auto-walk immediately | **PASS** | `GameEngine.tick()` sends manual `move` with 0ms throttle delay on first frame of manual input (`manualJustStarted`). Server immediately clears `clickPath` and emits `{"type":"path_preview","path":[]}`. Measured post-cancel drift over 350ms: **0.0000 m**. |
| 1.7 | Fog-of-war & waypoint flags save compactly | **PASS** | Grid `104×104` (10,816 tiles) stored as 1-bit-per-tile bitmask: **1,352 bytes raw** / **1,804 bytes base64** (`er_automap_v1_<id>` in `localStorage`). Max 12 custom flags JSON (`er_mapflags_v1_<id>`): **692 bytes**. Total local storage: **2,496 bytes** (~2.44 KB). **0 bytes** added to Firestore `/characters/{uid}` documents. |
| 1.8 | Minimap taps do not conflict with mobile joystick / camera drag | **PASS** | Verified in `390×844` mobile Chromium emulation with real CDP touch events (`Input.dispatchTouchEvent`): `touch-action: none` applied, `stopPropagation()` on touch/pointer/mouse/wheel on minimap & full map modal, **0** touch events leaked to underlying WebGL canvas (`glTouchCount: 0`), `autoWalkActive: true` triggered cleanly on tap, and mobile HUD overflow fixed (`maxRight: 382px <= 390px`). |

### Landmark A* Routing Breakdown (2400 Node Cap)
- `temple`: OK (15 waypoints, 5.51 ms)
- `shop`: OK (10 waypoints, 0.41 ms)
- `vault`: OK (13 waypoints, 0.88 ms)
- `bank`: OK (10 waypoints, 0.46 ms)
- `guild_hall`: OK (9 waypoints, 0.59 ms)
- `fountain`: OK (9 waypoints from `(15, 15)` to `(3, 5)`, walkable)
- `mireworm_hollow`: OK (20 waypoints, 0.82 ms)
- `ironjaw_bastion`: OK (32 waypoints, 0.71 ms)
- `ashen_necropolis`: OK (32 waypoints, 3.19 ms)
- `ember_span`: OK (19 waypoints, 0.17 ms)
- `embercrag_cavern`: OK (34 waypoints, 0.37 ms)

---

## 2. Original Eternal Realms Naming Audit (Zero Tibia-Derived User-Facing Names)

**Status:** **PASS** (All user-facing names renamed; all internal IDs preserved for Firestore save compatibility.)

### Key Renames Verified
- **Landmarks & Zones:** `Eldoria (Thais)` → `Eldoria Citadel`, `Eldoria Depot` → `Eldoria Vault`, `Rotworm Cave` → `Mireworm Hollow`, `Orc Fort` → `Ironjaw Bastion`, `Undead Graveyard` → `Ashen Necropolis`, `Dragon River / Bridge` → `Ember River / Ember Span`, `Dragon Lair` → `Embercrag Cavern`.
- **Monsters:** `Rotworm` → `Mireworm` (ID `rotworm` preserved), `Cyclops Titan` → `Stoneback Giant` (ID `cyclops_titan` preserved).
- **Spells & Sigils:** `Exura` → `Solis Mend` (`Mend`), `Exori` → `Steel Tempest` (`Cleave`), `Utani Hur` → `Gale Stride` (`Swift`), `Exeta Res` → `Iron Oath` (`Provoke`), `Exevo Flam Hur` → `Cinder Surge` (`Flame`), `Exori Vis` → `Arc Bolt` (`Bolt`), `Utamo Vita` → `Aether Ward` (`Ward`), `Exori Frigo` → `Frost Lance` (`Frost`), `Exura Sio` → `Verdant Grace` (`Grace`), `Exevo Tera Hur` → `Bramble Rift` (`Thorns`), `Exori Con` → `Phantom Lance` (`Lance`), `Exori San` → `Radiant Arrow` (`Solar`), `Sudden Death Rune (SD)` → `Voidbolt Sigil` (`Void`), `Great Fireball Rune (GFB)` → `Pyreblast Sigil` (`Pyre`).
- **Equipment:** `Spike Sword` → `Ironfang Blade`, `Bright Sword` → `Sunsteel Blade`, `Dragon Slayer` → `Wyrmcleaver Greatsword`, `Dwarven Axe` → `Forgeguard Battleaxe`, `Fire Axe` → `Cinderfang Axe`, `Morning Star` → `Starspire Mace`, `Skull Staff` → `Ossuary Staff`, `Elvish Bow` → `Sylvan Longbow`, `Composite Hornbow` → `Recurve Warbow`, `Wand of Vortex` → `Stormspire Wand`, `Wand of Inferno` → `Cinderheart Wand`, `Snakebite Rod` → `Venomroot Rod`, `Hailstorm Rod` → `Glacierfang Rod`, `Wooden Shield` → `Oakheart Buckler`, `Dwarven Shield` → `Ironcrest Kite Shield`, `Dragon Shield` → `Emberscale Shield`, `Mastermind Shield` → `Aegis of Eldoria`, `Leather Helmet` → `Scout Hood`, `Crown Helmet` → `Sovereign Helm`, `Studded Armor` → `Ranger Brigandine`, `Plate Armor` → `Vanguard Cuirass`, `Blue Robe` → `Astral Silk Vestment`, `Knight Armor` → `Champion Plate`, `Dragon Scale Mail` → `Wyrmscale Hauberk`, `Plate Legs` → `Vanguard Greaves`, `Leather Boots` → `Wayfarer Boots`, `Boots of Haste` → `Windstride Boots`, `Platinum Amulet` → `Starlight Talisman`, `Ring of Healing` → `Signet of Renewal`.
- **UI & Metadata:** Removed all "Tibia-style", "Thais", "SQM", "SD", "GFB", "Exura", and "Depot" labels from `index.html`, `metadata.json`, `src/App.tsx`, `src/components/MinimapOverlay.tsx`, `src/shared/worldGrid.ts`, `src/shared/gameData.ts`, `src/game/GameEngine.ts`, `src/game/worldBuilder.ts`, `src/game/models.ts`, and `server.ts`.
- **Grep Verification:** Case-insensitive grep confirmed **0 user-visible matches**; only preserved internal IDs (`rotworm`, `cyclops_titan`, `exura`, `exori`, `sd_rune`, `gfb_rune`, `dwarven_shield`, `dwarven_axe`, `wand_of_vortex`, `snakebite_rod`, etc.) remain in code for backward-compatible character saves.

---

## 3. 3D Equipment Attachment Audit & Vocation Screenshots

**Prior Status:** Previously incomplete — `createCharacterModel` rendered static vocation defaults and ignored equipped item IDs.  
**Current Status:** **IMPLEMENTED & VERIFIED (PASS)**

### Implementation Summary
- `server.ts` broadcasts `weaponId`, `shieldId`, `armorId`, `headId`, `legsId`, and `bootsId` on every `NetworkPlayer` in `world_tick` and `init`.
- `src/game/models.ts` dynamically constructs distinct procedural 3D meshes per equipped item ID (swords, battleaxes, maces/staves, curved bows + quiver, elemental crystal wands/rods, buckler/kite/ember/tower shields, cuirass/plate/wyrmscale/vestment/brigandine torso + pauldrons + capes, helmets/hoods, and winged Windstride Boots) and provides `disposeActorRig()` for leak-free GPU disposal on gear swaps.
- `src/game/GameEngine.ts` tracks an equipment signature (`equipSig`) per player rig and dynamically rebuilds & disposes the 3D rig whenever any equipped slot changes.
- **Live WS Equip/Unequip Swap Test:** Unequipping `dwarven_shield` broadcast `shieldId: undefined`; re-equipping broadcast `shieldId: "dwarven_shield"` (**PASS**).

### Live Headless Chromium Visual Verification (All 4 Vocations + Mobile)
All screenshots were captured against live `http://localhost:3000` and visually inspected:
- **Knight** (`vocation_knight.png`): **PASS** — Ironfang Blade (steel blade + gold crossguard) in right hand, Ironcrest Kite Shield in left hand, silver Vanguard Cuirass + steel pauldrons + crimson cape + Scout Hood visible.
- **Sorcerer** (`vocation_sorcerer.png`): **PASS** — Stormspire Wand (glowing cyan crystal staff) in right hand, Oakheart Buckler in left hand, Astral Silk Vestment + Scout Hood visible.
- **Druid** (`vocation_druid.png`): **PASS** — Venomroot Rod (glowing emerald crystal rod) in right hand, Oakheart Buckler in left hand, Astral Silk Vestment with gold sash trim + Scout Hood visible.
- **Paladin** (`vocation_paladin.png`): **PASS** — Sylvan Longbow (curved bow + string) in left hand, back quiver, Ranger Brigandine + azure pauldrons + Scout Hood + Wayfarer Boots visible.
- **Mobile 390×844** (`mobile_minimap_audit.png`): **PASS** — Full HUD fits cleanly within 390px (`maxRight: 382px`), real touch tap on minimap triggers `Auto-walking` with emerald A* path preview and `glTouchCount: 0`.

---

## 4. Build & Static Type Check

- `npm run build` (`compile_applet`): **PASS**
- `npm run lint` (`tsc --noEmit`): **PASS** (0 errors)
