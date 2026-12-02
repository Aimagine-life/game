// Шишкострел: четыре исторических ступени (Пистолет → Спарка → Бластер → Миниган).
import { OUT, ell, fs, rrect, type ArtArgs, type WeaponArtDef } from './kit';

function draw(ctx: CanvasRenderingContext2D, a: ArtArgs): void {
  const level = a.tier;
  const spin = a.spin;
  const time = a.time;
  const glow = 0.6 + 0.4 * Math.sin(time * 6);
  switch (level) {
    case 0: {
      // Пистолет
      rrect(ctx, -2, 1, 4.5, 7.5, 1.5);
      fs(ctx, '#6b4426');
      rrect(ctx, -3, -4.2, 15, 6.6, 2);
      fs(ctx, '#8a93a6');
      rrect(ctx, 11, -3.4, 6, 4.4, 1);
      fs(ctx, '#5b6273');
      return;
    }
    case 1: {
      // Спарка: два ствола, прицел, голубая подсветка
      rrect(ctx, 3, 3, 4.5, 8, 1);
      fs(ctx, '#2f3f5c');
      rrect(ctx, 15, -4.6, 9, 3, 1);
      fs(ctx, '#9aa3b5');
      rrect(ctx, 15, 0.8, 9, 3, 1);
      fs(ctx, '#9aa3b5');
      rrect(ctx, -6, -5.5, 22, 10, 3);
      fs(ctx, '#2f3f5c');
      rrect(ctx, 2, -9, 7, 3.6, 1.2);
      fs(ctx, '#5b6273');
      ctx.fillStyle = '#5fd0ff';
      ctx.fillRect(-3, -3.6, 16, 2.6);
      ctx.globalAlpha *= glow;
      ctx.fillStyle = '#bff0ff';
      ctx.fillRect(-1, -3.1, 6, 1.6);
      ctx.globalAlpha /= glow;
      return;
    }
    case 2: {
      // Бластер: энергоячейка, рёбра охлаждения, светящееся сопло
      ctx.beginPath();
      ctx.moveTo(-6, -5);
      ctx.lineTo(-12, -9);
      ctx.lineTo(-9, -1);
      ctx.closePath();
      fs(ctx, '#d96f12');
      rrect(ctx, 4, 3.5, 7, 7, 1.5);
      fs(ctx, '#ffd23f');
      rrect(ctx, 19, -4.5, 11, 9, 2.5);
      fs(ctx, '#5a3a20');
      rrect(ctx, -7, -6.5, 28, 12, 5);
      fs(ctx, '#ff9a2e');
      ctx.fillStyle = '#d96f12';
      for (const x of [8, 11, 14]) ctx.fillRect(x, -5.5, 1.6, 10);
      rrect(ctx, 1, -11.5, 12, 5, 2);
      fs(ctx, '#3b2a1a');
      ell(ctx, -1, 0, 3.4, 3.4);
      ctx.fillStyle = `rgba(255,236,120,${0.6 + 0.4 * glow})`;
      ctx.fill();
      ell(ctx, 30, 0, 2.6, 3.8);
      ctx.fillStyle = '#fff3a0';
      ctx.fill();
      return;
    }
    default: {
      // Миниган: три вращающихся ствола, лента патронов, золотые кольца
      const ys = [0, 1, 2].map((k) => ({ y: Math.sin(spin + k * 2.094) * 3.4 - 1.3, z: Math.cos(spin + k * 2.094) }));
      ys.sort((a, b) => a.z - b.z);
      for (const b of ys) {
        rrect(ctx, 16, b.y, 17, 2.6, 1);
        fs(ctx, b.z > 0 ? '#c4cad6' : '#8a93a6');
      }
      rrect(ctx, 22, -6.2, 3, 12.4, 1);
      fs(ctx, '#f2b632');
      rrect(ctx, 29, -6, 3.4, 12, 1);
      fs(ctx, '#5b6273');
      // лента патронов
      const lw0 = ctx.lineWidth;
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.quadraticCurveTo(-2, 16, 8, 9);
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = '#8a6a2a';
      ctx.stroke();
      ctx.fillStyle = '#f2b632';
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        const x = -6 + (8 + 6) * t;
        const y = 6 + Math.sin(t * Math.PI) * 6.5;
        ctx.fillRect(x - 1, y - 2, 2, 4);
      }
      ctx.strokeStyle = OUT;
      ctx.lineWidth = lw0;
      ell(ctx, -3, 3, 7.5, 7.5);
      fs(ctx, '#8b1d3a');
      rrect(ctx, -1, -6.5, 19, 13, 4);
      fs(ctx, '#ff2f6d');
      ctx.fillStyle = '#c21d4f';
      ctx.fillRect(1, 2, 15, 2.6);
      ell(ctx, 8, -1, 2.6, 2.6);
      ctx.fillStyle = `rgba(255,220,230,${0.5 + 0.5 * glow})`;
      ctx.fill();
      rrect(ctx, 4, -11, 9, 4.5, 2);
      fs(ctx, '#3b2a1a');
      return;
    }
  }
}


export const CONE: WeaponArtDef = { len: [17, 24, 30, 34], draw };
