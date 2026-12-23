import heroBannerImg from '../assets/images/eternal_citadel_hero_1795712941155.jpg';
import vocationsArtImg from '../assets/images/eldoria_vocations_art_1795712943409.jpg';
import dungeonLootImg from '../assets/images/embercrag_loot_art_1795712942415.jpg';
import aetherportArtImg from '../assets/images/aetherport_harbor_art_1796810814619.jpg';
import darkwoodArtImg from '../assets/images/darkwood_frontier_art_1796810815240.jpg';
import cathedralExteriorImg from '../assets/images/forgotten_cathedral_exterior_1797940574055.jpg';
import cathedralSanctumImg from '../assets/images/forgotten_cathedral_sanctum_1797940573783.jpg';
import archConfessorImg from '../assets/images/arch_confessor_vespera_1797940575506.jpg';
import ironfistPanoramaImg from '../assets/images/ironfist_camp_panorama_1797940573264.jpg';
import ironfistWarlordImg from '../assets/images/ironfist_warlord_boss_1797940574168.jpg';
import undergroundCavernsImg from '../assets/images/underground_cavern_depths_1797940575585.jpg';

export type MediaKind = 'concept' | 'screenshot';

export interface PortalMediaAsset {
  id: string;
  src: string;
  alt: string;
  title: string;
  caption: string;
  mediaType: MediaKind;
  aspectRatio: '16/9' | '4/3' | '3/4';
  locationPath?: string;
}

export const PORTAL_MEDIA: Record<string, PortalMediaAsset> = {
  heroCitadel: {
    id: 'heroCitadel',
    src: heroBannerImg,
    alt: 'Eldoria Citadel overlooking twilight pine ridges and cobbled battlements',
    title: 'Eldoria Citadel',
    caption: 'Starter capital and Royal Protection Zone at the center of the continent.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/world',
  },
  vocationsHall: {
    id: 'vocationsHall',
    src: vocationsArtImg,
    alt: 'Knight, Mage, Druid, and Paladin gathered inside a torchlit sandstone hall',
    title: 'Four Playable Classes',
    caption: 'Knight, Mage, Druid, and Paladin preparing inside the citadel hall.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/vocations',
  },
  dungeonLoot: {
    id: 'dungeonLoot',
    src: dungeonLootImg,
    alt: 'Subterranean basalt steps beside an ironbound chest, broadsword, and traveler pack',
    title: 'Embercrag & Deep Relics',
    caption: 'Expedition coffers and loot-only equipment sealed below stone staircases.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/items',
  },
  aetherportHarbor: {
    id: 'aetherportHarbor',
    src: aetherportArtImg,
    alt: 'Aetherport Maritime Harbor City with stone arches, rigged frigates, and coastal towers',
    title: 'Aetherport Maritime City',
    caption: 'Eastern harbor gateway linking Port Solis galleons with the Darkwood frontier.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/world',
  },
  darkwoodFrontier: {
    id: 'darkwoodFrontier',
    src: darkwoodArtImg,
    alt: 'Ruined stonework and gnarled evergreens across the eastern Darkwood frontier',
    title: 'Darkwood Frontier',
    caption: 'Ancient bastion ruins bordering the Forgotten Cathedral courtyard and eastern highlands.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/world',
  },
  cathedralExterior: {
    id: 'cathedralExterior',
    src: cathedralExteriorImg,
    alt: 'Shattered Gothic cathedral belltower emerging from misty Darkwood pines at night',
    title: 'Ruined Cathedral Courtyard',
    caption: 'Surface entrance in Darkwood Forest leading straight down through Floors -1 to -5.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/locations/forgotten-cathedral',
  },
  cathedralSanctum: {
    id: 'cathedralSanctum',
    src: cathedralSanctumImg,
    alt: 'Candlelit subterranean cathedral nave flanked by flooded pillars and stained lancet ruins',
    title: 'Corrupted Sanctuary & Seals',
    caption: 'Flooded subterranean nave housing four ancient ritual seals down to the Sealed Abyss.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/locations/forgotten-cathedral',
  },
  archConfessorVespera: {
    id: 'archConfessorVespera',
    src: archConfessorImg,
    alt: 'Portrait of Arch-Confessor Vespera raising cursed violet censor fire before obsidian arches',
    title: 'Arch-Confessor Vespera (Lv. 108)',
    caption: 'Master of The Sealed Abyss on Floor -5 behind the four-seal obsidian gate.',
    mediaType: 'concept',
    aspectRatio: '3/4',
    locationPath: '/locations/forgotten-cathedral',
  },
  ironfistPanorama: {
    id: 'ironfistPanorama',
    src: ironfistPanoramaImg,
    alt: 'Open-air highland giant encampment with timber palisades, smoking forges, and rocky cliffs',
    title: 'The Ironfist Giant Camp',
    caption: 'Full outdoor highland surface region (Floor 0, Lv. 20–40) east of Darkwood Forest.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/locations/ironfist-camp',
  },
  ironfistWarlord: {
    id: 'ironfistWarlord',
    src: ironfistWarlordImg,
    alt: 'Huge one-eyed Ironfist Warlord gripping a notched forge-cleaver on an open stone ridge',
    title: 'Ironfist Warlord (Lv. 39 Boss)',
    caption: 'Towering outdoor stronghold commander guarding the eastern highland terrace.',
    mediaType: 'concept',
    aspectRatio: '3/4',
    locationPath: '/locations/ironfist-camp',
  },
  undergroundCaverns: {
    id: 'undergroundCaverns',
    src: undergroundCavernsImg,
    alt: 'Connected bioluminescent fungal cavern gallery with mine rails and subterranean lake bridges',
    title: 'Expanded Subterranean Network',
    caption: 'Continuous multi-level cave chambers, cistern bridges, and mine galleries across -1 to -3.',
    mediaType: 'concept',
    aspectRatio: '16/9',
    locationPath: '/world',
  },
  screenshotEldoriaPlaza: {
    id: 'screenshotEldoriaPlaza',
    src: '/screenshots/eldoria_citadel_plaza.webp',
    alt: 'Live in-game 3D render of Eldoria Citadel central cobbled plaza, temple walls, and merchants',
    title: 'Eldoria Central Plaza',
    caption: 'Live 3D game client view standing inside Eldoria Citadel Protection Zone.',
    mediaType: 'screenshot',
    aspectRatio: '16/9',
    locationPath: '/world',
  },
  screenshotIronfistGate: {
    id: 'screenshotIronfistGate',
    src: '/screenshots/ironfist_01_gate_outpost.webp',
    alt: 'Live in-game 3D capture of Quartermaster Bram and the wooden Ironfist Camp Gate in broad daylight',
    title: 'Approach Road & Gate Outpost',
    caption: 'Real 3D capture: Quartermaster Bram beside the outdoor Ironfist Camp timber gate (Floor 0).',
    mediaType: 'screenshot',
    aspectRatio: '16/9',
    locationPath: '/locations/ironfist-camp',
  },
  screenshotIronfistCentral: {
    id: 'screenshotIronfistCentral',
    src: '/screenshots/ironfist_02_central_camp.webp',
    alt: 'Live in-game 3D capture of the open-air Ironfist Central Encampment with bonfires and giant sentries',
    title: 'Guarded Central Encampment',
    caption: 'Real 3D capture: Giant sentries patrolling open-sky dirt roads, bonfires, and palisade walls.',
    mediaType: 'screenshot',
    aspectRatio: '16/9',
    locationPath: '/locations/ironfist-camp',
  },
  screenshotIronfistForge: {
    id: 'screenshotIronfistForge',
    src: '/screenshots/ironfist_03_forge_yard.webp',
    alt: 'Live in-game 3D capture of the glowing Ironfist Blacksmith Forge Yard with anvils and slag troughs',
    title: 'Giant Blacksmith Forge Yard',
    caption: 'Real 3D capture: Open-air giant smelter furnaces, anvils, and forgehands in the NE valley.',
    mediaType: 'screenshot',
    aspectRatio: '16/9',
    locationPath: '/locations/ironfist-camp',
  },
  screenshotIronfistStronghold: {
    id: 'screenshotIronfistStronghold',
    src: '/screenshots/ironfist_04_warlord_stronghold.webp',
    alt: 'Live in-game 3D capture of the Warlord Stronghold stone terrace on the eastern surface ridge',
    title: 'Warlord Stronghold Terrace',
    caption: 'Real 3D capture: Elevated eastern ridge fortress where the Lv. 39 Ironfist Warlord holds court.',
    mediaType: 'screenshot',
    aspectRatio: '16/9',
    locationPath: '/locations/ironfist-camp',
  },
  screenshotWorldAtlas: {
    id: 'screenshotWorldAtlas',
    src: '/screenshots/ironfist_05_world_atlas.webp',
    alt: 'Live capture of the Eternal Realms Continent Atlas showing the eastern Ironfist highland expanse',
    title: 'Continent Surface Atlas',
    caption: 'Real Atlas view highlighting the eastern Ironfist surface highlands beyond Darkwood Forest.',
    mediaType: 'screenshot',
    aspectRatio: '16/9',
    locationPath: '/world',
  },
};
