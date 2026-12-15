// ---------------- 4. SILK BOARD MAP + NAVIGATION ----------------
// Roads are smooth curves with uneven widths and junctions at odd angles, loosely
// following Silk Board: Hosur Road (under the metro) meets the Outer Ring Road,
// with BTM, HSR, Madiwala and Bommanahalli side roads and narrow gullies between.
// For collision and AI path-finding the drawing is rasterised into 1 m cells.
const T = 128, TS = 1, HALF = 64; // round arena: outer ring road, inner ring, 4 spokes
const ROAD=0, BUILD=1, SHORT=2, SITE=3, BARR=4, PARK=5, DRAIN=6, MEDIAN=7, FOOT=8; // FOOT: footpath, autos may drive on it
const tileX = c => -HALF + c*TS + TS/2, tileZ = r => -HALF + r*TS + TS/2;
const tileAt = (x,z) => [Math.floor((z+HALF)/TS), Math.floor((x+HALF)/TS)];
// Catmull-Rom curve through control points, sampled about every 1.2 m
function spline(ctrl){
  const out = [], P = [ctrl[0], ...ctrl, ctrl[ctrl.length-1]];
  for (let i=1;i<P.length-2;i++){ const [p0,p1,p2,p3] = [P[i-1],P[i],P[i+1],P[i+2]], n = Math.max(2, Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/1.2));
    for (let k=0;k<n;k++){ const t=k/n, t2=t*t, t3=t2*t; const f=(a,b,c,d)=>0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3); out.push([f(p0[0],p1[0],p2[0],p3[0]), f(p0[1],p1[1],p2[1],p3[1])]); } }
  out.push(ctrl[ctrl.length-1]); return out;
}
// left-hand offset of a polyline (India drives on the left)
function offsetLine(pts, d){ return pts.map((p,i)=>{ const a=pts[Math.max(0,i-1)], b=pts[Math.min(pts.length-1,i+1)], tx=b[0]-a[0], tz=b[1]-a[1], L=Math.hypot(tx,tz)||1; return [p[0]+tz/L*d, p[1]-tx/L*d]; }); }

export { BARR, BUILD, DRAIN, FOOT, HALF, MEDIAN, PARK, ROAD, SHORT, SITE, T, TS, offsetLine, spline, tileAt, tileX, tileZ };
