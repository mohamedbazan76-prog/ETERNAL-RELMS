# Eternal Realms — Modular Development Progress & Android Architecture

## Architecture Overview
Eternal Realms is structured as a modular, mobile-first 3D MMORPG built for Android smartphones (installable PWA + Capacitor Android APK/AAB ready) with seamless desktop keyboard/mouse support.

### Module Breakdown
1. **Shared Simulation & Data (`src/shared/gameData.ts`)**
   - Vocations: `Knight`, `Sorcerer`, `Druid`, `Paladin` with independent HP/MP curves, attack ranges, and vocation spellbooks.
   - 30+ Equipment, Potion, Rune (`SD`, `GFB`), and Monster Loot definitions.
   - 11 Monster archetypes across 4 seamless world zones (`Eldoria Citadel`, `Greenwood Forest`, `Ancient Ruins`, `Dark Cave`).
   - Deterministic `groundHeightAt(x, z)` terrain height and `isInSafeZone(x, z)` protection zone logic shared between client Three.js and authoritative Node.js server.

2. **Authoritative Multiplayer Server (`server.ts`)**
   - Express + WebSocket (`ws` on `/ws`) running on port 3000.
   - 10Hz authoritative tick managing shared monster AI (idle patrol, aggro, chase, leash, attacks, death, loot drops, respawn), server-verified auto-attacks, spell/rune casting, mana shield, haste, independent skill advancement, Party Shared XP, PvP skulls, atomic player-to-player Trading, and Global/Party/Guild chat.

3. **Three.js Mobile-Optimized 3D Engine (`src/game/`)**
   - `materials.ts`: 100% procedural PBR `CanvasTexture` surfaces (cobblestone, stone brick, sandstone, obsidian, timber, water, contact shadows) with `SRGBColorSpace` and anisotropic filtering.
   - `models.ts`: Composite 5–12 part procedural `THREE.Group` models for all 4 vocations, 11 monsters, glowing treasure loot bags, and Eldoria NPCs (*Master Aldric*, *Merchant Elara*) with invisible layer-1 tap hit proxies.
   - `worldBuilder.ts`: Vertex-colored rolling terrain, Eldoria Citadel plaza & fountain, `InstancedMesh` Greenwood conifers, Ancient Ruins sandstone colonnade & obelisk, Dark Cave obsidian crags & glowing crystals, and natural perimeter cliffs.
   - `GameEngine.ts`: `ACESFilmicToneMapping`, `RoomEnvironment` IBL, warm/cool 3-point lighting, exponentially damped third-person camera with touch drag & pinch-zoom, tap-to-target raycasting, adjustable `low | medium | high` mobile graphics presets, and software-WebGL pacing.
   - `audio.ts`: Zero-asset procedural Web Audio API sound effects synthesizer.

4. **Firebase Auth & Cloud Firestore Persistence (`src/services/firebase.ts`, `firestore.rules`, `firebase-blueprint.json`)**
   - Google Sign-In (`signInWithPopup`) with Guest instant-play fallback.
   - Persistent `/characters/{uid}` profiles and `/guilds/{guildId}` + `/members/{uid}` subcollections secured by Eight-Pillar Firestore security rules linted with `@firebase/eslint-plugin-security-rules`.

5. **Android-First Mobile HUD & PWA Packaging (`src/components/`, `vite.config.ts`, `capacitor.config.ts`)**
   - Left-thumb multi-touch `VirtualJoystick`, viewport touch-drag camera, right-thumb combat arc (`Attack`, `Exura`, vocation spells, `SD`/`GFB` runes, `Next Target`, contextual `Loot`), slide-up mobile drawers (`Inventory`, `Shop`, `Skills/Quests`, `Social/Party/Guilds/Trade`, `Graphics/PWA Settings`).
   - Web App Manifest (`standalone`), service worker precaching (`vite-plugin-pwa`), PNG icons (192x192, 512x512, maskable 512x512, 180x180), in-app `PWAInstallButton`, and `capacitor.config.ts` ready for `npx cap add android && npm run build && npx cap sync android`.

6. **Tibia-Style 3D Tile-Grid World & Server-Authoritative Combat Add-On (`src/shared/worldGrid.ts`, `worldBuilder.ts`, `server.ts`, `GameEngine.ts`, `App.tsx`)**
   - **104×104 SQM Tile Grid & 3 Elevation Levels (`-1`, `0`, `+1`)**: Deterministic walkable/blocker map with stairs-only level transitions, Bresenham Line-of-Sight (`hasLineOfSight`), and 8-directional A* pathfinding (`findPathWorld`) with corner-cutting prevention.
   - **Thais-Inspired Central City (Eldoria)**: Cutaway stone buildings visible from isometric view — raised **Temple** (+1 with stairs), **Depot** with lockers, **Armory Shop**, **Royal Bank**, raised **Guild Hall** (+1 with banners), central fountain, narrow cobblestone streets, and 4 cardinal city gates.
   - **4 Classic Hunting Zones**: **Rotworm Cave** (east sunken `-1` winding corridors with segmented 3D Rotworms), **Orc Fort** (north palisade fortress, moat & raised warlord platform), **Undead Graveyard** (west fenced crypts & mausoleum), and **Dragon Lair** (south river, bridge, basalt canyon & raised Dragon Roost).
   - **Top-Down 3D Isometric Camera & Dual Movement**: Default 55° angled isometric camera with zoom and optional rotation; supports both **Click-to-Move** (A* around walls/trees/water, cancels active follow) and **WASD / Arrow Keys / Touch Virtual Joystick**.
   - **Server-Authoritative Target, Chase, Kite & 2s Turn Combat**:
     - Left-click selects target (red ring + HP bar + name); Right-click / `Space` / Attack button initiates attacking; `ESC` clears target.
     - **Knight** (`1.9m` melee) relentlessly chases enemies through corridors, up stairs, and around walls via server-side A* pathfinding when **Follow / Chase Opponent** is active, or holds position in **Stand** mode.
     - **Paladin / Sorcerer / Druid** (`6.5–7.0m` range) path until in range + LOS, stop to fire, and automatically back up (**kite**) if enemies close in.
     - 2.0-second Tibia combat turn with yellow player damage numbers, red incoming damage numbers, 0.5-second auto-attack pause during manual movement, loot announcements, and optional **Auto-Target Next** on kill.

