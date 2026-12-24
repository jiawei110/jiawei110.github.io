// Project list, selection state and controls. The 3D scene in shelf.js only
// draws this state, so the text and the tapes cannot get out of step.

const $ = id => document.getElementById(id);
const section = $('portfolio');
const stage = $('shelf-stage');

const state = { index: 0, open: true };
let projects = [];
let shelf = null;
let inView = false;

function render() {
    const p = projects[state.index];
    $('shelf-heading').textContent = p.short;
    $('shelf-count').textContent = `Tape ${state.index + 1} of ${projects.length} · ${p.tech}`;
    $('shelf-title').textContent = p.title;
    $('shelf-description').textContent = p.description;
    $('shelf-details').hidden = !state.open;
    // A project without a public repository has no "github" field
    $('shelf-link').hidden = !p.github;
    if (p.github) $('shelf-link').href = p.github;
    else $('shelf-link').removeAttribute('href');
    $('shelf').style.setProperty('--tape', p.color);
    shelf?.update();
}

function select(index) {
    state.index = (index + projects.length) % projects.length;
    state.open = true;
    render();
}

function toggle() {
    state.open = !state.open;
    render();
}

function onKey(e) {
    if (!inView || e.ctrlKey || e.metaKey || e.altKey) return;
    // Leave Space to a focused button or link
    if (e.target.closest?.('input, textarea, select, button, a')
        && e.key === ' ') return;
    const key = e.key.toLowerCase();
    if (key === 'd' || key === 'arrowright') select(state.index + 1);
    else if (key === 'a' || key === 'arrowleft') select(state.index - 1);
    else if (key === ' ') { if (!e.repeat) toggle(); }
    else return;
    e.preventDefault();
}

function showCards() {
    $('shelf').hidden = true;
    const box = $('project-cards');
    box.hidden = false;
    box.replaceChildren(...projects.map(p => {
        const card = document.createElement('article');
        const img = document.createElement('img');
        img.src = p.images[0];
        img.alt = `${p.short} screenshot`;
        img.loading = 'lazy';
        const title = document.createElement('h3');
        title.textContent = p.title;
        const text = document.createElement('p');
        text.textContent = p.description;
        card.append(img, title, text);
        if (p.github) {
            const link = document.createElement('a');
            link.href = p.github;
            link.textContent = 'View on GitHub';
            card.append(link);
        }
        return card;
    }));
}

async function loadShelf() {
    try {
        const { createShelf } = await import('./shelf.js');
        shelf = await createShelf({ canvas: $('shelf-canvas'), projects, state, select, toggle });
        shelf.setVisible(inView);
    } catch (error) {
        console.error('3D shelf is not available:', error);
        showCards();
    }
}

async function start() {
    const response = await fetch('assets/json/portfolio_details.json');
    if (!response.ok) throw new Error(`Project list: HTTP ${response.status}`);
    projects = (await response.json()).portfolio_details.projects;
    render();

    $('shelf-prev').addEventListener('click', () => select(state.index - 1));
    $('shelf-next').addEventListener('click', () => select(state.index + 1));
    window.addEventListener('keydown', onKey);

    new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        shelf?.setVisible(inView);
    }, { threshold: 0.3 }).observe(stage);

    // Three.js is large, so fetch it only when the reader gets near the shelf
    const near = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        loadShelf();
    }, { rootMargin: '1200px' });
    near.observe(section);
}

start().catch(error => {
    console.error(error);
    $('shelf-title').textContent = 'The project list could not be loaded.';
});
