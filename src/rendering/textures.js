import { SHOPS } from './map-art.js';
import { canvasTex } from './renderer.js';

// ---- textures: facades (one 3.5 m wide bay x one 3 m floor), shop fronts, signs ----
function facadeTex(style){
  return canvasTex(256,256,(g,w,h)=>{
    g.fillStyle="#efede8"; g.fillRect(0,0,w,h);
    for (let i=0;i<260;i++){ g.fillStyle=`rgba(${Math.random()<0.5?"90,85,75":"255,255,250"},${0.03+Math.random()*0.05})`; g.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*10,2+Math.random()*6); }
    if (style===3){ g.fillStyle="#b4714f"; g.fillRect(0,0,w,h); for (let y=0;y<h;y+=12) for (let x=(y/12)%2*16;x<w;x+=32){ g.fillStyle=`rgb(${150+Math.random()*40|0},${80+Math.random()*25|0},${55+Math.random()*20|0})`; g.fillRect(x+1,y+1,30,10); } g.fillStyle="#8d8a84"; g.fillRect(0,236,w,20); } // unplastered brick
    const win = (x,y,ww,hh,frame,grille) => { g.fillStyle="rgba(0,0,0,.18)"; g.fillRect(x-6,y-12,ww+12,10); g.fillStyle=frame; g.fillRect(x-4,y-4,ww+8,hh+8); g.fillStyle="#2b3236"; g.fillRect(x,y,ww,hh); g.fillStyle="rgba(150,170,180,.25)"; g.fillRect(x+3,y+3,ww/2-4,hh-6);
      g.strokeStyle=grille; g.lineWidth=3; for (let q=x+10;q<x+ww;q+=12){ g.beginPath(); g.moveTo(q,y); g.lineTo(q,y+hh); g.stroke(); } g.beginPath(); g.moveTo(x,y+hh/2); g.lineTo(x+ww,y+hh/2); g.stroke();
      g.fillStyle="rgba(0,0,0,.12)"; g.fillRect(x,y+hh+4,ww,30); }; // rain streak under the sill
    if (style===0) win(70,70,116,96,"#d9d4c8","#3c6a4f");
    if (style===1){ win(36,80,70,90,"#4a74a0","#2e3a40"); win(150,80,70,90,"#4a74a0","#2e3a40"); }
    if (style===2){ win(60,50,136,100,"#cfc9bb","#5a5a5a"); g.fillStyle="#9c978c"; g.fillRect(30,170,196,10); g.strokeStyle="#4a4a4a"; g.lineWidth=3; g.beginPath(); g.moveTo(30,170); g.lineTo(226,170); for (let q=30;q<=226;q+=14){ g.moveTo(q,170); g.lineTo(q,214); } g.moveTo(30,214); g.lineTo(226,214); g.stroke(); g.fillStyle="rgba(0,0,0,.15)"; g.fillRect(30,216,196,12); }
    if (style===3) win(80,70,96,90,"#6b5a40","#333");
    if (style===4){ g.fillStyle="#6b4a2e"; g.fillRect(80,60,40,110); g.fillRect(136,60,40,110); g.fillStyle="#2b2b2b"; g.fillRect(120,60,16,110); g.fillStyle="rgba(0,0,0,.15)"; g.fillRect(70,48,116,12); }
    // stains: dark at the top edge and green-black damp near the bottom
    const gr=g.createLinearGradient(0,0,0,40); gr.addColorStop(0,"rgba(50,50,45,.28)"); gr.addColorStop(1,"rgba(50,50,45,0)"); g.fillStyle=gr; g.fillRect(0,0,w,40);
    for (let i=0;i<5;i++){ const x=Math.random()*w; const s=g.createLinearGradient(0,0,0,120); s.addColorStop(0,"rgba(40,40,35,.18)"); s.addColorStop(1,"rgba(40,40,35,0)"); g.fillStyle=s; g.fillRect(x,0,4+Math.random()*8,120); }
    const gb=g.createLinearGradient(0,h-30,0,h); gb.addColorStop(0,"rgba(60,70,50,0)"); gb.addColorStop(1,"rgba(60,70,50,.25)"); g.fillStyle=gb; g.fillRect(0,h-30,w,30);
    g.fillStyle="rgba(0,0,0,.25)"; g.fillRect(0,0,w,3); // floor band
  }, true);
}
let shopAtlas=null; const SHOP_COLS=2, SHOP_ROWS=8;
function makeShopAtlas(){
  const cw=512, ch=256;
  shopAtlas = canvasTex(cw*SHOP_COLS, ch*SHOP_ROWS, g=>{
    SHOPS.forEach((s,i)=>{ const ox=(i%SHOP_COLS)*cw, oy=Math.floor(i/SHOP_COLS)*ch; g.save(); g.translate(ox,oy);
      g.fillStyle="#2a2624"; g.fillRect(0,0,cw,ch); // dark shop interior
      g.fillStyle="#5a4a3a"; for (let k=0;k<3;k++) g.fillRect(30,110+k*40,cw-60,6); // shelves
      for (let k=0;k<40;k++){ g.fillStyle=["#c94f3a","#e0b040","#3f7fb0","#6b9a3a","#ddd","#8a5aa0"][k%6]; g.fillRect(36+((k*53)%(cw-80)), 92+Math.floor(k/10)*40, 14, 16); }
      // half-rolled shutter
      g.fillStyle="#8c9096"; g.fillRect(0,76,cw,26); g.fillStyle="rgba(0,0,0,.25)"; for (let y=78;y<102;y+=5) g.fillRect(0,y,cw,1.5);
      // signboard: hand-painted flex board, Kannada on top, English below
      g.fillStyle=s[2]; g.fillRect(0,0,cw,78); g.strokeStyle="rgba(255,255,255,.35)"; g.lineWidth=3; g.strokeRect(5,5,cw-10,68);
      g.fillStyle="rgba(0,0,0,.12)"; g.fillRect(0,60,cw,18);
      g.fillStyle=s[3]; g.textAlign="center"; g.textBaseline="middle"; g.font=`700 34px "Noto Sans Kannada",sans-serif`; g.fillText(s[0], cw/2, 30, cw-30); g.font=`800 20px "Baloo 2",sans-serif`; g.fillText(s[1], cw/2, 64, cw-30);
      // shop-specific counter at the bottom
      g.fillStyle="#6d6a62"; g.fillRect(0,ch-40,cw,40); g.fillStyle="rgba(0,0,0,.25)"; g.fillRect(0,ch-40,cw,4);
      g.restore(); });
  });
}
function shopUV(i){ const c=i%SHOP_COLS, r=Math.floor(i/SHOP_COLS), u0=c/SHOP_COLS, u1=(c+1)/SHOP_COLS, v1=1-r/SHOP_ROWS, v0=1-(r+1)/SHOP_ROWS; return [u0,v0,u1,v0,u1,v1,u0,v1]; }
function signTex(lines, bg, fg, w=512, h=160){ return canvasTex(w,h,g=>{ g.fillStyle=bg; g.fillRect(0,0,w,h); g.strokeStyle="rgba(255,255,255,.7)"; g.lineWidth=5; g.strokeRect(8,8,w-16,h-16); g.fillStyle=fg; g.textAlign="center"; g.textBaseline="middle"; lines.forEach(([t,f,y])=>{ g.font=f; g.fillText(t,w/2,y*h,w-30); }); }); }

export { facadeTex, makeShopAtlas, shopAtlas, shopUV, signTex };
