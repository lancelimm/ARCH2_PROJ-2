/**
 *petals bg
 */
(() => {
    const canvas = document.getElementById("petals-bg");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const PETALS = 12;          // falling petals on desktop (phones get half)
  const PETAL_ALPHA = 0.8;    // 0.4 = softer
  const GLOWS = true;         // soft drifting color clouds
  const SPEED = 1;            // 0.5 slower, 2 faster
  const CENTER_CLEAR = 430;   // px from center that petals stay out of (the content column)

function petal(c1, c2, pointy) {
    const w = 80, h = 120;
    const s = document.createElement("canvas");
    s.width = w; s.height = h;
    const g = s.getContext("2d");
    const a = pointy ? 0.9 : 1.08, b = pointy ? 0.8 : 0.98;
    g.beginPath();
    g.moveTo(w / 2, 4);
    g.bezierCurveTo(w * a, h * 0.25, w * b, h * 0.9, w / 2, h - 4);
    g.bezierCurveTo(w * (1 - b), h * 0.9, w * (1 - a), h * 0.25, w / 2, 4);
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.fill();
    g.save();
    g.clip();
    const hl = g.createRadialGradient(w * 0.38, h * 0.3, 0, w * 0.38, h * 0.3, w * 0.55);
    hl.addColorStop(0, "rgba(255,255,255,0.35)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = hl;
    g.fillRect(0, 0, w, h);
    g.restore();
    return s;
}

const TYPES = [
    petal("#ffbd85", "#d4642c", false),   // orange
    petal("#f4a089", "#a8452e", false),   // terracotta
    petal("#ffbd85", "#d4642c", false),   // more orange
    petal("#8fd0a8", "#2d6b4a", true),    // green leaf
];

const GLOW_DEFS = [
    { x: 0.08, y: 0.18, r: 0.45, c: [45, 90, 67],   a: 0.22, sp: 0.07, ph: 0 },
    { x: 0.95, y: 0.12, r: 0.38, c: [201, 106, 75], a: 0.16, sp: 0.06, ph: 2 },
    { x: 0.88, y: 0.85, r: 0.5,  c: [45, 90, 67],   a: 0.2,  sp: 0.05, ph: 4 },
];

let W = 0, H = 0, mobile = false, petals = [];
  const rnd = (a, b) => a + Math.random() * (b - a);

function init() {
    mobile = W < 700;
    const lane = W / 2 - CENTER_CLEAR;              // width of each side lane
    const sideLanes = lane > 70;
    const n = mobile ? Math.round(PETALS / 2) : PETALS;
    petals = [];
    for (let i = 0; i < n; i++) {
        const size = rnd(26, 52);
        let x0;
        if (sideLanes) {
            const left = i % 2 === 0;
            x0 = left ? rnd(20, lane - 20) : rnd(W - lane + 20, W - 20);
        } else {
            x0 = rnd(0, W);
        }
    petals.push({
        sprite: TYPES[i % TYPES.length],
        w: size * 0.66, h: size,
        x0, y0: rnd(0, H + 160),
        vy: rnd(14, 32),
        amp: rnd(12, 38), sr: rnd(0.3, 0.7), ph: rnd(0, 6.28),
        fr: rnd(0.6, 1.3), spin: rnd(-0.18, 0.18), rot0: rnd(0, 6.28),
        a: rnd(0.45, 0.9) * PETAL_ALPHA * (sideLanes ? 1 : 0.45),
        });
    }
}

function resize() {
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(W * dpr));
    canvas.height = Math.max(1, Math.floor(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    init();
    if (reduceMotion) draw(6);
}

function draw(tt) {
    const t = tt * SPEED;
    ctx.clearRect(0, 0, W, H);

    if (GLOWS) {
        for (const g of GLOW_DEFS) {
            const x = (g.x + Math.sin(t * g.sp + g.ph) * 0.04) * W;
            const y = (g.y + Math.cos(t * g.sp * 0.8 + g.ph) * 0.04) * H;
            const r = g.r * Math.max(W, H) * 0.6;
            const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, `rgba(${g.c[0]},${g.c[1]},${g.c[2]},${g.a})`);
            gr.addColorStop(1, `rgba(${g.c[0]},${g.c[1]},${g.c[2]},0)`);
            ctx.fillStyle = gr;
            ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
    }

    for (const p of petals) {
      const y = ((p.y0 + t * p.vy) % (H + 160)) - 80;
      const x = p.x0 + Math.sin(t * p.sr + p.ph) * p.amp;
      const rot = p.rot0 + Math.sin(t * p.sr * 0.8 + p.ph) * 0.6 + t * p.spin;
      const flip = 0.35 + 0.65 * Math.abs(Math.cos(t * p.fr + p.ph));
        ctx.save();
        ctx.globalAlpha = p.a;
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.scale(flip, 1);
        ctx.drawImage(p.sprite, -p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
    }
    ctx.globalAlpha = 1;
}

function frame(now) {
    draw(now / 1000);
    requestAnimationFrame(frame);
}

window.addEventListener("resize", resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
resize();
    if (!reduceMotion) requestAnimationFrame(frame);
})();