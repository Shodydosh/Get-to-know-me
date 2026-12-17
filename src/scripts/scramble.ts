/**
 * Terminal-style text scramble on hover / focus (refs: TRACE, AIBK).
 * Any element with [data-scramble] and plain-text content: glyphs cycle, then resolve
 * left to right in ~360 ms. Skipped under reduced motion; the accessible name never changes
 * because the original text is kept in aria-label while it runs.
 */
const GLYPHS = '!<>-_\\/[]{}=+*^?#%@$';
const DURATION = 360;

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
  const step = (now: number) => {
    const p = Math.min((now - start) / DURATION, 1);
    const fixed = Math.floor(p * text.length);
    let out = text.slice(0, fixed);
    for (let i = fixed; i < text.length; i++) {
      out += text[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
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
