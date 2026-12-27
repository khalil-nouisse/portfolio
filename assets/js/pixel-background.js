(() => {
    const canvas = document.querySelector('.pixel-background');
    const context = canvas?.getContext('2d');
    if (!context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(any-pointer: fine)');
    const cell = 12;
    const trailDuration = 720;
    const rippleDuration = 4600;
    const shape = canvas.dataset.shape;
    const trail = new Map();
    let ripple;
    let nextRipple = 0;
    let rippleSide = Math.random() < 0.5 ? -1 : 1;
    let pointerCell = '';
    let width = 0;
    let height = 0;
    let ink;
    let frame = null;
    let lastPaint = -Infinity;

    function updateColor() {
        ink = `rgb(${getComputedStyle(canvas).getPropertyValue('--pixel-color').trim()})`;
    }

    function startRipple(now) {
        const columns = Math.ceil(width / cell);
        const rows = Math.ceil(height / cell);
        const margin = Math.min(20, Math.floor(columns * 0.17));
        if (margin < 2) return;

        const sourceY = Math.floor(rows * (0.25 + Math.random() * 0.5));
        const maxRadius = margin + 1;
        const pixels = [];
        for (let offset = 0; offset < margin; offset++) {
            const x = rippleSide < 0 ? offset : columns - 1 - offset;
            const minY = Math.max(0, sourceY - maxRadius);
            const maxY = Math.min(rows - 1, sourceY + maxRadius);
            for (let y = minY; y <= maxY; y++) {
                const distance = Math.hypot(offset + 2, y - sourceY);
                if (distance > maxRadius || Math.random() < 0.25) continue;
                pixels.push({ x, y, distance, opacity: 0.055 + Math.random() * 0.06 });
            }
        }
        ripple = { start: now, maxRadius, pixels };
        rippleSide *= -1;
    }

    function paintRipple(now) {
        if (!ripple && now >= nextRipple) startRipple(now);
        if (!ripple) return;

        const progress = (now - ripple.start) / rippleDuration;
        if (progress >= 1) {
            ripple = undefined;
            nextRipple = now + 3200 + Math.random() * 1700;
            return;
        }

        const radius = 2 + progress * (ripple.maxRadius - 1);
        const fade = Math.sin(Math.PI * progress);
        for (const pixel of ripple.pixels) {
            const band = 1 - Math.abs(pixel.distance - radius) / 2.2;
            if (band > 0) drawPixel(pixel.x, pixel.y, pixel.opacity * fade * band ** 2);
        }
    }

    function resize() {
        if (reducedMotion.matches) return;
        const bounds = canvas.getBoundingClientRect();
        width = bounds.width;
        height = bounds.height;
        const scale = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        context.setTransform(scale, 0, 0, scale, 0, 0);
        trail.clear();
        pointerCell = '';
        ripple = undefined;
        nextRipple = performance.now() + 650;
    }

    function drawPixel(column, row, opacity) {
        context.globalAlpha = opacity;
        const x = (column + 0.5) * cell;
        const y = (row + 0.5) * cell;
        const radius = cell / 2 - 1;

        switch (shape) {
            case 'circle':
            case 'ring':
                context.beginPath();
                context.arc(x, y, radius - 0.5, 0, 2 * Math.PI);
                if (shape === 'ring') {
                    context.stroke();
                } else {
                    context.fill();
                }
                break;
            case 'diamond':
            case 'triangle':
                context.beginPath();
                context.moveTo(x, y - radius);
                if (shape === 'diamond') {
                    context.lineTo(x + radius, y);
                    context.lineTo(x, y + radius);
                    context.lineTo(x - radius, y);
                } else {
                    context.lineTo(x + radius, y + radius);
                    context.lineTo(x - radius, y + radius);
                }
                context.closePath();
                context.fill();
                break;
            case 'cross':
                context.fillRect(x - radius, y - 1.5, radius * 2, 3);
                context.fillRect(x - 1.5, y - radius, 3, radius - 1.5);
                context.fillRect(x - 1.5, y + 1.5, 3, radius - 1.5);
                break;
            default:
                context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }
    }

    function paint(now) {
        frame = requestAnimationFrame(paint);
        if (now - lastPaint < 1000 / 30) return;
        lastPaint = now;
        context.clearRect(0, 0, width, height);
        context.fillStyle = ink;
        context.strokeStyle = ink;

        paintRipple(now);

        for (const [key, pixel] of trail) {
            const remaining = 1 - (now - pixel.start) / trailDuration;
            if (remaining <= 0) {
                trail.delete(key);
                continue;
            }
            drawPixel(pixel.x, pixel.y, pixel.opacity * remaining ** 2);
        }
    }

    function followPointer(event) {
        if (frame === null || !finePointer.matches || event.pointerType === 'touch') return;
        const x = Math.floor(event.clientX / cell);
        const y = Math.floor(event.clientY / cell);
        const key = `${x}:${y}`;
        if (key === pointerCell) return;
        pointerCell = key;
        const start = performance.now();

        for (const [dx, dy, opacity] of [[0, 0, 0.30], [-1, 0, 0.12], [1, 0, 0.12], [0, -1, 0.12], [0, 1, 0.12]]) {
            const px = x + dx;
            const py = y + dy;
            const pixelKey = `${px}:${py}`;
            const previous = trail.get(pixelKey);
            const remaining = previous ? Math.max(0, 1 - (start - previous.start) / trailDuration) : 0;
            if (previous && previous.opacity * remaining ** 2 > opacity) continue;
            trail.set(pixelKey, { x: px, y: py, start, opacity });
        }
    }

    function syncAnimation() {
        if (document.hidden || reducedMotion.matches) {
            if (frame !== null) cancelAnimationFrame(frame);
            frame = null;
            trail.clear();
            pointerCell = '';
        } else if (frame === null) {
            resize();
            frame = requestAnimationFrame(paint);
        }
    }

    updateColor();
    new MutationObserver(updateColor).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
    });
    window.addEventListener('pointermove', followPointer, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', syncAnimation);
    reducedMotion.addEventListener('change', syncAnimation);
    syncAnimation();
})();
