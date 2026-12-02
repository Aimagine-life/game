// Реестр панелей интерфейса и окна поверх них (реклама, покупка, «получено»).
// Панель — запись: id, функция отрисовки и, если нужно, условие значка «есть что забрать».
// Открыта одна панель за раз; служебные окна рисуются поверх и перекрывают нажатия под собой.
import { sfx } from '../audio';
import type { Reward } from '../economy/wallet';
import { rewardText } from '../economy/wallet';
import { adState } from '../economy/ads';
import { storeOpen, storeState } from '../economy/store';
import { achievementsBadge } from '../economy/achievements';
import { dailyState } from '../economy/daily';
import { eventReady } from '../economy/events';
import { questsBadge } from '../economy/quests';
import { logEvent } from '../log';
import type { Game } from '../state';
import { hold } from './fx';
import { blockZones, type Frame } from './kit';
import { DIM, win } from './window';
import { splashBusy } from '../render/splash';
import { cloudBusy } from '../render/clouds';
import { drawDaily } from './panels/daily';
import { drawEvent } from './panels/event';
import { drawOverlays } from './panels/overlays';
import { drawQuests } from './panels/quests';
import { drawStore } from './panels/store';
import { drawSawmill } from './panels/sawmill';
import { millReady } from '../economy/sawmill';

export type PanelId = 'store' | 'daily' | 'quests' | 'event' | 'mill';

export interface PanelDef {
  id: PanelId;
  draw(f: Frame, g: Game): void;
  /** показать красный значок на кнопке панели */
  badge(g: Game): boolean;
  /** панель сейчас закрыта: её кнопки нет на карте, а другие пути к ней показывают это сообщение */
  closed?(): { title: string; text: string } | null;
}

export const PANELS: Record<PanelId, PanelDef> = {
  store: {
    id: 'store',
    draw: drawStore,
    badge: () => false,
    closed: () =>
      storeOpen() ? null : { title: 'Лавка закрыта', text: 'Продавец ушёл пересчитывать шишки. Янтарь пока добывается в бою, за задания, сундуки и ролики.' },
  },
  daily: { id: 'daily', draw: drawDaily, badge: (g) => dailyState(g.save).ready },
  quests: { id: 'quests', draw: drawQuests, badge: (g) => questsBadge(g.save) || achievementsBadge(g.save) },
  event: { id: 'event', draw: drawEvent, badge: (g) => eventReady(g.save) >= 0 },
  mill: { id: 'mill', draw: drawSawmill, badge: (g) => millReady(g.save) },
};

let open: PanelId | null = null;

export function openPanel(id: PanelId): void {
  const closed = PANELS[id].closed?.();
  if (closed) {
    showNotice(closed.title, closed.text);
    return;
  }
  open = id;
  logEvent('panel', { id });
  sfx.card();
}

export function closePanel(): void {
  open = null;
}

export function currentPanel(): PanelId | null {
  return open;
}

// ---------- окно «Получено» ----------
/** Очередь наград к показу: игрок видит, что именно получил, и забирает кнопкой. */
export interface RewardItem {
  /** номер окна: у каждой награды своё появление и свой уход */
  id: number;
  title: string;
  reward: Reward;
}
export const rewardQueue: RewardItem[] = [];
let seq = 0;

/** Показать окно «Получено». Пустая награда не показывается. */
export function showReward(title: string, reward: Reward | null): void {
  if (!reward || !rewardText(reward)) return;
  rewardQueue.push({ id: ++seq, title, reward });
  // награда уже в кошельке, но плашки покажут её, когда монеты и янтарь долетят из окна (src/ui/fx.ts)
  hold('coins', reward.coins ?? 0);
  hold('amber', reward.amber ?? 0);
  sfx.purchase();
}

/** Очередь коротких сообщений игроку (заголовок, текст, кнопка «Понятно»). */
export interface NoticeItem {
  id: number;
  title: string;
  text: string;
}
export const noticeQueue: NoticeItem[] = [];

export function showNotice(title: string, text: string): void {
  noticeQueue.push({ id: ++seq, title, text });
  sfx.card();
}

/** Открыта панель или служебное окно: карта и бой под ними нажатий не получают. */
export function uiBusy(): boolean {
  return splashBusy() || cloudBusy() || open !== null || rewardQueue.length > 0 || noticeQueue.length > 0 || adState.phase !== 'idle' || adState.onAir || storeState.pending !== null;
}

/** Нарисовать открытую панель и служебные окна поверх. Вызывается после остального интерфейса. */
export function drawPanels(f: Frame, g: Game): void {
  if (open) {
    const id = open;
    blockZones();
    win(f, `panel:${id}`, DIM, (ctx) => PANELS[id].draw({ ...f, ctx }, g));
  }
  drawOverlays(f, g);
}
