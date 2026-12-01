// Логика ботов прототипа (выполняется в странице). Экспортирует window.__protoRun.
// Профили:
//  skilled  — уворачивается от красных кругов (реакция 0.3 с), обходит пни, заходит в тайники,
//             выбирает карточки по приоритету;
//  average  — то же с реакцией 0.5 с и без обхода пней;
//  careless — не уворачивается, берёт первую карточку, тайники игнорирует.
// Все идут вперёд по тропе и поворачивают к площадке/сундуку по стрелке-подсказке (реакция 0.4 с).
window.__protoRun = function ({ profile, frames, hold = 0 }) {
  const G = window.__game;
  const g = G.g;
  const B = (window.__pb ||= { since: -1 });
  // метрика наземной метки (как в игре: эллипс, приплюснутый по вертикали экрана)
  const A = (25 * Math.PI) / 180;
  const gd = (du, dv) => Math.hypot(du * Math.cos(A) + dv * Math.sin(A), (-du * Math.sin(A) + dv * Math.cos(A)) / 0.58);
  const dist = (z, pu, pv) => (z.e ? gd(pu - z.u, pv - z.v) : Math.hypot(pu - z.u, pv - z.v));
  const PRIORITY = ['weapon', 'hide', 'regen', 'mineFrost', 'rapid', 'ally', 'mineBlast', 'heavy', 'bark', 'mineShock', 'mineVoid', 'sap', 'ricochet', 'eye', 'burn', 'paws', 'greed'];
  for (let f = 0; f < frames; f++) {
    if (g.phase === 'won' || g.phase === 'lost') return { done: true };
    if (g.phase === 'info') {
      // окно-подсказка: «прочитать» и нажать «Понятно» (игра на паузе)
      if (g.info.t < Math.max(0.35, hold)) { G.step(1); continue; }
      G.closeInfo();
      continue;
    }
    if (g.phase === 'cards') {
      // для скриншота: дать окну выбора постоять
      if (g.choice.t < hold) return { done: false };
      const cards = g.choice.cards;
      let i = 0;
      if (profile !== 'careless') {
        let best = 1e9;
        cards.forEach((c, j) => { const r = PRIORITY.indexOf(c); if (r < best) { best = r; i = j; } });
      }
      G.choose(i);
      continue;
    }
    const h = g.hero;
    const wallGap = h.u - g.wall.u;
    let goal = null;
    const hint = G.hint();
    if (hint) { if (B.since < 0) B.since = g.time; } else B.since = -1;
    if (hint && g.time - B.since >= 0.4) goal = { u: hint.u, v: hint.chest ? hint.v + 40 : hint.v, r: 6 };
    if (!goal && profile !== 'careless' && wallGap > 330) {
      for (const c of g.caches) if (!c.opened && !c.lost && Math.hypot(c.u - h.u, c.v - h.v) < 320 && c.u > h.u - 120) { goal = { u: c.u, v: c.v, r: 4 }; break; }
    }
    // бой с боссом: держаться на дистанции вокруг него, медленно обходя по кругу
    const BS = g.boss;
    if (BS && BS.state === 0 && (BS.active || Math.hypot(BS.u - h.u, BS.v - h.v) < 420)) {
      let a0 = Math.atan2(h.v - BS.v, h.u - BS.u);
      if (profile !== 'careless') a0 += 0.25;
      const R = 240;
      goal = { u: BS.u + Math.cos(a0) * R, v: Math.max(-128, Math.min(128, BS.v + Math.sin(a0) * R)), r: 10 };
    }
    if (!goal) goal = { u: h.u + 150, v: 0, r: 4 };
    let du = goal.u - h.u, dv = goal.v - h.v;
    let d = Math.hypot(du, dv);
    let mu = 0, mv = 0;
    if (d > goal.r) { mu = du / d; mv = dv / d; }
    if (profile !== 'careless') {
      // реакция: опасность «замечена» не сразу
      const react = profile === 'skilled' ? 0.3 : 0.5;
      const dangers = [];
      for (const s of g.slams) if (s.t >= react) dangers.push({ u: s.u, v: s.v, r: s.r + 22, rem: s.dur - s.t, e: true });
      for (const c of g.cones) if (c.t >= react) dangers.push({ u: c.u1, v: c.v1, r: c.r + 22, rem: c.dur - c.t, e: true });
      if (profile === 'skilled') for (const s of g.stumps) if (s.state === 0) dangers.push({ u: s.u, v: s.v, r: 55, rem: 0.2 });
      // смоляк/бум-гриб с подожжённым запалом
      for (const t of g.trees) if (t.fuse > 0) dangers.push({ u: t.u, v: t.v, r: 85 + 22, rem: t.fuse, e: true });
      let eu = 0, ev = 0, inside = false;
      for (const z of dangers) {
        const a = h.u - z.u, b = h.v - z.v; const dd = dist(z, h.u, h.v) || 0.01;
        if (dd < z.r) { inside = true; const w = 1 + (z.r - dd) / z.r; eu += (a / dd) * w; ev += (b / dd) * w; }
      }
      // свободно ли идти в направлении (cu,cv) на dist: нет стволов и края тропы
      const free = (cu, cv, dist) => {
        const pu = h.u + cu * dist, pv = h.v + cv * dist;
        if (Math.abs(pv) > 134 || pu < g.wall.u + 30) return false;
        for (const t of g.trees) { if (t.state === 0 && Math.abs(t.u - pu) < 45 && Math.hypot(t.u - pu, t.v - pv) < 41) return false; }
        return true;
      };
      const danger = (pu, pv, horizon) => dangers.reduce((acc, z) => acc + (z.rem < horizon && dist(z, pu, pv) < z.r ? 1 + (z.r - dist(z, pu, pv)) / z.r : 0), 0);
      if (inside) {
        // 16 направлений: выбираем свободное, где опасность ниже; при равенстве — по цели и прочь от стены
        let best = null, bs = 1e9;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2, cu = Math.cos(a), cv = Math.sin(a);
          if (!free(cu, cv, 26)) continue;
          const sc = danger(h.u + cu * 55, h.v + cv * 55, 9) * 10 - (cu * mu + cv * mv) * 0.5 - (wallGap < 200 ? cu * 2 : 0);
          if (sc < bs) { bs = sc; best = [cu, cv]; }
        }
        if (best) { mu = best[0]; mv = best[1]; }
      } else if (mu || mv) {
        if (danger(h.u + mu * 30, h.v + mv * 30, 1.1) > 0) {
          let found = false;
          for (const ang of [0.7, -0.7, 1.4, -1.4]) {
            const cu = mu * Math.cos(ang) - mv * Math.sin(ang), cv = mu * Math.sin(ang) + mv * Math.cos(ang);
            if (danger(h.u + cu * 30, h.v + cv * 30, 1.1) === 0) { mu = cu; mv = cv; found = true; break; }
          }
          if (!found && wallGap > 120) { mu = 0; mv = 0; }
        }
      }
    }
    // мины: беспечный жмёт кнопку как только готова, остальные — когда рядом враги или кучка деревьев
    for (const k of ['mineBlast', 'mineFrost', 'mineShock', 'mineVoid']) {
      if (!(g.perks[k] > 0) || g.mineCharge[k] < 1) continue;
      let use = profile === 'careless';
      if (!use) {
        const R = G.CFG.mines.radius[k] * G.CFG.mines.triggerK;
        let score = 0;
        for (const t of g.trees) if (t.state === 0 && Math.abs(t.u - h.u) < R + 10 && gd(t.u - h.u, t.v - h.v) < R) score += t.kind === 0 ? 1 : 2.5;
        for (const s of g.stumps) if (s.state === 0 && gd(s.u - h.u, s.v - h.v) < R) score += 2;
        if (BS && BS.state === 0 && BS.active && gd(BS.u - h.u, BS.v - h.v) < R + 60) score += 5;
        use = score >= 3;
      }
      if (use && G.mine(k)) break;
    }
    if (mu || mv) G.setMoveWorld(mu, mv); else G.setMove(0, 0);
    G.step(1);
  }
  return { done: false };
};
