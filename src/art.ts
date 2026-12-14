// Placeholder cartoon art drawn with vector graphics (no image files yet).

import { Container, Graphics, Texture } from "pixi.js";

const OUTLINE = 0x3a2a24;

/** Cute bunny with a Rambo headband in the team colour. Faces right; flip with scale.x = -1. */
export function drawBunny(color: number): Container {
  const c = new Container();
  const g = new Graphics();
  const stroke = { width: 1.6, color: OUTLINE };

  // headband tails (behind the head)
  g.moveTo(-1, -12).bezierCurveTo(-8, -14, -12, -8, -17, -11).stroke({ width: 3, color, cap: "round" });
  g.moveTo(-1, -11).bezierCurveTo(-7, -9, -10, -4, -15, -4).stroke({ width: 3, color, cap: "round" });

  // ears
  g.ellipse(-1, -24, 3.4, 9).fill(0xf7f3ee).stroke(stroke);
  g.ellipse(-1, -24, 1.6, 6).fill(0xf6b6c4);
  g.ellipse(5, -25, 3.4, 9.5).fill(0xf7f3ee).stroke(stroke);
  g.ellipse(5, -25, 1.6, 6.5).fill(0xf6b6c4);

  // cotton tail
  g.circle(-11, 5, 4.2).fill(0xffffff).stroke(stroke);
  // body
  g.ellipse(-1, 4, 11, 9.5).fill(0xf7f3ee).stroke(stroke);
  g.ellipse(2, 6, 6, 5.5).fill(0xffffff);
  // feet
  g.ellipse(-4, 12.5, 5, 2.6).fill(0xf7f3ee).stroke(stroke);
  g.ellipse(6, 12.5, 5, 2.6).fill(0xf7f3ee).stroke(stroke);
  // head
  g.circle(3, -8, 8.5).fill(0xf7f3ee).stroke(stroke);
  // headband
  g.roundRect(-5.5, -14, 17, 4.2, 1.5).fill(color).stroke({ width: 1.2, color: OUTLINE });
  // cheek
  g.ellipse(6, -4.5, 2.4, 1.6).fill({ color: 0xf6a3b5, alpha: 0.8 });
  // eye
  g.ellipse(7.2, -8, 1.9, 2.4).fill(OUTLINE);
  g.circle(7.8, -8.9, 0.7).fill(0xffffff);
  // nose + mouth
  g.circle(11.3, -6, 1.3).fill(0xf27c98);
  g.moveTo(10.8, -4.5).quadraticCurveTo(10, -3, 8.8, -3.6).stroke({ width: 0.9, color: OUTLINE });

  c.addChild(g);
  return c;
}

export function drawGravestone(): Graphics {
  const g = new Graphics();
  g.roundRect(-7, -16, 14, 18, 6).fill(0xb9b6b0).stroke({ width: 1.5, color: 0x55524d });
  g.rect(-1, -12, 2, 9).fill(0x6f6b65);
  g.rect(-4, -9.5, 8, 2).fill(0x6f6b65);
  return g;
}

export function drawRocket(): Graphics {
  const g = new Graphics();
  g.roundRect(-8, -3, 14, 6, 3).fill(0x6b7a8f).stroke({ width: 1.2, color: OUTLINE });
  g.poly([6, -3, 11, 0, 6, 3]).fill(0xe63946).stroke({ width: 1.2, color: OUTLINE });
  g.poly([-8, -3, -12, -6, -11, 0, -12, 6, -8, 3]).fill(0xf2a81d);
  return g;
}

export function drawGrenade(r: number): Graphics {
  const g = new Graphics();
  g.circle(0, 0, r).fill(0x4f7a3a).stroke({ width: 1.2, color: OUTLINE });
  g.rect(-2, -r - 3, 4, 3).fill(0x777777);
  g.circle(-r * 0.35, -r * 0.35, r * 0.3).fill({ color: 0xffffff, alpha: 0.35 });
  return g;
}

export function drawBazookaHeld(): Graphics {
  const g = new Graphics();
  g.roundRect(-4, -3, 22, 6, 2).fill(0x5d6b5a).stroke({ width: 1.2, color: OUTLINE });
  g.rect(16, -4, 4, 8).fill(0x3d473b);
  return g;
}

export function drawShotgunHeld(): Graphics {
  const g = new Graphics();
  g.roundRect(-4, -2, 8, 5, 1).fill(0x8a5a33).stroke({ width: 1, color: OUTLINE });
  g.rect(3, -2, 17, 3).fill(0x444a50).stroke({ width: 1, color: OUTLINE });
  return g;
}

export function drawGrenadeHeld(): Graphics {
  const g = drawGrenade(4.5);
  g.position.set(12, 0);
  return g;
}

/** Repeating dirt texture generated on a canvas. */
export function makeDirtTexture(): Texture {
  const size = 128;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#b57a45";
  ctx.fillRect(0, 0, size, size);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const dot = (x: number, y: number, rad: number, col: string) => {
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      }
  };
  for (let i = 0; i < 40; i++) dot(r() * size, r() * size, 3 + r() * 9, "rgba(150,95,52,0.55)");
  for (let i = 0; i < 25; i++) dot(r() * size, r() * size, 1.5 + r() * 3, "rgba(120,78,46,0.8)");
  for (let i = 0; i < 18; i++) dot(r() * size, r() * size, 1 + r() * 2.2, "rgba(214,170,120,0.8)");
  const tex = Texture.from(cv);
  tex.source.addressMode = "repeat";
  return tex;
}

export function drawCloud(scale: number): Graphics {
  const g = new Graphics();
  g.circle(0, 0, 30 * scale)
    .circle(32 * scale, -12 * scale, 36 * scale)
    .circle(68 * scale, 0, 28 * scale)
    .ellipse(34 * scale, 12 * scale, 60 * scale, 18 * scale)
    .fill({ color: 0xffffff, alpha: 0.9 });
  return g;
}

export function drawDynamite(): Graphics {
  const g = new Graphics();
  g.roundRect(-4, -9, 8, 18, 2).fill(0xd62828).stroke({ width: 1.2, color: OUTLINE });
  g.rect(-4, -4, 8, 2).fill(0xf7e08a);
  g.moveTo(0, -9).quadraticCurveTo(3, -13, 1, -16).stroke({ width: 1.4, color: 0x3a2a24 });
  g.circle(1, -16, 1.8).fill(0xffb703);
  return g;
}

export function drawMine(armed: boolean): Graphics {
  const g = new Graphics();
  g.ellipse(0, 1, 8, 5).fill(0x4a4f57).stroke({ width: 1.2, color: OUTLINE });
  g.circle(0, -3, 2.2).fill(armed ? 0xff3b3b : 0x7cf29a);
  return g;
}

export function drawCarrot(len = 16): Graphics {
  const g = new Graphics();
  g.poly([len * 0.55, 0, -len * 0.45, -4, -len * 0.45, 4]).fill(0xf28c28).stroke({ width: 1.2, color: OUTLINE });
  g.moveTo(-len * 0.45, 0).lineTo(-len * 0.45 - 6, -4).moveTo(-len * 0.45, 0).lineTo(-len * 0.45 - 6, 4);
  g.stroke({ width: 2, color: 0x3fa34d });
  g.moveTo(0, -2).lineTo(3, -1).moveTo(-3, 2).lineTo(0, 2.5).stroke({ width: 0.8, color: 0xb35c12 });
  return g;
}

export function drawHornet(): Graphics {
  const g = new Graphics();
  g.ellipse(-3, -6, 5, 3).fill({ color: 0xdff4ff, alpha: 0.9 }).stroke({ width: 0.8, color: OUTLINE });
  g.ellipse(0, 0, 9, 5).fill(0xffc300).stroke({ width: 1.2, color: OUTLINE });
  g.rect(-4, -4.5, 2.5, 9).fill(0x3a2a24);
  g.rect(1, -4.8, 2.5, 9.6).fill(0x3a2a24);
  g.poly([-9, 0, -13, -1.5, -13, 1.5]).fill(0x3a2a24);
  g.circle(6, -1.5, 1.2).fill(0x000000);
  return g;
}

export function drawStickyBomb(r: number): Graphics {
  const g = new Graphics();
  g.circle(0, 0, r).fill(0xf06bb3).stroke({ width: 1.2, color: OUTLINE });
  g.circle(r * 0.7, r * 0.5, r * 0.35).fill(0xf06bb3);
  g.circle(-r * 0.3, -r * 0.35, r * 0.28).fill({ color: 0xffffff, alpha: 0.5 });
  return g;
}

export function drawBatHeld(): Graphics {
  const g = new Graphics();
  g.poly([-2, -1.5, 22, -3.5, 22, 3.5, -2, 1.5]).fill(0xc68b59).stroke({ width: 1, color: OUTLINE });
  return g;
}

export function drawFlame(): Graphics {
  const g = new Graphics();
  g.ellipse(0, 0, 5, 9).fill({ color: 0xffb703, alpha: 0.9 });
  g.ellipse(0, -2, 2.5, 5).fill({ color: 0xffffff, alpha: 0.9 });
  return g;
}

export function drawParachute(): Graphics {
  const g = new Graphics();
  g.moveTo(-26, -40).quadraticCurveTo(0, -78, 26, -40).closePath().fill(0xf06bb3).stroke({ width: 1.5, color: OUTLINE });
  g.moveTo(-9, -48).lineTo(-9, -60).moveTo(9, -48).lineTo(9, -60).stroke({ width: 1, color: 0xffffff });
  g.moveTo(-26, -40).lineTo(-4, -10).moveTo(26, -40).lineTo(4, -10).moveTo(0, -42).lineTo(0, -12);
  g.stroke({ width: 1, color: OUTLINE });
  return g;
}

export function drawJetpack(): Graphics {
  const g = new Graphics();
  g.roundRect(-16, -6, 7, 14, 3).fill(0x8d99ae).stroke({ width: 1.2, color: OUTLINE });
  return g;
}
