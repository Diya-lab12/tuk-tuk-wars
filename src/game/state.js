import { LEVELS, LIVES } from './config.js';

// ---------------- 5. GAME STATE ----------------
const G = { state:"loading", time:0, karts:[], player:null, crates:[], hazards:[], shots:[], traffic:[], cows:[], props:[], potholes:[], puddles:[], fx:[], texts:[], marks:[], feed:[], lives:LIVES, demo:false, adaptive:true, lv:LEVELS[0], stats:null, signal:0, signalT:10 };
const input = { keys:{}, jx:0, jy:0, joyOn:false, drift:false, fire:false, horn:false };

export { G, input };
