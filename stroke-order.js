const svgNamespace = 'http://www.w3.org/2000/svg';
const strokeMs = 650;
const pauseMs = 90;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function svgElement(tag, attributes) {
  const node = document.createElementNS(svgNamespace, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

export async function loadPaths(character) {
  const shard = (character.codePointAt(0) % 32).toString(16).padStart(2, '0');
  const response = await fetch(new URL(`./stroke-data/${shard}.json`, import.meta.url));
  if (!response.ok) throw new Error('Stroke data unavailable');
  return (await response.json())[character];
}

export function createStrokeOrder(panel, character, data) {
  const figure = svgElement('svg', { viewBox: '0 0 109 109', role: 'img', 'aria-label': `Writing demonstration for ${character}` });
  figure.classList.add('stroke-guide');
  const counter = element('p', '', 'stroke-counter');
  const guide = svgElement('g', { class: 'stroke-trace' });
  const ink = svgElement('g', { class: 'stroke-ink' });
  const paths = data.map(d => {
    guide.append(svgElement('path', { d }));
    return svgElement('path', { d });
  });
  ink.append(...paths);
  figure.append(guide, ink);
  panel.replaceChildren(figure, counter);
  const lengths = paths.map(path => path.getTotalLength());
  let frame;
  let replay;

  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(replay);
  }

  function play() {
    stop();
    if (panel.hidden || !panel.isConnected) return;
    paths.forEach((path, index) => {
      const length = lengths[index];
      path.style.strokeDasharray = `${length} ${length}`;
      path.style.strokeDashoffset = length;
      path.style.visibility = 'hidden';
    });
    const started = performance.now();
    const step = strokeMs + pauseMs;
    let shown = -1;
    function draw(timestamp) {
      if (panel.hidden || !panel.isConnected) return;
      const elapsed = Math.max(0, timestamp - started);
      const current = Math.min(paths.length - 1, Math.floor(elapsed / step));
      if (current !== shown) {
        for (let index = shown + 1; index < current; index++) {
          paths[index].style.visibility = 'visible';
          paths[index].style.strokeDashoffset = '0';
        }
        if (shown >= 0) paths[shown].style.strokeDashoffset = '0';
        paths[current].style.visibility = 'visible';
        counter.textContent = `Stroke ${current + 1} / ${paths.length}`;
        shown = current;
      }
      const fraction = Math.min(1, (elapsed - current * step) / strokeMs);
      paths[current].style.strokeDashoffset = lengths[current] * (1 - fraction);
      if (current < paths.length - 1 || fraction < 1) frame = requestAnimationFrame(draw);
      else replay = setTimeout(play, 1200);
    }
    draw(started);
  }

  return { start: play, stop };
}
