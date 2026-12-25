// GALACTICUS V26 — the season pass screen: the player's tier and points, the 25 tiers with their boxes and the ship,
// opening boxes (one, or all that are ready) and what came out of them. Pure markup; main.js passAct() does the opening
// through the progression service (src/progress), which draws, pays and saves.
import { walletHTML, esc } from './ui-garage.js';
import { fmtSP, fmtCur } from './progress/index.js';
import { BOXES } from './progress/pass.js';

const n0 = n => Math.round(n).toLocaleString('en-US');
const boxArt = (kind, open) => `<i class="boxart ${kind}${open ? ' open' : ''}" aria-hidden="true"><i class="lid"></i><i class="band"></i></i>`;

function tierCard(t, ships) {
  const ship = t.ship ? ships.find(s => s.id === t.ship) : null, ready = t.state === 'ready', done = t.state === 'claimed';
  const label = ship ? ship.name : BOXES[t.box].name;
  const sub = done ? (ship ? 'In your hangar' : `<b class="${t.content.cur === 'ST' ? 'st' : 'cr'}">+${fmtCur(t.content.cur, t.content.amt)}</b>`)
    : ready ? (ship ? 'Claim it' : 'Open') : fmtSP(t.at);
  const art = ship ? `<i class="shipart" aria-hidden="true" style="--hull:${css(ship.color)};--acc:${css(ship.accent)}"></i>` : boxArt(t.box, done);
  const aria = `Tier ${t.tier}: ${label}, ${done ? 'claimed' : ready ? 'ready' : `needs ${fmtSP(t.at)}`}`;
  return `<button class="tier ${t.state} ${ship ? 'shiptier' : t.box}" data-act="pass" data-arg="claim:${t.tier}"${ready ? '' : ' disabled'} aria-label="${esc(aria)}">
    <span class="tn">${t.tier}</span>${art}<span class="bn">${esc(label)}</span><span class="bs">${sub}</span></button>`;
}
const css = c => `rgb(${c.map(v => Math.round(v * 255)).join(',')})`;

function revealHTML(opened, ships) {
  if (!opened.length) return '';
  const items = opened.map((r, k) => {
    if (r.ship) { const s = ships.find(x => x.id === r.ship);
      return `<div class="reveal ship" style="--d:${k * 0.12}s"><i class="shipart big" aria-hidden="true" style="--hull:${css(s.color)};--acc:${css(s.accent)}"></i><div><b>${esc(s.name)} is yours</b><span>${esc(s.cls)} · ${esc(s.special || '')}. It is in your hangar now, ready to fly, upgrade and paint.</span>
        <button class="btn sm primary" data-act="garage">See it in the garage</button></div></div>`; }
    const what = r.bonusBox ? `Bonus ${BOXES[r.box].name}` : `${BOXES[r.box].name} · tier ${r.tier}`;
    return `<div class="reveal" style="--d:${k * 0.12}s">${boxArt(r.box, true)}<div><span>${esc(what)}</span><b class="${r.cur === 'ST' ? 'st' : 'cr'}">+${fmtCur(r.cur, r.amt)}</b></div></div>`;
  }).join('');
  const sum = opened.filter(r => !r.ship).reduce((a, r) => { a[r.cur] = (a[r.cur] || 0) + r.amt; return a; }, {});
  return `<div class="panel reveals" role="status" aria-live="polite"><h3>${opened.length === 1 ? (opened[0].ship ? 'Ship claimed' : 'Box opened') : `${opened.length} rewards claimed`}</h3><div class="revlist">${items}</div>
    ${opened.length > 1 && (sum.CR || sum.ST) ? `<div class="rw-line"><span>Together</span><b>${sum.CR ? `<span class="cr">+${fmtCur('CR', sum.CR)}</span>` : ''}${sum.CR && sum.ST ? ' · ' : ''}${sum.ST ? `<span class="st">+${fmtCur('ST', sum.ST)}</span>` : ''}</b></div>` : ''}</div>`;
}

export function passHTML(v, o) {
  const back = '<div class="actbar"><div class="row"><button class="btn primary" data-act="back" data-arg="pass">Back</button></div></div>';
  if (!v.ok) return `<div class="col center passcol" style="width:min(760px,100%)"><div class="row between"><div class="kicker">${esc(v.def ? `${v.def.league} · ${v.def.name}` : 'Season pass')}</div>${walletHTML(o.wallet)}</div>
    <h2>Season pass</h2><div class="panel"><p class="lede">${esc(v.message)}</p><p class="lede small">${fmtSP(v.points)} in ${esc(v.id)}.</p></div>${back}</div>`;
  const d = v.def, last = d.tiers.length, shipT = d.tiers[last - 1], ship = o.ships.find(s => s.id === shipT.ship);
  const f = v.complete ? (v.points - v.prevAt) / d.bonus.per : (v.points - v.prevAt) / (v.nextAt - v.prevAt);
  const readyBoxes = v.ready.filter(t => !v.list[t - 1].ship).length + v.bonus.ready;
  const next = v.complete ? `Next bonus box at ${fmtSP(v.nextAt)}` : `Tier ${v.tier + 1} at ${fmtSP(v.nextAt)}`;
  return `<div class="col center passcol" style="width:min(1120px,100%)">
    <div class="row between"><div class="kicker">${esc(d.league)} · ${esc(d.name)}</div>${walletHTML(o.wallet)}</div>
    <h2>Season pass</h2>
    <div class="panel passhead">
      <div class="ptier"><span>Tier</span><b>${v.tier}</b><em>of ${last}</em></div>
      <div class="pprog"><div class="row between num"><b class="sp">${fmtSP(v.points)}</b><span>${next}</span></div>
        <div class="pbar big" role="progressbar" aria-label="Progress to the next tier" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(f * 100)}"><i style="width:${(Math.max(0, Math.min(1, f)) * 100).toFixed(1)}%"></i></div>
        <p class="lede small">Every race pays Season Points: quick races, championships, time trials and online tournaments. A box waits every ${n0(d.per)} SP; at tier ${last} the ${esc(ship.name)} is yours.${v.complete ? ` After tier ${last}, every further ${n0(d.bonus.per)} SP is a bonus ${esc(BOXES[d.bonus.box].name)}.` : ''}</p></div>
      <div class="pact">${readyBoxes ? `<button class="btn primary" data-act="pass" data-arg="all">Open all · ${readyBoxes}</button>` : '<span class="dim small">No box ready</span>'}${v.ready.includes(last) ? `<button class="btn primary" data-act="pass" data-arg="claim:${last}">Claim the ${esc(ship.name)}</button>` : ''}</div>
    </div>
    ${o.note ? `<div class="notice warn" role="status">${esc(o.note)}</div>` : ''}
    ${revealHTML(o.opened, o.ships)}
    <div class="tiers">${v.list.map(t => tierCard(t, o.ships)).join('')}</div>
    ${v.complete ? `<div class="panel bonusrow"><div>${boxArt(d.bonus.box, false)}</div><div><b>Bonus boxes</b><span>${v.bonus.opened} opened · ${v.bonus.ready} ready · one every ${n0(d.bonus.per)} SP after tier ${last}</span></div>
      ${v.bonus.ready ? '<button class="btn sm primary" data-act="pass" data-arg="bonus">Open a bonus box</button>' : ''}</div>` : ''}
    <div class="panel passrules"><h3>How the pass works</h3><p class="lede small">A box holds Credits or Style Tokens, more or less of them: Supply boxes ${n0(BOXES.small.CR[0])}-${n0(BOXES.small.CR[1])} CR or ${BOXES.small.ST[0]}-${BOXES.small.ST[1]} ST, Cargo boxes ${n0(BOXES.medium.CR[0])}-${n0(BOXES.medium.CR[1])} CR or ${BOXES.medium.ST[0]}-${BOXES.medium.ST[1]} ST, Vault boxes ${n0(BOXES.large.CR[0])}-${n0(BOXES.large.CR[1])} CR or ${BOXES.large.ST[0]}-${BOXES.large.ST[1]} ST. Each box's contents are fixed when it is earned; opening reveals them.
      A new season comes with a new version of the game. Then boxes you have not opened are gone, and the new pass starts at zero; everything you opened, and the ${esc(ship.name)} once claimed, stays in your career.</p></div>
    ${back}
  </div>`;
}
