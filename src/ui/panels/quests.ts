// Панель «Задания»: две вкладки — задания на сегодня и долгие достижения со ступенями.
// Вся логика в economy/quests.ts и economy/achievements.ts; здесь только показ и вызовы.
import { COLORS } from '../../config';
import { ACHIEVEMENTS, achievementState, achievementText, achievementsBadge, claimAchievement, type AchievementDef } from '../../economy/achievements';
import { QUEST_BY_ID, QUEST_CHEST, claimQuest, claimQuestChest, questChestReady, questReady, questText, questsBadge } from '../../economy/quests';
import { PRESS_SINK, isPressed, pressTint, text, UI_LINE } from '../../render/util';
import type { Game } from '../../state';
import { fmtLeft, msToDayAfter } from '../../time';
import { fmt } from '../../util';
import { paragraph, progressBar, redBadge, rewardRow, sheet, uiBtn, zone, type Frame, type Rect } from '../kit';
import { closePanel, showReward } from '../panels';

type Tab = 'today' | 'ach';
let tab: Tab = 'today';
let page = 0;

const ROW_GAP = 6;

/** Плашка-строка под задание или достижение. */
function card(ctx: CanvasRenderingContext2D, r: Rect, hot: boolean): void {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 14);
  ctx.fillStyle = hot ? '#ffefbf' : '#f1e3c0';
  ctx.fill();
  ctx.lineWidth = hot ? 3 : 2.2;
  ctx.strokeStyle = hot ? '#f0a03a' : '#c9b58a';
  ctx.stroke();
}

/** Полоса прогресса с подписью внутри. */
function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, value: number, goal: number): void {
  progressBar(ctx, x, y, w, h, goal ? value / goal : 0);
  text(ctx, `${fmt(Math.min(value, goal))} из ${fmt(goal)}`, x + w / 2, y + h / 2 + 0.5, Math.min(12, h - 2), COLORS.outline, { stroke: null, weight: 800, maxW: w - 10 });
}

/** Галочка и подпись «получено». */
function doneMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, label: string, maxW: number): void {
  ctx.beginPath();
  ctx.arc(cx - maxW / 2 + 10, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#58c25a';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - maxW / 2 + 5.5, cy);
  ctx.lineTo(cx - maxW / 2 + 9, cy + 3.5);
  ctx.lineTo(cx - maxW / 2 + 15, cy - 3.5);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  text(ctx, label, cx - maxW / 2 + 26, cy + 1, 13, '#3f7a32', { align: 'left', stroke: null, maxW: maxW - 26 });
}

export function drawQuests(f: Frame, g: Game): void {
  const { ctx } = f;
  const s = sheet(f, 'Задания', tab === 'ach' ? 600 : 500, closePanel);

  // вкладки (как в мастерской) и красные значки на тех, где есть что забрать
  const tabW = (s.inner - 8) / 2;
  const tabs: { id: Tab; label: string; badge: boolean }[] = [
    { id: 'today', label: 'На сегодня', badge: questsBadge(g.save) },
    { id: 'ach', label: 'Достижения', badge: achievementsBadge(g.save) },
  ];
  tabs.forEach((t, i) => {
    const r: Rect = { x: s.px + i * (tabW + 8), y: s.top - 4, w: tabW, h: 34 };
    const on = tab === t.id;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = on ? '#f0a03a' : '#ecdcb8';
    ctx.fill();
    if (on) {
      ctx.lineWidth = UI_LINE;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
    }
    text(ctx, t.label, r.x + r.w / 2, r.y + r.h / 2 + 1, 16, on ? '#ffffff' : '#8a6a3b', on ? { lw: 4, maxW: r.w - 30 } : { stroke: null, maxW: r.w - 30 });
    pressTint(ctx, r.x, r.y, r.w, r.h, 12);
    zone(`quests.tab.${t.id}`, r, () => {
      tab = t.id;
    });
    if (t.badge) redBadge(ctx, r.x + r.w - 12, r.y + 4, f.t, 8);
  });

  const top = s.top + 42;
  if (tab === 'today') drawToday(f, g, s.px, top, s.inner, s.bottom);
  else drawAch(f, g, s.px, top, s.inner, s.bottom);
}

// ---------- на сегодня ----------
function drawToday(f: Frame, g: Game, x: number, y0: number, w: number, bottom: number): void {
  const { ctx } = f;
  const list = g.save.quests.list;
  const btnW = 92;
  const leftW = w - btnW - 30;
  let y = y0;
  if (!list.length) {
    paragraph(ctx, 'Заданий пока нет. Бобры из отдела заданий ещё печатают их на машинке.', x + 4, y + 10, w - 8, 14, '#6b4a2b', 3, 700, 'center');
  }
  list.forEach((q, i) => {
    const def = QUEST_BY_ID[q.id];
    if (!def) return;
    const r: Rect = { x, y, w, h: 76 };
    const ready = questReady(q);
    card(ctx, r, ready);
    text(ctx, questText(def), r.x + 12, r.y + 16, 14, COLORS.outline, { align: 'left', stroke: null, maxW: leftW });
    bar(ctx, r.x + 12, r.y + 30, leftW, 16, q.n, def.goal);
    rewardRow(ctx, def.reward, r.x + 12 + leftW / 2, r.y + 61, 15, leftW);
    const br: Rect = { x: r.x + r.w - btnW - 10, y: r.y + 18, w: btnW, h: 40 };
    if (ready) uiBtn(f, `quests.claim.${i}`, br, 'Забрать', 'go', () => showReward('Задание выполнено', claimQuest(g.save, i)));
    else if (q.claimed) doneMark(ctx, br.x + br.w / 2, br.y + br.h / 2, 'получено', br.w);
    y += r.h + ROW_GAP;
  });

  // сундук за все три
  if (list.length) {
    const r: Rect = { x, y: y + 2, w, h: 68 };
    const ready = questChestReady(g.save);
    card(ctx, r, ready);
    text(ctx, 'Все три — сундук', r.x + 12, r.y + 20, 15, COLORS.outline, { align: 'left', stroke: null, maxW: leftW });
    rewardRow(ctx, QUEST_CHEST, r.x + 12 + leftW / 2, r.y + 47, 18, leftW);
    const br: Rect = { x: r.x + r.w - btnW - 10, y: r.y + 14, w: btnW, h: 40 };
    if (ready) uiBtn(f, 'quests.chest', br, 'Забрать', 'go', () => showReward('Сундук заданий', claimQuestChest(g.save)));
    else if (g.save.quests.chest) doneMark(ctx, br.x + br.w / 2, br.y + br.h / 2, 'получено', br.w);
    y = r.y + r.h;
  }

  // когда сменятся задания
  text(ctx, `Новые задания через ${fmtLeft(msToDayAfter(g.save.quests.day))}`, x + w / 2, Math.min(bottom - 8, y + 20), 12.5, '#8a6a3b', { stroke: null, weight: 700, maxW: w });
}

// ---------- достижения ----------
const ACH_H = 68;

/** Порядок: сначала готовые к получению, потом в процессе, пройденные — в конце. */
function sortedAchievements(g: Game): AchievementDef[] {
  const rank = (a: AchievementDef): number => {
    const st = achievementState(g.save, a);
    return st.ready ? 0 : st.goal === null ? 2 : 1;
  };
  return ACHIEVEMENTS.map((a, i) => ({ a, i })).sort((p, q) => rank(p.a) - rank(q.a) || p.i - q.i).map((p) => p.a);
}

function drawAch(f: Frame, g: Game, x: number, y0: number, w: number, bottom: number): void {
  const { ctx } = f;
  const list = sortedAchievements(g);
  const pagerH = 40;
  const perPage = Math.max(3, Math.floor((bottom - y0 - pagerH + ROW_GAP) / (ACH_H + ROW_GAP)));
  const pages = Math.ceil(list.length / perPage);
  page = Math.max(0, Math.min(pages - 1, page));

  const btnW = 88;
  const leftW = w - btnW - 30;
  let y = y0;
  for (const a of list.slice(page * perPage, (page + 1) * perPage)) {
    const st = achievementState(g.save, a);
    const r: Rect = { x, y, w, h: ACH_H };
    card(ctx, r, st.ready);
    // название и ступени точками
    const dotsW = a.tiers.length * 13;
    text(ctx, a.name, r.x + 12, r.y + 15, 14, COLORS.outline, { align: 'left', stroke: null, maxW: leftW - dotsW - 6 });
    a.tiers.forEach((_, k) => {
      ctx.beginPath();
      ctx.arc(r.x + 12 + leftW - dotsW + k * 13 + 6, r.y + 15, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = k < st.claimed ? '#f0a03a' : '#dccba6';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = k < st.claimed ? COLORS.outline : '#b9a885';
      ctx.stroke();
    });
    if (st.goal === null) {
      text(ctx, 'Все ступени взяты', r.x + 12, r.y + 40, 13, '#3f7a32', { align: 'left', stroke: null, maxW: leftW });
      doneMark(ctx, r.x + r.w - btnW / 2 - 10, r.y + r.h / 2, 'пройдено', btnW);
    } else {
      text(ctx, achievementText(a, st.goal), r.x + 12, r.y + 32, 12, '#6b4a2b', { align: 'left', stroke: null, weight: 700, maxW: leftW });
      bar(ctx, r.x + 12, r.y + 44, leftW, 15, st.value, st.goal);
      if (st.reward) rewardRow(ctx, st.reward, r.x + r.w - btnW / 2 - 10, r.y + 17, 14, btnW);
      const br: Rect = { x: r.x + r.w - btnW - 10, y: r.y + 28, w: btnW, h: 32 };
      if (st.ready) uiBtn(f, `quests.ach.${a.id}`, br, 'Забрать', 'go', () => showReward(a.name, claimAchievement(g.save, a.id)));
    }
    y += ACH_H + ROW_GAP;
  }

  // листание: ‹ 1 / 2 ›
  const py = bottom - pagerH + 4;
  const cx = x + w / 2;
  const arrow = (id: string, bx: number, dir: -1 | 1, can: boolean, fn: () => void): void => {
    uiBtn(f, id, { x: bx, y: py, w: 56, h: 32 }, '', can ? 'pick' : 'off', fn);
    // стрелка рисуется фигурой: шрифтовой символ на такой кнопке слишком мелкий
    const down = can && isPressed(ctx, bx, py, 56, 36);
    const mx = bx + 28;
    const my = py + 16 + (down ? PRESS_SINK : 0);
    ctx.beginPath();
    ctx.moveTo(mx - dir * 5, my - 8);
    ctx.lineTo(mx + dir * 5, my);
    ctx.lineTo(mx - dir * 5, my + 8);
    ctx.lineWidth = UI_LINE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = can ? '#ffffff' : '#aaa290';
    ctx.stroke();
  };
  arrow('quests.prev', cx - 110, -1, page > 0, () => {
    page--;
  });
  arrow('quests.next', cx + 54, 1, page < pages - 1, () => {
    page++;
  });
  text(ctx, `${page + 1} из ${pages}`, cx, py + 17, 15, '#6b4a2b', { stroke: null, weight: 800, maxW: 90 });
}
