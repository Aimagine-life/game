// Где сейчас палец — чтобы любая кнопка под ним выглядела нажатой (правило оформления в CLAUDE.md).
// Координаты — CSS-пиксели экрана. После отпускания нажатие «держится» ещё HOLD мс, чтобы быстрый тап был виден.
const HOLD = 130;

export const press = { x: 0, y: 0, down: false, upAt: -1e9 };

export function pressAt(x: number, y: number): void {
  press.x = x;
  press.y = y;
  press.down = true;
}

export function pressMove(x: number, y: number): void {
  if (!press.down) return;
  press.x = x;
  press.y = y;
}

export function pressUp(): void {
  if (!press.down) return;
  press.down = false;
  press.upAt = performance.now();
}

/** Палец сейчас на этом прямоугольнике экрана (или только что был). */
export function pressedIn(x: number, y: number, w: number, h: number): boolean {
  if (!press.down && performance.now() - press.upAt > HOLD) return false;
  return press.x >= x && press.x <= x + w && press.y >= y && press.y <= y + h;
}
