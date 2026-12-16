// GALACTIC RUSH V13 — Battle Royale: the HUD, drawn on its own overlay canvas in the style of the race's HUD (the same
// plates, colours and type). Hull, boost, shield charges, cannon heat, speed and thrust; ships left and kills; the zone's
// countdown; a map of the arena (its edge, the zone now and next, rough building outlines, opponents only while in
// sight); the crosshair with the lead point and the homing lock; hit markers; where a hit came from; names and hull
// bars over opponents in sight and arrows to those off screen; the kill feed; warnings for the edge, the zone, bolts.
import { clamp } from '../math.js';
import { shipAxes } from '../sim/flight.js';
import { Vec3 } from '../math.js';

const C = { ink: '#e8f1fa', dim: '#8a99ad', signal: '#ffb547', cyan: '#6fd8ff', alert: '#ff5248', good: '#73f7ae', ion: '#ff6cf2', plate: 'rgba(7, 11, 19, 0.64)', line: 'rgba(160, 210, 255, 0.2)' };
const NUM = "'IBM Plex Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', monospace", UI = "'Saira Semi Condensed', 'Arial Narrow', 'Roboto Condensed', 'Segoe UI', sans-serif", DISP = "'Michroma', 'Eurostile', 'Arial Black', sans-serif";
const css = c => `rgb(${c.map(v => Math.round(clamp(v, 0, 1) * 255)).join(',')})`;
const F = new Vec3(), U = new Vec3(), R = new Vec3(), T = new Vec3();
const mmss = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

export class BRHud {
  constructor() {
    const c = this.cv = document.createElement('canvas'); c.id = 'brhud'; c.hidden = true;
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:11';
    (document.getElementById('app') || document.body).appendChild(c);
    this.x = c.getContext('2d'); this.feed = []; this.hitT = 0; this.hitKill = false; this.dmg = []; this.flashT = 0; this.mapBase = null;
  }
  show(on) { this.cv.hidden = !on; if (!on) { this.feed.length = 0; this.dmg.length = 0; } }
  kill(text, mine) { this.feed.push({ text, t: 6, mine }); if (this.feed.length > 5) this.feed.shift(); }
  hitMarker(kill) { this.hitT = 0.5; this.hitKill = kill; }
  damage(angle) { this.dmg.push({ a: angle, t: 1.4 }); if (this.dmg.length > 6) this.dmg.shift(); this.flashT = 0.6; }
  // the arena's map background: field, building outlines (once)
  base(arena, S) {
    if (this.mapBase && this.mapBase.width === S && this.mapBase.arena === arena.id) return this.mapBase;
    const cv = document.createElement('canvas'); cv.width = cv.height = S; cv.arena = arena.id; const x = cv.getContext('2d'), b = arena.bounds, k = S / (2 * b.half);
    x.fillStyle = 'rgba(7, 11, 19, 0.78)'; x.fillRect(0, 0, S, S);
    if (arena.deck) { // Foundry Trench: the rim deck, the trench in it, the station's roads and blocks, the foundry's stacks, towers and halls
      const D = arena.deck, img = x.createImageData(S, S), px = img.data;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = arena.deckAt(b.minX + (i + 0.5) / k, b.minZ + (j + 0.5) / k), o = (j * S + i) * 4;
        if (v === 1) { px[o] = 120; px[o + 1] = 150; px[o + 2] = 185; px[o + 3] = 60; } else if (v === 2) { px[o] = 255; px[o + 1] = 150; px[o + 2] = 70; px[o + 3] = 200; } }
      const tmp = document.createElement('canvas'); tmp.width = tmp.height = S; tmp.getContext('2d').putImageData(img, 0, 0); x.drawImage(tmp, 0, 0);
      if (arena.flay) { x.fillStyle = 'rgba(160, 210, 255, 0.07)'; for (const r of arena.flay.roads) x.fillRect((r.x0 - b.minX) * k, (r.z0 - b.minZ) * k, Math.max(1, (r.x1 - r.x0) * k), Math.max(1, (r.z1 - r.z0) * k));
        x.fillStyle = 'rgba(160, 210, 255, 0.18)'; for (const [kd, mx, , mz, w, , d, yaw] of arena.flay.L) { if (kd === 'mast') continue; const turned = Math.abs(Math.sin(yaw)) > 0.5, hw = (turned ? d : w) / 2 * k, hd = (turned ? w : d) / 2 * k, cx = (mx - b.minX) * k, cz = (mz - b.minZ) * k;
          if (cx + hw < 0 || cz + hd < 0 || cx - hw > S || cz - hd > S) continue; x.fillRect(cx - hw, cz - hd, Math.max(1, 2 * hw), Math.max(1, 2 * hd)); } }
      x.fillStyle = 'rgba(160, 210, 255, 0.26)';
      for (const sh of arena.foundry.shapes) { const cx = (sh.x - b.minX) * k, cz = (sh.z - b.minZ) * k;
        if (sh.kind === 'hall') { x.save(); x.translate(cx, cz); x.rotate(-sh.yaw * Math.PI / 180); x.fillRect(-sh.sx * k / 2, -sh.sz * k / 2, sh.sx * k, sh.sz * k); x.restore(); }
        else { x.beginPath(); x.arc(cx, cz, Math.max(1.5, sh.r * k), 0, Math.PI * 2); x.fill(); } }
      x.strokeStyle = 'rgba(111, 216, 255, 0.7)'; x.lineWidth = 2; x.strokeRect(1, 1, S - 2, S - 2);
      return (this.mapBase = cv);
    }
    if (arena.play) { // Pelagos: the sea, the islands, the installations (the race's and the field's), the course's line
      const L = arena.play, O = L.occ0, img = x.createImageData(S, S), px = img.data;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const ci = Math.floor((b.minX + (i + 0.5) / k - O.x0) / O.os), ck = Math.floor((b.minZ + (j + 0.5) / k - O.z0) / O.os), v = ci >= 0 && ck >= 0 && ci < O.nx && ck < O.nz ? L.occ[ck * O.nx + ci] : 0, o = (j * S + i) * 4;
        if (v === 2) { px[o] = 160; px[o + 1] = 210; px[o + 2] = 255; px[o + 3] = 40; } }
      const tmp = document.createElement('canvas'); tmp.width = tmp.height = S; tmp.getContext('2d').putImageData(img, 0, 0); x.drawImage(tmp, 0, 0);
      x.fillStyle = 'rgba(120, 190, 120, 0.45)'; for (const I of [...(arena.pcap.isl || []), ...L.islets]) { x.beginPath(); x.arc((I.x - b.minX) * k, (I.z - b.minZ) * k, Math.max(2, I.R * 0.92 * k), 0, Math.PI * 2); x.fill(); }
      for (const sh of L.shapes) { const cx = (sh.x - b.minX) * k, cz = (sh.z - b.minZ) * k; if (cx < -40 || cz < -40 || cx > S + 40 || cz > S + 40) continue;
        if (sh.kind === 'round' || sh.kind === 'isle') { if (sh.kind === 'isle') continue; x.fillStyle = 'rgba(160, 210, 255, 0.32)'; x.beginPath(); x.arc(cx, cz, Math.max(1.5, sh.r * k), 0, Math.PI * 2); x.fill(); continue; }
        x.fillStyle = sh.kind === 'ship' ? 'rgba(200, 200, 210, 0.28)' : 'rgba(160, 210, 255, 0.22)'; x.save(); x.translate(cx, cz); x.rotate(-sh.yaw); x.fillRect(-sh.w * k / 2, -sh.d * k / 2, Math.max(1, sh.w * k), Math.max(1, sh.d * k)); x.restore(); }
      const t = arena.track; x.strokeStyle = 'rgba(255, 150, 70, 0.85)'; x.lineWidth = Math.max(1.5, S / 110); x.beginPath(); for (let i = 0; i <= t.N; i += 4) { const p = t.pos[i % t.N], X = (p.x - b.minX) * k, Z = (p.z - b.minZ) * k; if (i) x.lineTo(X, Z); else x.moveTo(X, Z); } x.stroke();
      x.strokeStyle = 'rgba(111, 216, 255, 0.7)'; x.lineWidth = 2; x.strokeRect(1, 1, S - 2, S - 2);
      return (this.mapBase = cv);
    }
    x.fillStyle = 'rgba(160, 210, 255, 0.16)';
    for (const I of arena.buildings) { if (I.y1 < b.y0 + 40) continue; const x0 = (I.x0 - b.minX) * k, z0 = (I.z0 - b.minZ) * k, w = (I.x1 - I.x0) * k, h = (I.z1 - I.z0) * k; if (x0 > S || z0 > S || x0 + w < 0 || z0 + h < 0) continue; x.fillRect(x0, z0, Math.max(1, w), Math.max(1, h)); }
    x.fillStyle = 'rgba(160, 210, 255, 0.28)';
    for (const s of arena.structures) if (s.kind === 'mega') { const cx = (s.c[0] - b.minX) * k, cz = (s.c[2] - b.minZ) * k, r = Math.max(2, s.r * k * 0.5); x.fillRect(cx - r, cz - r, 2 * r, 2 * r); }
    x.strokeStyle = 'rgba(111, 216, 255, 0.7)'; x.lineWidth = 2; x.strokeRect(1, 1, S - 2, S - 2);
    return (this.mapBase = cv);
  }

  // o: { round, me (the player), focus (the racer the camera follows), project(p) -> { x, y, behind }, sighted (Set of
  //      racers), lastSeen (Map racer -> Vec3), settings, cam, lockTarget, lead (Vec3 or null), thrust, spectating,
  //      accentOf(racer) -> [r, g, b], incoming (bool) }
  draw(dt, o) {
    const cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const x = this.x, s = clamp(+(o.settings.hudScale || 1), 0.8, 1.3), rd = o.round, me = o.me, sh = me.ship, Z = rd.zone, pad = 18 * s;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.textBaseline = 'alphabetic';
    const plate = (px, py, w, h) => { x.fillStyle = C.plate; x.fillRect(px, py, w, h); x.strokeStyle = C.line; x.lineWidth = 1; x.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1); };
    const label = (t, px, py, col = C.dim, size = 10) => { x.font = `600 ${size * s}px ${NUM}`; x.fillStyle = col; x.fillText(t, px, py); };
    const bar = (px, py, w, h, f, col, bg = 'rgba(160,210,255,0.12)') => { x.fillStyle = bg; x.fillRect(px, py, w, h); x.fillStyle = col; x.fillRect(px, py, w * clamp(f, 0, 1), h); };
    this.hitT -= dt; this.flashT -= dt; for (const d of this.dmg) d.t -= dt; this.dmg = this.dmg.filter(d => d.t > 0); for (const f of this.feed) f.t -= dt; this.feed = this.feed.filter(f => f.t > 0);

    // --- the screen edge when hit ---
    if (this.flashT > 0 && !o.reduced) { const g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(1, `rgba(255,40,40,${0.55 * Math.min(1, this.flashT / 0.45)})`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    for (const d of this.dmg) { const k = Math.min(1, d.t / 1.2), r = Math.min(W, H) * 0.3; x.save(); x.translate(W / 2, H / 2); x.rotate(d.a); x.fillStyle = `rgba(255,82,72,${0.85 * k})`;
      x.beginPath(); x.moveTo(-30 * s, -r); x.lineTo(30 * s, -r); x.lineTo(0, -r - 22 * s); x.closePath(); x.fill(); x.restore(); }

    // --- opponents: names and hull bars in sight, arrows to those off screen ---
    for (const r of rd.racers) { if (r === o.focus || r.wrecked || !o.sighted.has(r)) continue;
      const p = o.project(r.ship.pos), col = css(o.accentOf(r)), d = r.ship.pos.dist(o.cam.pos);
      if (!p.behind && p.x > -20 && p.x < W + 20 && p.y > -20 && p.y < H + 20) {
        const y0 = p.y - 26 * s - clamp(600 / Math.max(10, d), 0, 30) * s, w = 64 * s;
        x.textAlign = 'center'; x.font = `600 ${11 * s}px ${UI}`; x.fillStyle = col; x.fillText(r.name, p.x, y0 - 6 * s);
        bar(p.x - w / 2, y0, w, 4 * s, r.ship.hull / r.hull0, r.ship.hull < r.hull0 * 0.3 ? C.alert : C.good, 'rgba(0,0,0,0.5)');
        if (r.ship.shield > 0) { x.strokeStyle = C.cyan; x.lineWidth = 1.5; x.strokeRect(p.x - w / 2 - 2, y0 - 2, w + 4, 4 * s + 4); }
        label(`${Math.round(d)} M`, p.x, y0 + 16 * s, C.dim, 9); x.textAlign = 'left';
      } else { // an arrow at the screen's edge toward it
        let dx = p.x - W / 2, dy = p.y - H / 2; if (p.behind) { dx = -dx; dy = -dy; } const a = Math.atan2(dy, dx), m = Math.min(W, H) * 0.42, ax = W / 2 + Math.cos(a) * Math.min(W * 0.46, m * 1.25), ay = H / 2 + Math.sin(a) * m;
        x.save(); x.translate(ax, ay); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(14 * s, 0); x.lineTo(-6 * s, -9 * s); x.lineTo(-6 * s, 9 * s); x.closePath(); x.fill(); x.restore(); } }

    // --- crosshair, lead point, lock bracket, hit marker (not when spectating) ---
    if (!o.spectating) {
      shipAxes(sh.quat, F, U, R); T.copy(sh.pos).addScaled(F, 200); const aim = o.project(T), cx = aim.behind ? W / 2 : aim.x, cy = aim.behind ? H / 2 : aim.y;
      const hot = me.overheat > 0, cc = hot ? C.alert : C.ink; x.strokeStyle = cc; x.lineWidth = 1.6;
      x.beginPath(); for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { x.moveTo(cx + a * 7 * s, cy + b * 7 * s); x.lineTo(cx + a * 15 * s, cy + b * 15 * s); } x.stroke();
      x.beginPath(); x.arc(cx, cy, 1.6 * s, 0, Math.PI * 2); x.fillStyle = cc; x.fill();
      if (o.lockTarget) { const p = o.project(o.lockTarget.ship.pos); if (!p.behind) { const b = 20 * s, k = 7 * s; x.strokeStyle = C.ion; x.lineWidth = 2;
        x.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.moveTo(p.x + sx * b, p.y + sy * (b - k)); x.lineTo(p.x + sx * b, p.y + sy * b); x.lineTo(p.x + sx * (b - k), p.y + sy * b); } x.stroke();
        label('LOCK', p.x - 13 * s, p.y + b + 13 * s, C.ion, 9); } }
      if (o.lead) { const p = o.project(o.lead); if (!p.behind) { x.strokeStyle = C.signal; x.lineWidth = 1.5; x.beginPath(); x.arc(p.x, p.y, 6 * s, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.moveTo(p.x - 10 * s, p.y); x.lineTo(p.x - 7 * s, p.y); x.moveTo(p.x + 7 * s, p.y); x.lineTo(p.x + 10 * s, p.y); x.stroke(); } }
      if (this.hitT > 0) { const k = Math.min(1, this.hitT / 0.35), r0 = 11 * s, r1 = (24 + (1 - k) * 5) * s; x.globalAlpha = k; x.lineCap = 'round';
        for (const [w, col] of [[6, 'rgba(0,0,0,0.6)'], [3, this.hitKill ? C.alert : '#ffffff']]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.moveTo(cx + a * r0, cy + b * r0); x.lineTo(cx + a * r1, cy + b * r1); } x.stroke(); }
        x.lineCap = 'butt'; x.globalAlpha = 1; }
    }

    // --- top left: ships left, kills ---
    plate(pad, pad, 196 * s, 62 * s);
    x.font = `400 ${30 * s}px ${DISP}`; x.fillStyle = C.ink; x.fillText(String(rd.alive), pad + 12 * s, pad + 42 * s); label(`/ ${rd.racers.length}  SHIPS LEFT`, pad + 46 * s, pad + 40 * s, C.dim, 10);
    label('KILLS', pad + 12 * s, pad + 56 * s, C.dim, 9); label(String(me.kills), pad + 56 * s, pad + 56 * s, C.signal, 11);
    // --- top centre: the zone ---
    { const w = 290 * s, px = W / 2 - w / 2; plate(px, pad, w, 46 * s); x.textAlign = 'center';
      const t = rd.state === 'countdown' ? 'ZONE CLOSES AT 1:00' : Z.stage === 0 ? `ZONE CLOSES IN ${mmss(Z.next)}` : Z.tr <= 0 && !Z.shrinking && Z.stage > 5 ? 'ZONE COLLAPSED' : Z.shrinking ? `ZONE SHRINKING · ${mmss(Z.next)}` : Z.tr > 0 ? `ZONE SHRINKS IN ${mmss(Z.next)}` : `ZONE COLLAPSES IN ${mmss(Z.next)}`;
      x.font = `600 ${13 * s}px ${NUM}`; x.fillStyle = Z.shrinking ? C.signal : C.ink; x.fillText(t, W / 2, pad + 20 * s);
      label(`STAGE ${Math.min(Z.stage, 6)} · ${Z.dps > 0 ? `OUTSIDE −${Z.dps} HULL/S` : 'NO DAMAGE YET'}   ${mmss(rd.time)}`, W / 2, pad + 37 * s, C.dim, 9); x.textAlign = 'left'; }
    // --- top right: kill feed ---
    x.textAlign = 'right'; this.feed.forEach((f, k) => { x.globalAlpha = clamp(f.t, 0, 1); x.font = `600 ${12 * s}px ${UI}`; const tw = x.measureText(f.text).width;
      x.fillStyle = C.plate; x.fillRect(W - pad - tw - 16 * s, pad + k * 24 * s, tw + 16 * s, 21 * s); x.fillStyle = f.mine ? C.signal : C.ink; x.fillText(f.text, W - pad - 8 * s, pad + k * 24 * s + 15 * s); }); x.globalAlpha = 1; x.textAlign = 'left';

    // --- bottom left: speed, hull, boost, heat, shield, thrust ---
    if (!o.spectating) { const w = 250 * s, h = 132 * s, px = pad, py = H - pad - h; plate(px, py, w, h);
      x.font = `400 ${28 * s}px ${DISP}`; x.fillStyle = C.ink; x.fillText(String(Math.round(sh.vel.len() * 3.6)), px + 12 * s, py + 36 * s); label('KM/H', px + 108 * s, py + 34 * s);
      label(o.thrust ? 'THRUST' : 'HOVER', px + 168 * s, py + 34 * s, o.thrust ? C.good : C.dim, 10);
      const rows = [['HULL', sh.hull / me.hull0, sh.hull < me.hull0 * 0.3 ? C.alert : C.good], ['BOOST', sh.boost / sh.def.boostCap, sh.boosting ? '#c9f2ff' : C.cyan], ['HEAT', me.heat, me.overheat > 0 ? C.alert : me.heat > 0.7 ? C.signal : '#ffd08a']];
      rows.forEach(([l, f, col], k) => { const yy = py + 52 * s + k * 18 * s; label(l, px + 12 * s, yy + 8 * s); bar(px + 74 * s, yy, w - 88 * s, 8 * s, f, col); });
      if (me.overheat > 0) label('OVERHEATED', px + 150 * s, py + 104 * s, C.alert, 9);
      label('SHIELD', px + 12 * s, py + 122 * s); for (let k = 0; k < rd.rules.shieldCharges; k++) { x.fillStyle = k < me.shieldCharges ? C.cyan : 'rgba(160,210,255,0.15)'; x.fillRect(px + (74 + k * 22) * s, py + 113 * s, 16 * s, 10 * s); }
      if (sh.shield > 0) label(`ON ${sh.shield.toFixed(1)}s`, px + 130 * s, py + 122 * s, C.cyan, 10);
      if (sh.invuln > 0) label('SPAWN PROTECTION', px + 12 * s, py - 8 * s, C.good, 10); }

    // --- bottom right: the arena map ---
    { const S = Math.round(190 * s), px = W - pad - S, py = H - pad - S, b = rd.arena.bounds, k = S / (2 * b.half), M = (wx, wz) => [px + (wx - b.minX) * k, py + (wz - b.minZ) * k];
      x.drawImage(this.base(rd.arena, S), px, py);
      x.save(); x.beginPath(); x.rect(px, py, S, S); x.clip();
      if (rd.state !== 'countdown') { x.lineWidth = 1.5; x.strokeStyle = C.signal; x.beginPath(); const [zx, zy] = M(Z.x, Z.z); x.arc(zx, zy, Z.r * k, 0, Math.PI * 2); x.stroke();
        if (Z.tr > 0 && (Z.tx !== Z.x || Z.tr !== Z.r)) { x.setLineDash([4, 4]); x.strokeStyle = '#ffffff'; x.beginPath(); const [tx, ty] = M(Z.tx, Z.tz); x.arc(tx, ty, Z.tr * k, 0, Math.PI * 2); x.stroke(); x.setLineDash([]); } }
      for (const r of rd.racers) { if (r === me || r.wrecked) continue; const seen = o.sighted.has(r), last = o.lastSeen.get(r); if (!seen && !last) continue;
        const p = seen ? r.ship.pos : last, [mx, my] = M(p.x, p.z); x.globalAlpha = seen ? 1 : 0.35; x.fillStyle = css(o.accentOf(r)); x.beginPath(); x.arc(mx, my, 3.5 * s, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; }
      if (!me.wrecked) { shipAxes(sh.quat, F, U); const [mx, my] = M(sh.pos.x, sh.pos.z), a = Math.atan2(F.z, F.x); x.save(); x.translate(mx, my); x.rotate(a); x.fillStyle = C.ink;
        x.beginPath(); x.moveTo(7 * s, 0); x.lineTo(-5 * s, -4.5 * s); x.lineTo(-5 * s, 4.5 * s); x.closePath(); x.fill(); x.restore(); }
      x.restore(); label(`ALT ${Math.round(sh.pos.y - rd.arena.def.ground)} M`, px, py - 6 * s, C.dim, 9); }

    // --- warnings ---
    const warn = [];
    if (!o.spectating) {
      if (me.outside && Z.dps > 0) warn.push([`OUTSIDE THE ZONE · −${Z.dps} HULL/S`, C.alert]); else if (Z.tr > 0 && !Z.shrinking && Z.next < 15 && Math.hypot(sh.pos.x - Z.tx, sh.pos.z - Z.tz) > Z.tr) warn.push(['MOVE INTO THE NEXT ZONE', C.signal]);
      if (me.edge < rd.rules.edgeWarn) warn.push([me.edge < 0 ? 'ARENA EDGE · TURN BACK' : 'ARENA EDGE AHEAD', me.edge < 0 ? C.alert : C.signal]);
      if (o.incoming) warn.push(['INCOMING ION BOLT', C.ion]);
      if (sh.hull < me.hull0 * 0.25) warn.push(['HULL CRITICAL', C.alert]); }
    x.textAlign = 'center'; warn.forEach(([t, col], k) => { const blink = Math.floor(rd.time * 3) % 2 === 0 || col !== C.alert; x.font = `600 ${15 * s}px ${NUM}`; x.fillStyle = blink ? col : 'rgba(255,82,72,0.5)'; x.fillText(t, W / 2, H * 0.3 + k * 22 * s); }); x.textAlign = 'left';
  }
}
