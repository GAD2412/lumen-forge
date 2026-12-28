// The arrow keys, read as one held direction. The latest of two opposite keys wins, and losing focus lets go of all.
const AXIS = { ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['z', -1], ArrowDown: ['z', 1] };

export class ArrowInput {
  constructor(onKey, onBlur) {
    this.held = [];
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (AXIS[e.code]) { e.preventDefault(); if (!this.held.includes(e.code)) this.held.push(e.code); }
      if (e.code === 'Space' && !e.target.closest?.('button')) e.preventDefault();
      if (!e.repeat) onKey(e);
    });
    addEventListener('keyup', (e) => { this.held = this.held.filter((c) => c !== e.code); });
    const letGo = () => { this.held = []; onBlur(); };
    addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
  }

  get direction() { const d = { x: 0, z: 0 }; for (const code of this.held) { const [axis, sign] = AXIS[code]; d[axis] = sign; } return d; }
  get any() { return this.held.length > 0; }
}
