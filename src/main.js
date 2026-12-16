// Entry point. Fonts and styles first, then the game modules in the order the original single-file game ran
// its sections, with boot last. Each module also imports what it needs, so this order only pins down when
// top-level setup code (event listeners, DOM lookups) runs.

// Self-hosted fonts (were Google Fonts in the artifact): Baloo 2 500/700/800, Noto Sans Kannada 700
import '@fontsource/baloo-2/500.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/noto-sans-kannada/700.css';

import './styles/game.css';
import './styles/mobile.css';
import './styles/ui.css';

import './game/config.js';
import './game/save.js';
import './audio/audio.js';
import './maps/geometry.js';
import './maps/maps.js';
import './maps/navigation.js';
import './game/state.js';
import './rendering/map-art.js';
import './rendering/sprites.js';
import './physics/vehicle.js';
import './game/streets.js';
import './game/combat.js';
import './ai/memory.js';
import './ai/drivers.js';
import './game/match.js';
import './game/analysis.js';
import './rendering/effects.js';
import './rendering/renderer.js';
import './rendering/textures.js';
import './rendering/city.js';
import './rendering/models.js';
import './rendering/sync.js';
import './rendering/camera.js';
import './ui/hud.js';
import './controls/input.js';
import './game/loop.js';
import './ai/ai-layer.js';
import './ui/menus.js';
import './platform/pwa.js';
import './game/boot.js';
