// =====================================================================
// AUTO RICKSHAW WARS. 3D (three.js), split from the original single-file game into ES modules.
// Modules follow the original sections: config · save data · audio · map & navigation · art ·
// vehicle physics · streets · power-ups & combat · AI memory · AI drivers
// · match flow · analysis · rendering · input & UI · main loop (see src/main.js for the order)
// =====================================================================

// ---------------- 1. CONFIG ----------------
const MATCH_TIME = 180, RESPAWN = 5, LIVES = 5, MAX_HP = 100;
const NEED_RANK = [3,2,1]; // finish in the top N to clear each level
const LEVELS = [
  { id:1, name:"Meter Driver", sub:"Easy", desc:"Basic navigation, occasional attacks, slow decisions, barely tracks you.",
    think:1.4, replan:1.0, predict:0, coord:0, aim:0.2, smart:false, adapt:0.2, hazard:1, react:0.45, retreat:false, sight:30 },
  { id:2, name:"Bengaluru Local", sub:"Medium", desc:"Plans power-up runs, predicts your route, avoids obstacles and adapts to your habits.",
    think:0.9, replan:0.6, predict:0.65, coord:0.35, aim:0.6, smart:true, adapt:0.7, hazard:3, react:0.22, retreat:false, sight:40 },
  { id:3, name:"Silk Board Veteran", sub:"Hard", desc:"Advanced prediction, coordinated interceptions, ambushes at your shortcuts and tactical retreats.",
    think:0.55, replan:0.35, predict:1, coord:1, aim:1, smart:true, adapt:1, hazard:5, react:0.1, retreat:true, sight:48 },
];
// Five personalities: different weights, favourite power-ups, aggression and risk tolerance
const PERSONAS = [
  { key:"mani",    name:"Meter Mani",       color:"#ff5e5e", agg:1.6, risk:0.9, box:0.8, fav:["horn"],           lines:["Meter mele, saar!","Horn kelsatha?","Arrey bhai, side!"], desc:"Aggressive. Chases anyone nearby and loves the Horn of Doom." },
  { key:"shankar", name:"Shortcut Shankar", color:"#b06cff", agg:1.0, risk:0.6, box:1.0, fav:["coconut","mango"],        lines:["Shortcut gothu saar!","Yelli hogthiya?","I know this gully!"], desc:"Tactical. Uses gullies, predicts your route and cuts you off." },
  { key:"chai",    name:"Chai Kumar",       color:"#ff9f43", agg:0.9, risk:0.5, box:1.4, fav:["chai"],           lines:["Chai break!","One and half, saar!","Catch me if you can!"], desc:"Speed-focused. Grabs boosts, hits and runs, escapes fast." },
  { key:"raju",    name:"Rowdy Raju",       color:"#3ddc84", agg:1.2, risk:0.8, box:1.1, fav:["dung","banana","rain"],  lines:["Adjust maadi!","Gobar gift for you!","Swalpa wait maadi!"], desc:"Chaotic. Lays traps and blocks roads." },
  { key:"ravi",    name:"Traffic Ravi",     color:"#4fc3f7", agg:0.7, risk:0.3, box:1.0, fav:["shield","coffee"],         lines:["Safe driving, saar.","Ayyo, no rush!","Signal follow maadi!"], desc:"Defensive. Avoids congestion, saves health, picks off weak autos." },
];
const ITEMS = {
  dung:   { name:"Cow Dung Bomb",        short:"DUNG",    cd:1.0, col:"#7a4a22", desc:"Drop behind you. Lasts 12 s. Victims spin for 1.5 s and lose 15 health." },
  chai:   { name:"Chai Boost",           short:"CHAI",    cd:1.0, col:"#c97b2c", desc:"+50% speed for 4 seconds. Great for escapes and box runs." },
  horn:   { name:"Horn of Doom",         short:"HORN",    cd:2.0, col:"#e2b100", desc:"Shockwave: 20 damage, pushes autos away and scrambles their steering." },
  coconut:{ name:"Coconut Cannon",       short:"COCONUT", cd:2.0, col:"#2f8f3a", desc:"3 coconuts forward, 15 damage each. They bounce once off walls." },
  banana: { name:"Banana Peel",          short:"BANANA",  cd:1.0, col:"#d9c22b", desc:"Drop peels behind you. Victims skid and lose steering for 2 s." },
  shield: { name:"Traffic Police Shield",short:"SHIELD",  cd:3.0, col:"#2d6cd1", desc:"Blocks all damage and traps for 5 seconds." },
  mango:  { name:"Mango Missile",        short:"MANGO",   cd:1.5, col:"#ff9800", desc:"A homing Badami mango that chases the nearest rival in front of you. 22 damage." },
  coffee: { name:"Filter Coffee",        short:"COFFEE",  cd:1.0, col:"#8d5524", desc:"Strong Bengaluru filter coffee: get back 35 health instantly." },
  rain:   { name:"Monsoon Cloud",        short:"MONSOON", cd:2.0, col:"#3d8bfd", desc:"A rain cloud over you for 7 s. Rivals inside slide around and slow down." },
};
const ITEM_KEYS = Object.keys(ITEMS);
const SKINS = [
  { key:"classic", name:"Classic Bengaluru", body:"#218C53", top:"#F5C542", cost:0 },
  { key:"vintage", name:"Vintage Black-Yellow", body:"#1d1d1d", top:"#F5C542", cost:0 },
  { key:"electric",name:"Electric Auto", body:"#13a3a3", top:"#f2f2f2", cost:60 },
  { key:"flower",  name:"Flower Power", body:"#ff6fa5", top:"#ff9f1c", cost:100 },
  { key:"wedding", name:"Wedding Auto", body:"#fafafa", top:"#d62828", cost:150 },
  { key:"festival",name:"Festival Auto", body:"#ff7a00", top:"#ffd400", cost:180 },
  { key:"disco",   name:"Disco Auto", body:"#7b2ff7", top:"#c0c0c0", cost:220 },
  { key:"corporate",name:"Corporate Auto", body:"#1f3a68", top:"#9aa5b1", cost:260 },
  { key:"metro",   name:"Bengaluru Metro Auto", body:"#6a2c91", top:"#e8e8e8", cost:300 },
  { key:"royal",   name:"Royal Auto", body:"#7a0019", top:"#d4a017", cost:400 },
];
const SLOGANS = ["Adjust Maadi","One and Half","Meter? What Meter?","Swalpa Side Kodi","Boss, Location Haki","Traffic Is My Cardio","No Change","Bengaluru Local","U Turn King"];
const HORNS = [{ key:"classic", name:"Pom-pom" }, { key:"tune", name:"Musical tune" }, { key:"air", name:"Lorry air horn" }];
const GARLANDS = [{ key:"none", name:"No garland" }, { key:"marigold", name:"Marigold" }, { key:"jasmine", name:"Jasmine" }];
const ACH = [
  { key:"survivor", name:"Silk Board Survivor", desc:"Win a match" },
  { key:"dungking", name:"Cow Dung King", desc:"Trap 10 opponents with dung", goal:10, stat:"dungTraps" },
  { key:"chaiaddict", name:"Chai Addict", desc:"Use 20 Chai Boosts", goal:20, stat:"chaiUsed" },
  { key:"hornplease", name:"Horn Please", desc:"Eliminate 5 autos with Horn of Doom", goal:5, stat:"hornKOs" },
  { key:"shortcut", name:"Shortcut Master", desc:"Use every shortcut on one map" },
  { key:"local", name:"Bengaluru Local", desc:"Win 10 matches", goal:10, stat:"winsTotal" },
  { key:"oneandhalf", name:"One and Half", desc:"Win 3 matches in a row" },
  { key:"terror", name:"Traffic Terror", desc:"10 eliminations in one match" },
];

export { ACH, GARLANDS, HORNS, ITEMS, ITEM_KEYS, LEVELS, LIVES, MATCH_TIME, MAX_HP, NEED_RANK, PERSONAS, RESPAWN, SKINS, SLOGANS };
