// Watches whole headless runs from outside the rules and reports what they felt like: failed loops and why, gaps with
// nothing to do, what hurt KILO and whether it could be seen coming, how the live conduits and the guardian were used.
// node tools/diagnose.mjs [runs] [path to another copy of the game, to compare the same seeds]; FROM=1001 starts at that seed
// These are automated pilots, not people.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const pct = (list, p) => (list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(p * list.length))] : NaN);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
// Mindless styles, to look for exploits: circling the star across every spoke, circling the rim, weaving over the arcs,
// pressing random arrows, and drawing small circles anywhere. They start like everyone else; "+net" hands them the whole
// network from the first second, which no player ever gets, so those runs say nothing about how a style scores.
const orbit = (radius, weave = 0) => ({ decide: ({ kilo, time }) => { const d = Math.hypot(kilo.x, kilo.z) || 1, x = kilo.x / d, z = kilo.z / d, pull = (radius + (Math.sin(time * 4) > 0 ? weave : -weave) - d) * 0.8, a = Math.round(Math.atan2(x + z * pull, -z + x * pull) / (Math.PI / 4)) * (Math.PI / 4); return { x: Math.round(Math.cos(a)), z: Math.round(Math.sin(a)) }; } });
const dice = (seed) => { let v = (seed * 7919 + 13) % 2147483647; return () => (v = (v * 16807) % 2147483647) / 2147483647; };
const arrow = (a) => ({ x: Math.round(Math.cos(a)), z: Math.round(Math.sin(a)) }), EIGHTH = Math.PI / 4;
const mash = (seed) => { const roll = dice(seed); let out = { x: 0, z: 0 }, wait = 0; return { decide: (_, dt) => { if ((wait -= dt) <= 0) { wait = 0.12 + roll() * 0.5; out = arrow(Math.floor(roll() * 8) * EIGHTH); } return out; } }; };
const spin = (seed) => { const roll = dice(seed); let a = roll() * 6.28, way = 1, wait = 0; return { decide: (_, dt) => { if ((wait -= dt) <= 0) { wait = 1.6 + roll() * 2.5; way = roll() < 0.5 ? 1 : -1; } a += way * 4.1 * dt; return arrow(Math.round(a / EIGHTH) * EIGHTH); } }; };
const STYLES = { hub: () => orbit(3.6), rim: () => orbit(7.6), weave: () => orbit(5.5, 1.5), mash, spin };
const num = (v, d = 1) => (Number.isFinite(v) ? +v.toFixed(d) : '-');

async function watch({ root, skill, seeds, options }) {
  const at = (p) => import(pathToFileURL(resolve(root, 'game/src', p)));
  const { ForgeWorld } = await at('forge_world.js'), { Autopilot, SKILL } = await at('autopilot.js'), rules = await at('forge_rules.js'), { crossSegments, polygonArea, encloses } = await at('loop_geometry.js');
  for (const [k, v] of Object.entries(JSON.parse(process.env.TUNE ?? '{}'))) Object.assign(rules[k], v); // try other numbers: TUNE='{"RELAY":{"cells":4}}'
  const { STEP, TRAIL, SPAWN } = rules, rows = [];
  for (const seed of seeds) {
    const w = new ForgeWorld(seed, options), [style, gift] = skill.split('+'), pilot = STYLES[style]?.(seed) ?? new Autopilot(SKILL[style], (seed - 1) * 97 + 11);
    const r = { seed, gaps: [], fails: { small: 0, expired: 0, severed: 0, empty: 0, mine: 0, shield: 0, conduitExpired: 0 }, good: 0, wire: 0, wireCatch: 0, harm: [], relayAt: [], windows: 0, bossHits: 0, timeline: [], anchors: 0, sizes: [], wireStreak: 0, plain: 0, crossings: 0, answers: [], parts: { base: 0, group: 0, combo: 0, conduit: 0, star: 0 }, own: 0, assisted: 0, luck: 0, luckLoops: 0, luckAssisted: 0, line: 0 };
    if (gift === 'net') w.relays.forEach((relay) => { relay.live = true; });
    let path = [], anchor = null, last = 0, streak = 0, cutS = -1, s = 0, mark = 10; const seenFor = new Map();
    while (!w.over) {
      const d = pilot.decide(w, STEP), from = { x: w.kilo.x, z: w.kilo.z };
      w.step(STEP, d.x, d.z);
      const to = { x: w.kilo.x, z: w.kilo.z }, moved = Math.hypot(to.x - from.x, to.z - from.z); s += moved;
      const events = w.events.splice(0), closed = events.find((e) => e.type === 'circuit'), spoiled = events.some((e) => e.type === 'spoiled');
      if (w.time >= mark) { r.timeline.push(w.score); mark += 10; }
      // A crossing of the line KILO drew that did not close, up to 1.5 s after the line stopped counting.
      if (moved > 1e-6 && !closed && !spoiled) {
        for (let i = 0; i + 1 < path.length; i += 1) {
          if (s - path[i + 1].s < TRAIL.neck) break;
          const hit = crossSegments(from, to, path[i], path[i + 1]); if (!hit) continue;
          const age = w.time - path[i].t, area = polygonArea([hit, ...path.slice(i + 1)]);
          if (area < TRAIL.minArea) { if (area > 0.35) r.fails.small += 1; } else if (path[i].s <= cutS) r.fails.severed += 1; else if (age > TRAIL.life) r.fails.expired += 1;
          path = path.slice(i + 1); break;
        }
        for (const relay of w.relays) {
          if (!relay.live || !crossSegments(from, to, { x: 0, z: 0 }, relay)) continue;
          r.crossings += 1;
          if (anchor && w.time - anchor.t < TRAIL.life + 1.5) { const poly = [anchor, ...path.filter((p) => p.t >= anchor.t), to]; if (anchor.relay !== relay.index) poly.push({ x: 0, z: 0 }); if (polygonArea(poly) > TRAIL.minArea && w.time - anchor.t > TRAIL.life) r.fails.conduitExpired += 1; }
          anchor = { ...to, t: w.time, relay: relay.index }; r.anchors += 1;
        }
      }
      if (moved > 1e-6 && (!path.length || Math.hypot(to.x - path[path.length - 1].x, to.z - path[path.length - 1].z) > TRAIL.sample)) path.push({ ...to, t: w.time, s });
      while (path.length && w.time - path[0].t > TRAIL.life + 1.5) path.shift();
      for (const e of events) {
        if (e.type === 'circuit') {
          const worth = e.caught.length > 0 || events.some((o) => o.type === 'guardianHit' || o.type === 'ignite');
          if (e.caught.length > 0) { // where the points came from, and whether the pilot had meant to draw round that place
            const p = r.parts, base = e.caught.reduce((n, c) => n + rules.FOES[c.kind].score, 0), group = base * (rules.groupFactor?.(e.caught.length) ?? 1 + rules.GROUP_BONUS * Math.min(e.caught.length - 1, 5)), power = e.power ?? 1, doubled = events.some((o) => o.type === 'ignite') ? 1 : w.ignited ? 2 : 1;
            p.base += base; p.group += group - base; p.combo += group * (e.chain - 1); p.conduit += group * e.chain * (power - 1); p.star += group * e.chain * power * (doubled - 1);
            const wired = (e.via?.length ?? 0) > 0, meant = pilot.plan && encloses(e.poly, pilot.plan.x, pilot.plan.z, 0.8);
            r[wired ? 'assisted' : 'own'] += e.points; if (!meant) { r.luck += e.points; r.luckLoops += 1; if (wired) r.luckAssisted += 1; }
          }
          if (worth) { r.plain += e.points / (e.power ?? 1) / (w.ignited ? 2 : 1); r.good += 1; r.gaps.push(w.time - last); last = w.time; r.sizes.push(e.caught.length); if (e.viaWire || e.via?.length) { r.wire += 1; r.wireCatch += e.caught.length; streak += 1; r.wireStreak = Math.max(r.wireStreak, streak); } else streak = 0; }
          else if (events.some((o) => o.type === 'deflect')) r.fails.shield += 1; else r.fails.empty += 1;
          path = []; anchor = e.viaWire || e.via?.length ? { ...to, t: w.time, relay: anchor?.relay } : null; cutS = -1;
          for (const a of r.answers) if (w.time - a.t < 3.5) { a.caught += e.caught.length; a.best = Math.max(a.best, e.caught.length); }
        } else if (e.type === 'answer') r.answers.push({ relay: e.relay, t: w.time, caught: 0, best: 0, hits: 0 });
        else if (e.type === 'spoiled') { r.fails.mine += 1; path = []; }
        else if (e.type === 'sever') cutS = s; else if (e.type === 'relay') { r.relayAt.push(w.time); last = w.time; }
        else if (e.type === 'exposed') r.windows += 1; else if (e.type === 'guardianHit' && w.time > (r.bossAt ?? 99)) r.bossHits += 1;
        else if (e.type === 'guardian') r.bossAt = w.time; else if (e.type === 'guardianDown') r.bossDown = w.time; else if (e.type === 'ignite') r.ignite = w.time;
        else if (e.type === 'hurt') {
          for (const a of r.answers) if (w.time - a.t < 3.5 && a.relay >= 0) a.hits += 1;
          const near = w.foes.filter((f) => f.kind !== 'mine' && f.age > SPAWN.warp && Math.hypot(f.x - to.x, f.z - to.z) < 2.2).length;
          const source = e.by === 'eclipse' ? `eclipse ${w.guardian?.state === 'strike' ? w.guardian.attack : 'body'}` : e.by;
          const foe = w.foes.concat(w.guardian ?? []).filter((f) => f.kind === e.by).sort((a, b) => Math.hypot(a.x - to.x, a.z - to.z) - Math.hypot(b.x - to.x, b.z - to.z))[0];
          const charged = foe && w.kilo.vx * (foe.x - to.x) + w.kilo.vz * (foe.z - to.z) > 0; // KILO was steering into it
          r.harm.push({ by: source, t: w.time, near, charged });
        }
      }
      if (w.over) r.gaps.push(w.time - last);
    }
    rows.push({ ...r, tally: { ...w.tally }, score: w.score, plain: Math.round(r.plain), time: w.time, survived: w.survived, first: w.stats.firstCapture, captured: w.stats.captured, chain: w.stats.bestChain, hits: w.stats.hits, ignited: w.ignited, live: w.relaysLive, seconds: w.time });
  }
  return rows;
}

/** Mean points a run by where they came from; the shares add up to the whole score. */
function anatomy(rows) {
  const avg = (f) => rows.reduce((n, r) => n + f(r), 0) / rows.length, total = avg((r) => r.score) || 1, cell = (v) => `${num(v, 0)} (${num((100 * v) / total, 0)}%)`;
  return {
    'mean score': num(total, 0),
    'machines / group / combo / conduit / star x2': ['base', 'group', 'combo', 'conduit', 'star'].map((k) => cell(avg((r) => r.parts[k]))).join(' / '),
    'relays / boss / ignition / survival': [cell(avg((r) => r.tally.relays)), cell(avg((r) => r.tally.guardian)), cell(avg((r) => r.tally.ignition)), cell(avg((r) => r.tally.survive + r.tally.flawless))].join(' / '),
    'own loops / conduit loops': `${cell(avg((r) => r.own))} / ${cell(avg((r) => r.assisted))}`,
    'not aimed at': `${cell(avg((r) => r.luck))}, ${num((100 * avg((r) => r.luckLoops)) / Math.max(0.01, avg((r) => r.good)), 0)}% of loops`,
  };
}

export function digest(rows) {
  const minutes = rows.reduce((n, r) => n + r.seconds, 0) / 60, all = (f) => rows.flatMap(f), sum = (f) => rows.reduce((n, r) => n + f(r), 0);
  const fails = Object.fromEntries(Object.keys(rows[0].fails).map((k) => [k, num(sum((r) => r.fails[k]) / minutes)]));
  const harm = {}; for (const h of all((r) => r.harm)) harm[h.by] = (harm[h.by] ?? 0) + 1;
  const good = sum((r) => r.good), bad = sum((r) => Object.values(r.fails).reduce((a, b) => a + b, 0)), relay = (n) => num(pct(rows.map((r) => r.relayAt[n]).filter(Boolean), 0.5));
  return {
    survive: `${num((100 * rows.filter((r) => r.survived).length) / rows.length, 0)}%`, medianSeconds: num(pct(rows.map((r) => r.time), 0.5)),
    score: [0.1, 0.5, 0.9].map((p) => pct(rows.map((r) => r.score), p)).join(' / '), firstCapture: [0.5, 0.9].map((p) => num(pct(rows.map((r) => r.first ?? 60), p))).join(' / '),
    ...anatomy(rows),
    'catch points, no bonus': [0.1, 0.5, 0.9].map((p) => pct(rows.map((r) => r.plain), p)).join(' / '),
    capturesPerMin: num(sum((r) => r.captured) / minutes), circuitsPerMin: num(good / minutes), 'gap p50/p90/worst': [0.5, 0.9, 1].map((p) => num(pct(all((r) => r.gaps), p))).join(' / '),
    failedShare: `${num((100 * bad) / (bad + good), 0)}%`, 'fails per min': Object.entries(fails).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v}`).join(', '),
    hitsPerRun: num(sum((r) => r.hits) / rows.length, 2), 'hits per run by': Object.entries(harm).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${num(v / rows.length, 2)}`).join(', '),
    'KILO drove into it': `${num((100 * all((r) => r.harm).filter((h) => h.charged).length) / Math.max(1, all((r) => r.harm).length), 0)}%`,
    'relay 1/2/3 at': [0, 1, 2].map(relay).join(' / '), 'runs with 1/2/3': [1, 2, 3].map((n) => `${num((100 * rows.filter((r) => r.relayAt.length >= n).length) / rows.length, 0)}%`).join(' / '),
    conduitCircuits: `${num(sum((r) => r.wire) / rows.length)} a run, ${num((100 * sum((r) => r.wire)) / Math.max(1, good), 0)}% of circuits`, 'mean catch own/conduit': `${num((sum((r) => r.sizes.reduce((a, b) => a + b, 0)) - sum((r) => r.wireCatch)) / Math.max(1, good - sum((r) => r.wire)), 2)} / ${num(sum((r) => r.wireCatch) / Math.max(1, sum((r) => r.wire)), 2)}`,
    answers: [0, 1, 2].map((k) => { const l = all((r) => r.answers).filter((a) => a.relay === k); return `${num(l.length / rows.length)}x ${num(mean(l.map((a) => a.caught)), 2)}c ${num(mean(l.map((a) => a.best)), 2)}b ${num(mean(l.map((a) => a.hits)), 2)}h`; }).join(' / '),
    'arrive/broken/ignited': ['bossAt', 'bossDown', 'ignite'].map((k) => { const t = rows.map((r) => r[k]).filter(Boolean).sort((a, b) => a - b); return t.length ? num(t[t.length >> 1]) : '-'; }).join(' / '),
    'boss windows/hits': `${num(mean(rows.filter((r) => r.bossAt).map((r) => r.windows)))} / ${num(mean(rows.filter((r) => r.bossAt).map((r) => r.bossHits)))}`, bossDown: `${num((100 * rows.filter((r) => r.bossDown).length) / rows.length, 0)}%`, ignite: `${num((100 * rows.filter((r) => r.ignited).length) / rows.length, 0)}%`,
    'score at 10..60': [0, 1, 2, 3, 4, 5].map((i) => num(pct(rows.map((r) => r.timeline[i]).filter((v) => v !== undefined), 0.5), 0)).join(' '),
  };
}

export async function survey(root, runs, skills = ['novice', 'regular', 'expert'], options = {}) {
  const parts = Math.max(2, Math.floor((availableParallelism() - 1) / skills.length)), out = {};
  await Promise.all(skills.map(async (skill) => {
    const rows = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((done, fail) => {
      const seeds = Array.from({ length: runs }, (_, i) => i + Number(process.env.FROM ?? 1)).filter((v) => v % parts === part);
      new Worker(new URL(import.meta.url), { workerData: { diagnose: true, root, skill, seeds, options } }).once('message', done).once('error', fail);
    })));
    out[skill] = rows.flat().sort((a, b) => a.seed - b.seed);
  }));
  return out;
}

if (!isMainThread && workerData?.diagnose) parentPort.postMessage(await watch(workerData));
else if (isMainThread && process.argv[1]?.endsWith('diagnose.mjs')) {
  const runs = Number(process.argv[2] ?? 72), root = process.argv[3] ?? '.', options = process.env.OPTIONS ? JSON.parse(process.env.OPTIONS) : {};
  const skills = process.env.SKILLS?.split(',') ?? ['novice', 'regular', 'expert'], all = await survey(root, runs, skills, options), table = {};
  for (const skill of skills) for (const [k, v] of Object.entries(digest(all[skill]))) (table[k] ??= {})[skill] = v;
  for (const [k, v] of Object.entries(table)) console.log(k.padEnd(24), skills.map((n) => `${n}: ${v[n]}`).join('\n'.padEnd(26)));
}
