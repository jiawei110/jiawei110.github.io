// The video shelf. Every project tape stands in the middle row; the selected one
// is pulled out, turned to the viewer and opened. See portfolio.js for the state.

import * as THREE from '../vendor/three/three.module.js';
import { frontCover, spine, cassette, blankSpine } from './covers.js';

// Box size. The front faces +z, the spine -x and the opening +x.
const W = 1.05, H = 1.8, D = 0.3, WALL = 0.018;
const SLOT = 0.35;          // distance between neighbours in a row
const ROW = 2.12;           // distance between shelves
const FOV = 30;
const PULL_TIME = 1.0;      // seconds from the shelf to the viewer
const OPEN_TIME = 0.55;
const CLEAR = 0.5;          // how far back a tape must be before the next one leaves

const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const ease = t => t * t * (3 - 2 * t);
const step = (value, target, amount) =>
    value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

function loadImage(src) {
    const img = new Image();
    img.src = src;
    return img.decode().then(() => img);
}

export async function createShelf({ canvas, projects, state, select, toggle }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const [images] = await Promise.all([
        Promise.all(projects.map(p => Promise.all(p.images.map(loadImage)))),
        // Covers use the page font. Without it they fall back to Impact.
        document.fonts.load('700 40px "Saira Extra Condensed"').catch(() => {}),
    ]);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070505');
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    const calm = matchMedia('(prefers-reduced-motion: reduce)');

    const texture = source => {
        const t = new THREE.CanvasTexture(source);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return t;
    };
    const matte = options => new THREE.MeshStandardMaterial({ roughness: 0.75, ...options });

    // Lights
    scene.add(new THREE.HemisphereLight('#ffd9bd', '#2a2024', 1.1));
    const key = new THREE.DirectionalLight('#ffdcbc', 3.4);
    key.position.set(-3.5, 4.5, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 20 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    scene.add(key);
    const rim = new THREE.PointLight('#ff6a3c', 6, 9);
    rim.position.set(3.2, -1.4, 3.2);
    scene.add(rim);

    // Cabinet
    const wood = matte({ color: '#241813' });
    const block = (w, h, d, x, y, z) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
        mesh.position.set(x, y, z);
        mesh.receiveShadow = mesh.castShadow = true;
        scene.add(mesh);
    };
    const ROWS = [-2, -1, 0, 1, 2];
    const HALF_SLOTS = 20;
    block(40, 14, 0.1, 0, 0, -W - 0.12);
    for (const r of [...ROWS, 3]) block(40, 0.1, W + 0.2, 0, r * ROW - H / 2 - 0.06, -W / 2 + 0.06);

    // Projects stand in two groups, which leaves the centre free for the open tape
    const leftCount = Math.ceil(projects.length / 2);
    const slotOf = i => i < leftCount ? i - leftCount - 3 : i - leftCount + 4;
    const taken = new Set(projects.map((_, i) => slotOf(i)));

    // Unlabelled tapes everywhere else
    const free = [];
    for (const r of ROWS)
        for (let s = -HALF_SLOTS; s <= HALF_SLOTS; s++)
            if (r !== 0 || !taken.has(s)) free.push([s, r]);
    let seed = 42;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const byVariant = [[], [], []];
    for (const f of free) byVariant[Math.floor(rnd() * 3)].push(f);
    const blankGeometry = new THREE.BoxGeometry(D, H, W);
    byVariant.forEach((slots, variant) => {
        const side = matte({ color: '#1c1715' });
        const face = matte({ map: texture(blankSpine(variant)) });
        const mesh = new THREE.InstancedMesh(blankGeometry, [side, side, side, side, face, side], slots.length);
        const m = new THREE.Matrix4();
        const tint = new THREE.Color();
        slots.forEach(([s, r], i) => {
            const scale = 0.93 + rnd() * 0.07;
            m.makeScale(1, scale, 1);
            m.setPosition(s * SLOT, r * ROW - (H * (1 - scale)) / 2, -W / 2 - rnd() * 0.07);
            mesh.setMatrixAt(i, m);
            mesh.setColorAt(i, tint.setScalar(0.65 + rnd() * 0.5));
        });
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
    });

    // Darkens the shelf behind the tape that is out
    const dim = new THREE.Mesh(
        new THREE.PlaneGeometry(40, 30),
        new THREE.MeshBasicMaterial({ color: '#060303', transparent: true, opacity: 0, depthWrite: false }));
    dim.position.z = 0.75;
    scene.add(dim);

    // Project tapes
    const card = matte({ color: '#15100e' });
    const shell = matte({ color: '#1b1a1c', roughness: 0.45 });
    const tapes = projects.map((p, index) => {
        const group = new THREE.Group();
        const add = (geometry, material, x, y, z, parent = group) => {
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(x, y, z);
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.userData.index = index;
            parent.add(mesh);
            return mesh;
        };
        const edge = matte({ color: new THREE.Color(p.color).multiplyScalar(0.35) });
        const front = matte({ map: texture(frontCover(p, images[index], index + 1)), roughness: 0.5 });
        const back = matte({ map: texture(spine(p, index + 1)), roughness: 0.6 });
        const flat = new THREE.BoxGeometry(W, H, WALL);
        const cap = new THREE.BoxGeometry(W - WALL, WALL, D - 2 * WALL);
        add(flat, [edge, edge, edge, edge, front, card], 0, 0, D / 2 - WALL / 2);
        add(flat, [edge, edge, edge, edge, card, edge], 0, 0, -D / 2 + WALL / 2);
        // The spine covers the full depth, so its print reaches both edges
        add(new THREE.BoxGeometry(WALL, H, D), [card, back, edge, edge, edge, edge], -W / 2 - WALL / 2, 0, 0);
        add(cap, edge, WALL / 2, H / 2 - WALL / 2, 0);
        add(cap, edge, WALL / 2, -H / 2 + WALL / 2, 0);
        const label = matte({ map: texture(cassette(p)), roughness: 0.4 });
        const tape = add(new THREE.BoxGeometry(W - 0.08, H - 0.1, D - 0.09),
            [shell, shell, shell, shell, label, shell], 0, 0, 0);
        scene.add(group);
        return { group, tape, out: 0, open: 0, hover: 0, home: slotOf(index) * SLOT };
    });

    // View. Narrow screens move the camera back so that both groups stay visible.
    let shown = { z: 2.6, scale: 1, shift: 0.3 };
    function resize() {
        const { clientWidth: w, clientHeight: h } = canvas.parentElement;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
        const edge = Math.max(...tapes.map(t => Math.abs(t.home))) + 0.35;
        camera.position.z = Math.max(7, edge / (tan * camera.aspect));
        // Room for the open tape: box plus the part that slides out
        const distance = Math.max(4.7, 1.12 / (tan * camera.aspect));
        shown = { z: camera.position.z - distance, shift: 0.3 };
        camera.updateProjectionMatrix();
        wake();
    }

    const turn = { x: 0, y: 0 };        // added by dragging, springs back
    const look = { x: 0, y: 0, tx: 0, ty: 0 };
    let hovered = -1;
    let drag = null;

    function place(t) {
        // First straight out of the row, then towards the viewer while turning
        const pull = ease(clamp(t.out / 0.38, 0, 1));
        const fly = ease(clamp((t.out - 0.3) / 0.7, 0, 1));
        const open = ease(t.open);
        const g = t.group;
        g.position.set(
            mix(t.home, -shown.shift * open, fly),
            mix(0, -0.03, fly) + Math.sin(fly * Math.PI) * 0.12,
            mix(-W / 2 + t.hover * 0.14 + pull * 1.25, shown.z, fly));
        g.rotation.set(
            fly * (0.1 + turn.x),
            mix(Math.PI / 2, 0.42 + turn.y, fly),
            fly * -0.13);
        t.tape.position.x = open * W * 0.62;
    }

    // Returns true while something still moves
    function advance(dt) {
        const still = calm.matches;
        let moving = false;
        const follow = (object, name, target, rate) => {
            const gap = target - object[name];
            if (Math.abs(gap) < 0.0005 || still) object[name] = target;
            else { object[name] += gap * (1 - Math.exp(-rate * dt)); moving = true; }
        };
        const blocked = tapes.some((t, i) => i !== state.index && t.out > CLEAR);
        tapes.forEach((t, i) => {
            const chosen = i === state.index;
            const wantOpen = chosen && state.open && t.out === 1 ? 1 : 0;
            // A tape closes before it goes back
            const wantOut = chosen ? (blocked ? t.out : 1) : (t.open > 0 ? t.out : 0);
            const before = t.out + t.open;
            if (still) {
                t.out = chosen ? 1 : 0;
                t.open = chosen && state.open ? 1 : 0;
            } else {
                t.out = step(t.out, wantOut, dt / PULL_TIME);
                t.open = step(t.open, wantOpen, dt / (chosen ? OPEN_TIME : OPEN_TIME / 2));
            }
            if (t.out + t.open !== before || (chosen && blocked)) moving = true;
            follow(t, 'hover', i === hovered && !chosen ? 1 : 0, 12);
        });
        if (!drag) { follow(turn, 'x', 0, 5); follow(turn, 'y', 0, 5); }
        follow(look, 'x', still ? 0 : look.tx, 4);
        follow(look, 'y', still ? 0 : look.ty, 4);

        tapes.forEach(place);
        dim.material.opacity = 0.42 * ease(Math.max(...tapes.map(t => t.out)));
        camera.position.x = look.x * 0.35;
        camera.position.y = 0.1 - look.y * 0.2;
        camera.lookAt(0, 0, 0);
        camera.rotateZ(0.045);
        return moving;
    }

    // Frames are drawn only while something moves and the stage is on screen
    let visible = false, frame = 0, last = 0;
    function tick(now) {
        const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
        last = now;
        frame = 0;
        const moving = advance(dt);
        renderer.render(scene, camera);
        if (moving && visible) frame = requestAnimationFrame(tick);
        else last = 0;
    }
    function wake() {
        if (visible && !frame) frame = requestAnimationFrame(tick);
    }

    // Pointer: click a tape, drag to turn it, swipe to switch on touch screens
    const ray = new THREE.Raycaster();
    function hit(e) {
        const r = canvas.getBoundingClientRect();
        const at = new THREE.Vector2(
            (e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
        ray.setFromCamera(at, camera);
        const found = ray.intersectObjects(tapes.map(t => t.group))[0];
        return found ? found.object.userData.index : -1;
    }
    canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !e.isPrimary) return;
        drag = { x: e.clientX, y: e.clientY, startX: e.clientX, moved: false };
        canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
        if (drag) {
            if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.y) > 6) drag.moved = true;
            if (drag.moved && e.pointerType !== 'touch') {
                turn.y = clamp(turn.y + (e.clientX - drag.x) * 0.008, -2.6, 2.6);
                turn.x = clamp(turn.x + (e.clientY - drag.y) * 0.008, -0.8, 0.8);
                drag.x = e.clientX;
                drag.y = e.clientY;
            }
        } else if (e.pointerType !== 'touch') {
            hovered = hit(e);
            canvas.style.cursor = hovered < 0 ? 'grab' : 'pointer';
        }
        if (e.pointerType !== 'touch') {
            const r = canvas.getBoundingClientRect();
            look.tx = (e.clientX - r.left) / r.width * 2 - 1;
            look.ty = (e.clientY - r.top) / r.height * 2 - 1;
        }
        wake();
    });
    canvas.addEventListener('pointerup', e => {
        if (!drag) return;
        const { moved, startX } = drag;
        drag = null;
        const across = e.clientX - startX;
        if (!moved) {
            const index = hit(e);
            if (index === state.index) toggle();
            else if (index >= 0) select(index);
        } else if (e.pointerType === 'touch' && Math.abs(across) > 40) {
            select(state.index + (across < 0 ? 1 : -1));
        }
        wake();
    });
    canvas.addEventListener('pointercancel', () => { drag = null; wake(); });
    canvas.addEventListener('pointerleave', () => {
        hovered = -1;
        look.tx = look.ty = 0;
        wake();
    });
    canvas.addEventListener('webglcontextrestored', wake);

    new ResizeObserver(resize).observe(canvas.parentElement);
    resize();

    return {
        update: wake,
        setVisible(value) { visible = value; wake(); },
    };
}
