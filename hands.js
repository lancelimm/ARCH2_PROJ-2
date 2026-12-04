    (() => {
    const canvas = document.getElementById("hands-bg");
    const D = window.HANDS_DATA;
    if (!canvas || !D) return;
    const ctx = canvas.getContext("2d");

    const OPACITY = 0.6;
    const GLOW = 0.12;
    const GLOW_RADIUS = 170;
    const SPEED = 1;
    const REACH = 1.2;
    const TITLE_MARGIN = 26;
    const CELL_MIN = 7;
    const CELL_MAX = 13;
    const LINE_SPACING = 1.5;

    const COLS = D.cols, ROWS = D.rows;
    const GAP_ROW = ROWS * 0.36;
    const GRID = D.data.map((r) => Array.from(r, Number));

    const SILVER = [228, 231, 246];
    const MINT = [150, 200, 172];
    const ORANGE = [236, 128, 70];
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const hash = (a, b, c) =>
        (((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) >>> 0);

    let W = 0, H = 0, cx = 8, cy = 12, offXL = 0, offXR = 0, offY = 0;
    let titleCY = 0, dotMode = false, dim = 1;

    function resize() {
        const r = canvas.getBoundingClientRect();
        W = r.width;
        H = r.height;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(W * dpr));
        canvas.height = Math.max(1, Math.floor(H * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const lines = document.querySelectorAll(".title-line");
        let half = 0;
        if (lines.length) {
        const a = lines[0].getBoundingClientRect();
        const b = lines[lines.length - 1].getBoundingClientRect();
        titleCY = (a.top + b.bottom) / 2 - r.top;
        lines.forEach((l) => {
            const rg = document.createRange();
            rg.selectNodeContents(l);
            half = Math.max(half, rg.getBoundingClientRect().width / 2);
        });
        } else {
        titleCY = H / 2;
        half = 250;
        }

        let G = half + TITLE_MARGIN;
        const avail = W / 2 - G;
        const wide = avail > 150;

        if (wide) {

        cx = Math.max(CELL_MIN, Math.min(CELL_MAX, avail / (D.gapStart * 0.72)));
        dim = 1;
        } else {

        cx = Math.max(5, W / 60);
        G = W * 0.3;
        dim = 0.3;
        }
        cy = cx * LINE_SPACING;
        dotMode = cx < 5.2;

        offXL = W / 2 - G - D.gapStart * cx;
        offXR = W / 2 + G - D.gapEnd * cx;
        offY = titleCY - (GAP_ROW + 0.5) * cy;

        if (reduceMotion) draw(2600);
    }

    function drawGlow(approach) {
        if (!GLOW || dim < 1) return;
        const x = W / 2, y = titleCY;
        const g = ctx.createRadialGradient(x, y, 0, x, y, GLOW_RADIUS);
        const k = GLOW * (0.7 + 0.3 * approach);
        g.addColorStop(0, rgba(ORANGE, k));
        g.addColorStop(1, rgba(ORANGE, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - GLOW_RADIUS, y - GLOW_RADIUS, GLOW_RADIUS * 2, GLOW_RADIUS * 2);
    }

    function drawHands(s, st) {
        const pulse = (((s * 0.28) % 1.5) / 1.5) * (COLS + 30) - 15;

        ctx.font = `${Math.max(7, cx * 1.25)}px 'JetBrains Mono', monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const SPLIT = (D.gapStart + D.gapEnd) / 2;
        for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const b = GRID[r][c];
            if (b < 2) continue;
            const left = c < SPLIT;
            const x = (left ? offXL : offXR) + (c + 0.5) * cx + (left ? st.move : -st.move);
            if (x < -cx || x > W + cx) continue;
            const y = offY + (r + 0.5) * cy + (left ? st.bob : -st.bob);

            const d = Math.abs(c - pulse);
            const boost = d < 7 ? 1 - d / 7 : 0;
            const alpha = Math.min(1, (Math.pow(b / 9, 1.5) * 0.95 + boost * 0.4) * OPACITY * dim);
            const color = boost > 0.65 ? SILVER : left ? SILVER : MINT;

            if (dotMode) {
            ctx.fillStyle = rgba(color, alpha);
            const sz = cx * 0.5;
            ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
            continue;
            }

            const phase = (hash(c, r, 1) % 100) / 100;
            const tick = boost > 0.05 ? Math.floor(s * 14 + phase * 5) : Math.floor(s * 0.8 + phase);
            const v = hash(c, r, tick);
            const ch = left ? String(v % 10) : v % 2 ? "1" : "0";
            ctx.fillStyle = rgba(color, alpha);
            ctx.fillText(ch, x, y);
        }
        }
    }

    function draw(t) {
        const s = (t / 1000) * SPEED;
        ctx.clearRect(0, 0, W, H);
        const approach = (Math.sin(s * 0.7) + 1) / 2;
        const st = {
        approach,
        move: approach * REACH * cx,
        bob: Math.sin(s * 0.5) * cy * 0.3,
        };
        drawGlow(approach);
        drawHands(s, st);
    }

    let last = 0;
    function frame(now) {
        if (now - last >= 33) {
        last = now;
        draw(now);
        }
        requestAnimationFrame(frame);
    }

    window.addEventListener("resize", resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
    resize();
    if (!reduceMotion) requestAnimationFrame(frame);
    })();