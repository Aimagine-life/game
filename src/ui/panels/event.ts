// Панель «Событие недели»: правило, оружие недели, шкала очков и пять вех с наградами.
import { COLORS } from '../../config';
import { LOOK_NEW, WEAPONS } from '../../arsenal';
import { claimEvent, eventLeft, eventOf, eventReady, trialWeapon } from '../../economy/events';
import { drawWeaponIcon } from '../../render/icons';
import { plate, text, UI_LINE } from '../../render/util';
import type { Game } from '../../state';
import { fmtLeft } from '../../time';
import { fmt } from '../../util';
import { paragraph, progressBar, wrapLines, rewardRow, sheet, uiBtn, type Frame, type Rect } from '../kit';
import { closePanel, showReward } from '../panels';

const ROW_H = 40;
const ROW_GAP = 5;
const TRIAL_H = 62;

/** Забрать ближайшую готовую веху. */
function claim(g: Game): void {
  const got = claimEvent(g.save);
  if (got) showReward('Награда недели', got);
}

/** Карточка оружия недели: рисунок и подпись про мастерскую. */
function drawTrial(f: Frame, id: NonNullable<ReturnType<typeof trialWeapon>>, x: number, y: number, w: number, h: number): void {
  const { ctx } = f;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = '#ffe9b0';
  ctx.fill();
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = '#c9811c';
  ctx.stroke();
  drawWeaponIcon(ctx, id, LOOK_NEW, x + 40, y + h / 2, 48, f.dpr, f.t);
  ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
  text(ctx, `Оружие недели: ${WEAPONS[id].name}`, x + 74, y + 20, 13.5, COLORS.outline, { align: 'left', stroke: null, maxW: w - 86 });
  paragraph(ctx, 'Всю неделю его можно взять в бой в мастерской, даже если оно не открыто.', x + 74, y + 32, w - 86, 11.5, '#6b4a2b', 2);
}

/** Одна веха: порог, награда, состояние (взята / забрать / впереди). */
function drawMilestone(f: Frame, g: Game, i: number, r: Rect): void {
  const { ctx } = f;
  const ev = eventOf(g.save);
  const m = ev.milestones[i];
  const claimed = g.save.event.claimed;
  const done = i < claimed;
  const ready = eventReady(g.save) === i;
  const fill = done ? '#e1efcb' : ready ? '#ffe9b0' : i === claimed ? '#f6ecd2' : '#efe6d0';
  const line = done ? '#8fb872' : ready ? '#c9811c' : '#d9c9a0';
  const ink = done || i === claimed ? COLORS.outline : '#9a8a70';
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = ready ? 3 : 2;
  ctx.strokeStyle = line;
  ctx.stroke();
  text(ctx, `${fmt(m.pts)}`, r.x + 12, r.y + r.h / 2, 15, ink, { align: 'left', stroke: null, maxW: 52 });
  const bw = 84;
  const rewardCx = r.x + 62 + (r.w - 62 - bw - 12) / 2;
  rewardRow(ctx, m.reward, rewardCx, r.y + r.h / 2, 13, r.w - 62 - bw - 18, ink);
  const bx = r.x + r.w - bw - 8;
  if (done) {
    // галочка
    const cx = bx + bw / 2;
    const cy = r.y + r.h / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#58ad5a';
    ctx.fill();
    ctx.lineWidth = UI_LINE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy);
    ctx.lineTo(cx - 1.5, cy + 5);
    ctx.lineTo(cx + 6.5, cy - 5);
    ctx.stroke();
  } else if (ready) {
    uiBtn(f, 'event.claim', { x: bx, y: r.y + 5, w: bw, h: r.h - 12 }, 'Забрать', 'go', () => claim(g));
  } else {
    const left = Math.max(0, m.pts - Math.floor(g.save.event.pts));
    text(ctx, `ещё ${fmt(left)}`, bx + bw / 2, r.y + r.h / 2, 12.5, '#9a8a70', { stroke: null, maxW: bw });
  }
}

export function drawEvent(f: Frame, g: Game): void {
  const ev = eventOf(g.save);
  const trial = trialWeapon(g.save);
  const { ctx } = f;
  // высота окна по содержимому (ширина текста та же, что даст sheet)
  const tw = Math.min(384, f.W - 14) - 28 - 12;
  const lines = (s: string, max: number): number => Math.min(max, wrapLines(ctx, s, tw, 12.5).length) * 15.5;
  const need = 54 + 14 + 22 + lines(ev.desc, 3) + 2 + lines(ev.rule, 2) + 22 + (trial ? TRIAL_H + 8 : 0) + 40 + ev.milestones.length * (ROW_H + ROW_GAP) + 40;
  const s = sheet(f, 'Событие недели', need, closePanel);
  const cx = s.x + s.w / 2;

  // название, шутка, правило, таймер
  let y = s.top;
  text(ctx, ev.name, s.px + 6, y + 8, 19, COLORS.outline, { align: 'left', stroke: null, maxW: tw });
  y += 22;
  y += paragraph(ctx, ev.desc, s.px + 6, y, tw, 12.5, '#6b4a2b', 3);
  y += 2;
  y += paragraph(ctx, ev.rule, s.px + 6, y, tw, 12.5, '#a05a3a', 2);
  text(ctx, `Осталось ${fmtLeft(eventLeft(g.save))}`, s.px + 6, y + 9, 12.5, '#8a6a3b', { align: 'left', stroke: null, maxW: tw });
  y += 22;

  if (trial) {
    drawTrial(f, trial, s.px, y, s.inner, TRIAL_H);
    y += TRIAL_H + 8;
  }

  // очки и шкала до последней вехи
  const pts = Math.floor(g.save.event.pts);
  const last = ev.milestones[ev.milestones.length - 1].pts;
  text(ctx, 'Твои очки', s.px + 6, y + 8, 13, '#8a6a3b', { align: 'left', stroke: null, weight: 800, maxW: 100 });
  text(ctx, fmt(pts), s.px + s.inner - 6, y + 8, 18, COLORS.outline, { align: 'right', stroke: null, maxW: 100 });
  progressBar(ctx, s.px + 6, y + 21, tw, 10, pts / last, '#58ad5a');
  y += 40;

  // вехи столбиком
  const all = g.save.event.claimed >= ev.milestones.length;
  ev.milestones.forEach((_, i) => drawMilestone(f, g, i, { x: s.px, y: y + i * (ROW_H + ROW_GAP), w: s.inner, h: ROW_H }));
  y += ev.milestones.length * (ROW_H + ROW_GAP);

  if (all) {
    plate(ctx, s.px, y + 2, s.inner, 34, 12, '#e1efcb');
    paragraph(ctx, `Неделя закрыта, лес выдохнул. Новая начнётся через ${fmtLeft(eventLeft(g.save))}.`, cx, y + 6, s.inner - 20, 12.5, '#3f7a32', 2, 800, 'center');
  }
}
