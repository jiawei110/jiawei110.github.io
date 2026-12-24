// Draws the printed parts of each tape (front, spine, cassette) on 2D canvases,
// so a new project only needs a screenshot and a colour in the JSON file.

const FONT = '"Saira Extra Condensed", Impact, sans-serif';

function sheet(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return [canvas, canvas.getContext('2d')];
}

function coverFit(ctx, img, x, y, w, h) {
    const s = Math.max(w / img.width, h / img.height);
    const sw = w / s, sh = h / s;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

function fitFont(ctx, text, maxWidth, size) {
    do ctx.font = `700 ${size}px ${FONT}`;
    while (ctx.measureText(text).width > maxWidth && --size > 12);
    return size;
}

// Scuffs and dust. Seeded so that a cover looks the same on every visit.
function wear(ctx, w, h, seed) {
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,240,220,.09)' : 'rgba(0,0,0,.2)';
        ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    ctx.strokeStyle = 'rgba(255,235,215,.28)';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, w, h);
}

export function frontCover(p, images, number) {
    const w = 768, h = 1316;
    const [canvas, ctx] = sheet(w, h);
    coverFit(ctx, images[images.length - 1], 0, 0, w, h);
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = p.color;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply';
    // Keeps white screenshots from washing out the title
    ctx.globalAlpha = 0.6;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#a8968a');
    shade.addColorStop(0.45, '#b5a295');
    shade.addColorStop(0.72, '#46332b');
    shade.addColorStop(1, '#1d1310');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = p.color;
    ctx.fillRect(40, 44, 120, 58);
    ctx.fillStyle = '#140c09';
    ctx.font = `700 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('VHS', 100, 91);
    ctx.fillStyle = '#f5e9df';
    ctx.textAlign = 'right';
    ctx.fillText(`No. ${String(number).padStart(2, '0')}`, w - 44, 91);

    // Screenshots, stuck on like photos
    const slots = images.length > 1
        ? [[0.54, 300, 0.05, 580], [0.46, 590, -0.05, 580]]
        : [[0.5, 440, -0.04, 690]];
    slots.forEach(([cx, cy, angle, width], i) => {
        const img = images[i];
        const height = Math.min(width * img.height / img.width, images.length > 1 ? 290 : 560);
        const across = height * img.width / img.height;
        ctx.save();
        ctx.translate(w * cx, cy);
        ctx.rotate(angle);
        ctx.shadowColor = 'rgba(0,0,0,.75)';
        ctx.shadowBlur = 34;
        ctx.shadowOffsetY = 14;
        ctx.fillStyle = '#efe3d8';
        ctx.fillRect(-across / 2 - 10, -height / 2 - 10, across + 20, height + 20);
        ctx.shadowColor = 'transparent';
        ctx.drawImage(img, -across / 2, -height / 2, across, height);
        ctx.restore();
    });

    // Title: at most two lines, set as large as they fit
    const words = p.short.toUpperCase().split(' ');
    const half = Math.ceil(words.length / 2);
    const lines = words.length > 1
        ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : words;
    let y = h - 122;
    ctx.textAlign = 'left';
    for (const line of lines.reverse()) {
        const size = fitFont(ctx, line, w - 88, 230);
        ctx.fillStyle = '#0b0605';
        ctx.fillText(line, 52, y + 8);
        ctx.fillStyle = p.color;
        ctx.fillText(line, 44, y);
        y -= size * 0.8;
    }
    ctx.fillStyle = '#f5e9df';
    ctx.font = `700 50px ${FONT}`;
    ctx.fillText(p.tagline, 46, h - 52);
    wear(ctx, w, h, 7919 * number);
    return canvas;
}

export function spine(p, number) {
    const w = 220, h = 1316;
    const [canvas, ctx] = sheet(w, h);
    ctx.fillStyle = '#eadfd3';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = p.color;
    ctx.fillRect(0, 0, w, 190);
    ctx.fillRect(0, h - 120, w, 120);
    ctx.fillStyle = '#140c09';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 120px ${FONT}`;
    ctx.fillText(String(number).padStart(2, '0'), w / 2, 102);
    ctx.font = `700 80px ${FONT}`;
    ctx.fillText('VHS', w / 2, h - 56);
    ctx.translate(w / 2, (190 + h - 120) / 2);
    ctx.rotate(Math.PI / 2);
    fitFont(ctx, p.short.toUpperCase(), h - 370, 190);
    ctx.fillText(p.short.toUpperCase(), 0, 10);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    wear(ctx, w, h, 104729 * number);
    return canvas;
}

// The cassette, drawn upright like the box
export function cassette(p) {
    const w = 640, h = 1160;
    const [canvas, ctx] = sheet(w, h);
    ctx.fillStyle = '#1b1a1c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38363a';
    ctx.lineWidth = 6;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    for (let x = 60; x < w - 50; x += 20) {
        ctx.fillStyle = '#121113';
        ctx.fillRect(x, 40, 8, 70);
        ctx.fillRect(x, h - 110, 8, 70);
    }
    for (const cy of [330, h - 330]) {
        ctx.fillStyle = '#080708';
        ctx.fillRect(130, cy - 170, w - 260, 340);
        ctx.fillStyle = '#3b2a22';
        ctx.beginPath();
        ctx.arc(w / 2, cy, cy < h / 2 ? 160 : 118, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#d9d3cd';
        ctx.beginPath();
        ctx.arc(w / 2, cy, 62, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#121113';
        for (let k = 0; k < 6; k++) {
            ctx.save();
            ctx.translate(w / 2, cy);
            ctx.rotate(k * Math.PI / 3);
            ctx.fillRect(-9, -62, 18, 26);
            ctx.restore();
        }
    }
    ctx.fillStyle = '#eadfd3';
    ctx.fillRect(110, h / 2 - 72, w - 220, 144);
    ctx.fillStyle = p.color;
    ctx.fillRect(110, h / 2 - 72, w - 220, 26);
    ctx.fillStyle = '#140c09';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitFont(ctx, p.short.toUpperCase(), w - 260, 92);
    ctx.fillText(p.short.toUpperCase(), w / 2, h / 2 + 18);
    // Strip along the edge that shows first when the tape slides out
    ctx.fillStyle = p.color;
    ctx.fillRect(w - 62, 150, 22, h - 300);
    return canvas;
}

// Unlabelled stock that fills the rest of the shelf
export function blankSpine(variant) {
    const w = 64, h = 384;
    const [canvas, ctx] = sheet(w, h);
    const [base, mark] = [['#2b2522', '#6b5a4e'], ['#1d1b20', '#54505c'], ['#3a2620', '#7c4a35']][variant];
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = mark;
    if (variant === 0) {
        ctx.fillRect(0, 40, w, 10);
        ctx.fillRect(0, 58, w, 5);
        ctx.fillRect(14, 300, 36, 36);
    } else if (variant === 1) {
        ctx.fillRect(12, 60, 40, 210);
    } else {
        for (let y = 250; y < 350; y += 18) ctx.fillRect(0, y, w, 8);
        ctx.fillRect(18, 34, 28, 28);
    }
    ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, w, h);
    return canvas;
}
