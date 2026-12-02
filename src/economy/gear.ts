// Примочки бобра: купить, надеть, снять. Траты — только через pay() (src/economy/wallet.ts), всё сохраняется.
// Что надето, лежит в Save.gear по слотам; эффекты считает metaBonus() (src/meta.ts), рисунки — src/render/gadgets.ts.
import { GADGET_BY_ID } from '../content/gadgets';
import { emit } from '../bus';
import { writeSave, type Save } from '../meta';
import { canPay, pay } from './wallet';

export function ownsGadget(s: Save, id: string): boolean {
  return (s.gadgets[id] ?? 0) > 0;
}

export function wearsGadget(s: Save, id: string): boolean {
  const def = GADGET_BY_ID[id];
  return !!def && s.gear[def.slot] === id;
}

/** Продаётся ли примочка (у вещей «только из набора» цены нет), ещё не куплена и хватает ли на неё. */
export function canBuyGadget(s: Save, id: string): boolean {
  const cost = GADGET_BY_ID[id]?.cost;
  return !!cost && !ownsGadget(s, id) && canPay(s, cost);
}

/** Купить примочку за её цену и сразу надеть; true — куплено. */
export function buyGadget(s: Save, id: string): boolean {
  const def = GADGET_BY_ID[id];
  if (!def?.cost || ownsGadget(s, id)) return false;
  if (!pay(s, def.cost, `gadget:${id}`)) return false;
  s.gadgets[id] = 1;
  s.gear[def.slot] = id;
  emit(s, 'gadget', 1, id);
  writeSave(s);
  return true;
}

/** Надеть купленную примочку в её слот (что там было — снимается); true — надето. */
export function equipGadget(s: Save, id: string): boolean {
  const def = GADGET_BY_ID[id];
  if (!def || !ownsGadget(s, id) || s.gear[def.slot] === id) return false;
  s.gear[def.slot] = id;
  writeSave(s);
  return true;
}

/** Снять примочку; true — снята. */
export function unequipGadget(s: Save, id: string): boolean {
  const def = GADGET_BY_ID[id];
  if (!def || s.gear[def.slot] !== id) return false;
  s.gear[def.slot] = null;
  writeSave(s);
  return true;
}
