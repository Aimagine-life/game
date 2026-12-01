// Настройки устройства: громкость звуков и музыки. Хранятся отдельно от прогресса игры.
import { sfx } from './audio';

export type VolumeKind = 'sfx' | 'music';

const KEY = 'lesoproryv.settings.v1';

export const settings: {
  /** положение бегунков, 0–1 */
  sfx: number;
  music: number;
  /** панель настроек открыта (игра на паузе) */
  open: boolean;
  /** какой бегунок сейчас тянут */
  drag: VolumeKind | null;
} = { sfx: 0.8, music: 0.7, open: false, drag: null };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export function loadSettings(): void {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as { sfx?: unknown; music?: unknown };
      if (typeof d.sfx === 'number') settings.sfx = clamp01(d.sfx);
      if (typeof d.music === 'number') settings.music = clamp01(d.music);
    }
  } catch {
    /* хранилище недоступно — остаются значения по умолчанию */
  }
  sfx.setVolumes(settings.sfx, settings.music);
}

export function saveSettings(): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ sfx: settings.sfx, music: settings.music }));
  } catch {
    /* хранилище недоступно — не страшно */
  }
}

/** Поставить громкость (0–1) и сразу применить. */
export function setVolume(kind: VolumeKind, v: number): void {
  settings[kind] = clamp01(v);
  sfx.setVolumes(settings.sfx, settings.music);
}
