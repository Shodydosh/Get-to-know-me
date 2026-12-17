/**
 * Terminal-style text scramble on hover / focus (refs: TRACE, AIBK).
 * Any element with [data-scramble] and plain-text content: a short run of 2-3 glyphs sweeps
 * left to right in ~300 ms; the rest of the text stays readable. Skipped under reduced motion; the accessible name never changes
 * because the original text is kept in aria-label while it runs.
 */
const GLYPHS = '_-/:.';
const DURATION = 300;
const RUN_MAX = 3; // glyphs scrambled at once (fewer on short words)
const SWAP = 60; // ms between glyph changes

function scramble(el: HTMLElement) {
  if (el.dataset.scrambling) return;
  const text = el.dataset.text ?? el.textContent ?? '';
  el.dataset.text = text;
  el.dataset.scrambling = '1';
  const hadLabel = el.hasAttribute('aria-label');
  if (!hadLabel) el.setAttribute('aria-label', text);
  // Keep the box from twitching while glyphs swap.
  el.style.minWidth = `${el.getBoundingClientRect().width}px`;

  const start = performance.now();
  const RUN = Math.min(RUN_MAX, Math.max(1, Math.round(text.length / 3)));
  let lastSwap = -SWAP;
  const step = (now: number) => {
    const p = Math.min((now - start) / DURATION, 1);
    if (now - lastSwap >= SWAP || p >= 1) {
      lastSwap = now;
      const head = Math.floor(p * (text.length + RUN));
      let out = '';
      for (let i = 0; i < text.length; i++) {
        const inRun = i < head && i >= head - RUN && text[i] !== ' ';
        out += inRun ? GLYPHS[(Math.random() * GLYPHS.length) | 0] : text[i];
      }
      el.textContent = out;
    }
    if (p < 1) requestAnimationFrame(step);
    else {
      el.textContent = text;
      el.style.minWidth = '';
      if (!hadLabel) el.removeAttribute('aria-label');
      delete el.dataset.scrambling;
    }
  };
  requestAnimationFrame(step);
}

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const on = (e: Event) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>('[data-scramble]');
    if (el && el.children.length === 0) scramble(el);
  };
  document.addEventListener('pointerover', on);
  document.addEventListener('focusin', on);
}
