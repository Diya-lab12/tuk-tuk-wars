import { spline } from './geometry.js';

// Three areas, one per level: open Indiranagar (easy), Silk Board (medium), packed Chickpet (hard).
const MAPS = {
  indira: { id:"indira", name:"Indiranagar", title:"Indiranagar Drift", desc:"Wide tree-lined roads, bungalows with gardens, plenty of room.",
    board:["ಇಂದಿರಾನಗರ","INDIRANAGAR"], parked:[6,2], junction:{ r:13, island:0 }, keepBack:0.3, frontGap:2.2, shopRate:0.5, floorMax:3, compound:0.55, lot:"#6fae45", hedge:true, gardenTrees:22, bigTrees:true,
    cows:2, potholes:4, props:3, clutter:6,
    roads:[
      { id:"100ft", name:"100 Feet Road", kind:"main", w:18, med:2.4, ctrl:[[-6,-68],[-3,-35],[0,0],[2,34],[0,68]] },
      { id:"cmh",   name:"CMH Road",      kind:"main", w:16, med:2.6, metro:true, ctrl:[[-68,-4],[-34,-2],[0,0],[34,4],[68,2]] },
      { id:"12th",  name:"12th Main",     kind:"side", w:11, ctrl:[[-36,-2.2],[-38,-18],[-30,-32],[-14,-37],[-3.4,-35.5]] },
      { id:"dbl",   name:"Double Road",   kind:"side", w:10, ctrl:[[34,4],[38,20],[30,36],[14,39],[2,36.5]] },
      { id:"80ft",  name:"80 Feet Road",  kind:"side", w:10, ctrl:[[-48,-2.8],[-45,18],[-31,36],[-13,43],[1.6,43]] },
      { id:"hal",   name:"HAL 2nd Stage Road", kind:"side", w:10, ctrl:[[-3,-34],[16,-40],[34,-32],[42,-14],[38,3.8]] },
      { id:"park1", name:"Defence Colony Park Gate", kind:"gully", w:5, sc:"dpark", ctrl:[[1,17],[-6,17],[-12,18]] },
      { id:"park2", name:"Park Back Gate", kind:"gully", w:5, sc:"dpark", ctrl:[[-45.5,21],[-32,21]] },
      { id:"sixth", name:"6th Cross", kind:"gully", w:5, sc:"sixth", ctrl:[[24,-38],[21,-24],[26,-12],[23,3.5]] },
    ],
    park:{ poly:[[-31,10],[-20,8],[-12,12],[-11,23],[-16,31],[-26,32],[-33,25],[-34,15]], trees:[[-28,14],[-18,13],[-29,27],[-19,27],[-24,21],[-14,20]], track:[-22.5,20.5,7,6] },
    site:null,
    shortcuts:[ { id:"dpark", name:"Defence Colony Park", ends:[[1,17],[-45.5,21]] }, { id:"sixth", name:"6th Cross", ends:[[24,-38],[23,3.5]] } ],
    traffic:[ { road:"100ft", kind:"bus", num:"314", speed:7 }, { road:"cmh", kind:"tanker", rev:true, speed:5.5 } ],
    police:[[6,8]] },
  silk: { id:"silk", name:"Silk Board", title:"Silk Board Showdown", desc:"Metro pillars, BMTC buses, gullies, cows and a busy junction.",
    board:["ಸಿಲ್ಕ್ ಬೋರ್ಡ್ ಜಂಕ್ಷನ್","SILK BOARD JUNCTION"], parked:[8,3], junction:{ r:15, island:3.4 }, keepBack:0.55, frontGap:1.4, shopRate:0.62, floorMax:4, compound:0.25, lot:"#b9a06c", hedge:false, gardenTrees:16,
    cows:3, potholes:9, props:4, clutter:12,
    roads:[
      { id:"hosur", name:"Hosur Road",          kind:"main", w:19,  med:3,   metro:true, ctrl:[[-68,9],[-40,6],[-18,2],[0,0],[20,-4],[42,-9],[68,-11]] },
      { id:"orr",   name:"Outer Ring Road",     kind:"main", w:16,  med:2.2, ctrl:[[-15,-68],[-9,-38],[-4,-16],[0,0],[5,18],[12,40],[20,68]] },
      { id:"btm",   name:"BTM 2nd Stage Road",  kind:"side", w:9,   ctrl:[[-8.1,-34],[-19,-35],[-27,-41],[-39,-37],[-43,-27],[-49,-15],[-44,-4],[-36,5.3]] },
      { id:"hsr",   name:"HSR 27th Main",       kind:"side", w:8.5, ctrl:[[31,-6.5],[34,-15],[40,-22],[35,-34],[24,-38],[14,-46],[-10.3,-44]] },
      { id:"madi",  name:"Madiwala Market Road",kind:"side", w:8,   ctrl:[[7.5,26],[18,27],[25,33],[38,27],[43,17],[50,8],[46,-9.3]] },
      { id:"bomm",  name:"Bommanahalli Cross",  kind:"side", w:7.5, ctrl:[[-24,3.1],[-31,9],[-37,19],[-33,30],[-27,39],[-14,40],[-3,45],[9.4,32]] },
      { id:"kumb",  name:"Kumbara Gully",       kind:"gully", w:4.6, sc:"kumbara", ctrl:[[-43,-25],[-33,-23],[-25,-15],[-15,-19],[-4.5,-19]] },
      { id:"mkt",   name:"Market Lane", kind:"gully", w:4.6, sc:"market", ctrl:[[14,-2.8],[16,-14],[10,-24],[18,-32],[22,-39.5]] },
      { id:"park1", name:"Park Gate Lane",      kind:"gully", w:4.8, sc:"park", ctrl:[[-13,1.4],[-15,9],[-20,13]] },
      { id:"park2", name:"Park Back Gate",      kind:"gully", w:4.8, sc:"park", ctrl:[[-34.2,25],[-28,23]] },
      { id:"site1", name:"Metro Site Gate",     kind:"gully", w:5,   sc:"site", ctrl:[[3.5,10],[11,8],[18,10]] },
      { id:"site2", name:"Metro Site Back Gate",kind:"gully", w:5,   sc:"site", ctrl:[[29,16],[31,23],[32,30.5]] },
    ],
    park:{ poly:[[-30,12],[-22,10],[-15,13],[-13,21],[-17,28],[-25,30],[-32,26],[-33,18]], trees:[[-27,15],[-19,16],[-28,25],[-20,25],[-24,20]], track:[-23.5,20,6.5,5.5] },
    site:{ poly:[[18,3],[27,1],[35,5],[37,13],[33,20],[25,21],[18,17],[16,9]], bits:[[22,6],[31,8],[28,15],[21,13]], banner:[25.5,20.07] },
    shortcuts:[ { id:"kumbara", name:"Kumbara Gully", ends:[[-43,-25],[-4.5,-19]] }, { id:"market", name:"Market Lane", ends:[[14,-2.8],[22,-39.5]] }, { id:"park", name:"Park Cut", ends:[[-13,1.4],[-34.2,25]] }, { id:"site", name:"Metro Site Cut", ends:[] } ],
    traffic:[ { road:"hosur", kind:"bus", num:"500D", speed:7.5 }, { road:"orr", kind:"bus", num:"201R", speed:7 }, { road:"orr", kind:"tanker", rev:true, speed:5.5 } ],
    police:[[-1.6,2.0],[15.5,-6]],
    flyovers:[ { y:14, ctrl:[[-72,-30],[-44,-32],[-22,-22],[-8,-6],[6,12],[28,22],[52,20],[74,14]] }, { y:12.2, ctrl:[[74,-34],[50,-30],[32,-18],[18,-2],[6,12]] } ] },
  chick: { id:"chick", name:"Chickpet", title:"Chickpet Chaos", desc:"Old market streets: narrow lanes, shops on every side, carts and cows everywhere.",
    board:["ಚಿಕ್ಕಪೇಟೆ","CHICKPET"], evening:true, shopList:[12,13,12,14,0,13,15,9,12,5,13,11,15,14], parked:[12,4], strings:true, junction:{ r:9, island:2.2 }, keepBack:1, frontGap:0.6, shopRate:0.9, floorMax:4, compound:0.05, lot:"#a8825e", hedge:false, gardenTrees:4, floorMin:2,
    cows:4, potholes:10, props:7, clutter:14,
    roads:[
      { id:"avenue", name:"Avenue Road",        kind:"main", w:11, med:0, ctrl:[[2,-68],[0,-30],[0,0],[-3,30],[-1,68]] },
      { id:"cpmain", name:"Chickpet Main Road", kind:"main", w:10, med:0, ctrl:[[-68,3],[-30,1],[0,0],[30,-2],[68,1]] },
      { id:"otc",    name:"OTC Road",           kind:"side", w:7.5, ctrl:[[-30,1],[-34,-18],[-24,-34],[-8,-39],[0.4,-38]] },
      { id:"nagar",  name:"Nagarthpet Road",    kind:"side", w:7,   ctrl:[[30,-2],[35,-20],[24,-36],[0.2,-30]] },
      { id:"bvk",    name:"BVK Iyengar Road",   kind:"side", w:7.5, ctrl:[[-46,2.2],[-44,22],[-28,37],[-2.6,38]] },
      { id:"cotton", name:"Cottonpet Road",     kind:"side", w:7,   ctrl:[[38,-1.4],[42,18],[26,34],[-2.2,30]] },
      { id:"mamul",  name:"Mamulpet Gully",     kind:"gully", w:4.4, sc:"mamul",  ctrl:[[-34,-18],[-20,-15],[-10,-20],[0.1,-20]] },
      { id:"bale",   name:"Balepet Gully",      kind:"gully", w:4.4, sc:"bale",   ctrl:[[35,-20],[20,-15],[10,-10],[0,-11]] },
      { id:"akki",   name:"Akkipet Lane",       kind:"gully", w:4.4, sc:"akki",   ctrl:[[-44,22],[-30,18],[-14,14],[-1.4,14]] },
      { id:"sultan", name:"Sultanpet Lane",     kind:"gully", w:4.4, sc:"sultan", ctrl:[[42,18],[26,16],[14,12],[-0.8,10]] },
    ],
    park:null, site:null,
    shortcuts:[ { id:"mamul", name:"Mamulpet Gully", ends:[[-34,-18],[0.1,-20]] }, { id:"bale", name:"Balepet Gully", ends:[[35,-20],[0,-11]] }, { id:"akki", name:"Akkipet Lane", ends:[[-44,22],[-1.4,14]] }, { id:"sultan", name:"Sultanpet Lane", ends:[[42,18],[-0.8,10]] } ],
    traffic:[ { road:"avenue", kind:"bus", num:"KBS", speed:6 }, { road:"cpmain", kind:"tanker", speed:5 } ],
    police:[[3,-4]] },
};
// Round arenas: an outer ring road, an inner ring, two straight roads crossing at the centre circle,
// and four short gullies linking the rings. No solid medians, so you can always turn.
function circlePts(R, n=40, wob=0, seed=1){ const out=[]; for (let i=0;i<=n;i++){ const a=i/n*Math.PI*2, r=R+(i%n ? Math.sin(a*3+seed)*wob : Math.sin(seed)*wob); out.push([Math.cos(a)*r, Math.sin(a)*r]); } return out; }
function sectorPoly(r0, r1, a0, a1){ const p=[]; for (let i=0;i<=10;i++){ const a=a0+(a1-a0)*i/10; p.push([Math.cos(a)*r1, Math.sin(a)*r1]); } for (let i=10;i>=0;i--){ const a=a0+(a1-a0)*i/10; p.push([Math.cos(a)*r0, Math.sin(a)*r0]); } return p; }
function makeRing(M, c){
  const deg = Math.PI/180, Ro=c.Ro, Ri=c.Ri, ga=[45,135,225,315].map(d=>(d+(c.gTwist||0))*deg);
  const gEnds = ga.map(a=>[[Math.cos(a)*(Ri+c.wi/2-1), Math.sin(a)*(Ri+c.wi/2-1)], [Math.cos(a+0.12)*(Ro-c.wo/2+1), Math.sin(a+0.12)*(Ro-c.wo/2+1)]]);
  M.ring = true;
  M.roads = [
    { id:"ns", name:c.names[0], kind:"main", w:c.ws, med:0, metro:c.metro==="ns", ctrl:[[1.5,-Ro],[-1,-Ri],[0,0],[1,Ri],[-1.5,Ro]] },
    { id:"ew", name:c.names[1], kind:"main", w:c.ws, med:0, metro:c.metro==="ew", ctrl:[[-Ro,-1.5],[-Ri,1],[0,0],[Ri,-1],[Ro,1.5]] },
    { id:"outer", name:c.names[2], kind:"main", w:c.wo, med:0, loop:true, ctrl:circlePts(Ro, 44, c.wob||0, 2) },
    { id:"inner", name:c.names[3], kind:"side", w:c.wi, loop:true, ctrl:circlePts(Ri, 28, 0, 0) },
    ...gEnds.map((e,i)=>({ id:"g"+i, name:c.gully[i], kind:"gully", w:c.wg, sc:"g"+i, ctrl:[e[0],[(e[0][0]+e[1][0])/2*1.02+(i%2?1.5:-1.5),(e[0][1]+e[1][1])/2*1.02],e[1]] })) ];
  M.shortcuts = gEnds.map((e,i)=>({ id:"g"+i, name:c.gully[i], ends:[e[0],e[1]] }));
  M.junction.r = c.jr; M.junction.island = 0;
  M.park = c.park ? { poly:sectorPoly(Ri+c.wi/2+0.5, Ro-c.wo/2-0.5, c.park[0]*deg, c.park[1]*deg), trees:[], track:null } : null;
  if (M.park){ const a=(c.park[0]+c.park[1])/2*deg, rm=(Ri+Ro)/2; M.park.trees=[]; M.park.track=[Math.cos(a)*rm, Math.sin(a)*rm, 4, 3]; }
  M.site = c.site ? { poly:sectorPoly(Ri+c.wi/2+0.5, Ro-c.wo/2-0.5, c.site[0]*deg, c.site[1]*deg), bits:[], banner:[Math.cos((c.site[0]+c.site[1])/2*deg)*(Ro-c.wo/2-0.6), Math.sin((c.site[0]+c.site[1])/2*deg)*(Ro-c.wo/2-0.6)] } : null;
  M.traffic = c.traffic; M.police = [[c.jr*0.72, -c.jr*0.72]];
  M.cows = c.cows; M.potholes = c.potholes; M.props = c.props; M.clutter = 0;
  if (c.flyovers) M.flyovers = c.flyovers;
}
makeRing(MAPS.indira, { Ro:46, Ri:20, wo:17, wi:12, ws:15, wg:6.5, jr:11, metro:"ew", park:[100,170], wob:1.2,
  names:["100 Feet Road","CMH Road","80 Feet Road","12th Main Circle"], gully:["6th Cross","Defence Colony Lane","Domlur Gully","HAL Lane"],
  traffic:[ { road:"outer", kind:"bus", num:"314", speed:7 }, { road:"inner", kind:"tanker", rev:true, speed:5 } ], cows:3, potholes:0, props:2 });
makeRing(MAPS.silk, { Ro:47, Ri:20, wo:18, wi:12, ws:16, wg:6, jr:12, metro:"ns", wob:1.6,
  names:["Hosur Road","Outer Ring Road","Silk Board Ring","BTM Circle"], gully:["Kumbara Gully","Market Lane","Madiwala Cut","BTM Gully"],
  traffic:[ { road:"outer", kind:"bus", num:"500D", speed:7.5 }, { road:"outer", kind:"bus", num:"201R", rev:true, speed:7 }, { road:"inner", kind:"tanker", speed:5 } ], cows:4, potholes:3, props:3,
  flyovers:[ { y:13, ctrl:[[-80,-34],[-50,-36],[-24,-26],[-6,-8],[10,12],[30,26],[56,30],[82,26]] } ] });
makeRing(MAPS.chick, { Ro:45, Ri:20, wo:14, wi:11, ws:13, wg:5.5, jr:10, metro:null, wob:2, gTwist:10,
  names:["Avenue Road","Chickpet Main Road","BVK Iyengar Road","OTC Road Circle"], gully:["Mamulpet Gully","Balepet Gully","Akkipet Lane","Sultanpet Lane"],
  traffic:[ { road:"outer", kind:"bus", num:"KBS", speed:6 }, { road:"inner", kind:"tanker", rev:true, speed:4.5 } ], cows:5, potholes:3, props:4 });
const LEVEL_MAP = ["indira","silk","chick"];
const scName = id => { for (const m of Object.values(MAPS)){ const s = m.shortcuts.find(x=>x.id===id); if (s) return s.name; } return id; };
let MAP = null, ROADS = [], PARK_POLY = null, SITE_POLY = null, JUNCTION = { x:0, z:0, r:15 }, SHORTCUTS = [];
const MS = 0.8, WSC = { main:1.0, side:1.1, gully:1.25 }; // map layouts squeezed, roads widened
const sc2 = p => [p[0]*MS, p[1]*MS];
function useMap(id){ const M0 = MAPS[id];
  if (!M0._scaled && !M0.ring){ M0._scaled = true; M0.roads.forEach(r=>{ r.ctrl = r.ctrl.map(sc2); r.w = +(r.w*WSC[r.kind]).toFixed(2); if (r.med) r.med = Math.min(r.med, 2.4); });
    if (M0.park){ M0.park.poly = M0.park.poly.map(sc2); M0.park.trees = M0.park.trees.map(sc2); const t=M0.park.track; M0.park.track=[t[0]*MS,t[1]*MS,t[2]*MS,t[3]*MS]; }
    if (M0.site){ M0.site.poly = M0.site.poly.map(sc2); M0.site.bits = M0.site.bits.map(sc2); }
    M0.shortcuts.forEach(sc=>sc.ends = sc.ends.map(sc2)); M0.police = M0.police.map(sc2); (M0.flyovers||[]).forEach(f=>f.ctrl=f.ctrl.map(sc2)); M0.junction.r = Math.round(M0.junction.r*0.85); }
  MAP = M0; ROADS = MAP.roads.map(r=>({ ...r, pts: spline(r.ctrl) })); PARK_POLY = MAP.park ? MAP.park.poly : null; SITE_POLY = MAP.site ? MAP.site.poly : null; JUNCTION = { x:0, z:0, r:MAP.junction.r }; SHORTCUTS = MAP.shortcuts; }

export { JUNCTION, LEVEL_MAP, MAP, MAPS, PARK_POLY, ROADS, SHORTCUTS, SITE_POLY, scName, useMap };
