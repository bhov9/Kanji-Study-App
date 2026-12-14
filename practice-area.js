// Each answer card owns its boards. Only a visible mode may finish mounting
// after an optional module or stroke-data request resolves.
export function createPracticeArea(character, writingBox, answer) {
  const selector = document.createElement('div');
  selector.className = 'practice-selector';
  selector.setAttribute('role', 'group');
  selector.setAttribute('aria-label', `Practice mode for ${character}`);
  const comparison = document.createElement('div');
  comparison.className = 'writing-comparison';
  const column = document.createElement('div');
  column.className = 'practice-column handwriting-interface';
  comparison.append(column, answer);
  const modes = new Map();
  let current;
  let generation = 0;
  let data;

  async function select(mode) {
    if (current === mode) return;
    const selection = ++generation;
    current?.board?.stop();
    current = mode;
    for (const entry of modes.values()) {
      entry.panel.hidden = entry !== mode;
      entry.button.setAttribute('aria-pressed', String(entry === mode));
    }
    if (mode.panel === writingBox) return;
    if (mode.board) {
      mode.board.start?.();
      return;
    }
    const message = document.createElement('p');
    message.className = 'practice-message';
    message.setAttribute('role', 'status');
    message.textContent = 'Loading strokes…';
    mode.panel.replaceChildren(message);
    try {
      const order = await import('./stroke-order.js');
      data ??= order.loadPaths(character).catch(error => {
        data = undefined;
        throw error;
      });
      const [paths, create] = await Promise.all([data, mode.name === 'Order'
        ? order.createStrokeOrder
        : import('./guided-practice.js').then(module => module.createGuidedPractice)]);
      if (selection !== generation || !column.isConnected) return;
      if (!paths?.length) throw new Error('Missing stroke data');
      mode.board = create(mode.panel, character, paths);
      mode.board.start?.();
    } catch {
      if (selection !== generation || !column.isConnected) return;
      message.textContent = 'Stroke data is unavailable for this character.';
      mode.panel.replaceChildren(message);
    }
  }

  for (const name of ['Write', 'Order', 'Guided']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    selector.append(button);
    const panel = name === 'Write' ? writingBox : document.createElement('div');
    if (name !== 'Write') panel.className = 'practice-panel';
    column.append(panel);
    const mode = { name, button, panel };
    modes.set(name, mode);
    button.addEventListener('click', () => select(mode));
  }
  const selectWrite = () => select(modes.get('Write'));
  selectWrite();
  return { selector, comparison, selectWrite };
}
