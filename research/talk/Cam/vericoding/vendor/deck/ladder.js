// Optical spacing for the "higher-level" ladder.
//
// Each arrow sits between two words. Laid out by line boxes alone, the gap looks uneven: an arrow
// pointing at "C" or "th" (tall letters) ends nearer the ink than one pointing at "ge" (short
// letters). This measures the ink of the letters directly above and below each arrow (those within
// the arrow's width at the word's centre) and lengthens or shortens the arrow so both gaps are GAP.
// The arrow's row keeps its height, so nothing else on the slide moves.
(() => {
  const GAP = 9, ROW = 60, MARGIN = 5, WIDTH = 16;
  const ctx = document.createElement('canvas').getContext('2d');

  // Ink above and below the baseline for the letters of `el` that lie over the arrow, plus where
  // the baseline sits inside the element's line box.
  const ink = el => {
    const style = getComputedStyle(el), text = el.textContent;
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const total = ctx.measureText(text).width, lo = total / 2 - WIDTH / 2, hi = total / 2 + WIDTH / 2;
    let middle = '';
    for (let i = 0; i < text.length; i++) {
      const start = ctx.measureText(text.slice(0, i)).width, end = ctx.measureText(text.slice(0, i + 1)).width;
      if (end > lo && start < hi) middle += text[i];
    }
    const m = ctx.measureText(middle || text), font = ctx.measureText('Hg');
    // The line box's height, from the styles and not from layout: a slide that is not on screen is
    // display:none and has no layout, and measuring it then gave the arrows on that slide wrong lengths.
    const size = parseFloat(style.fontSize), lh = style.lineHeight;
    const line = lh.endsWith('px') ? parseFloat(lh) : (parseFloat(lh) || 1.15) * size;
    const baseline = (line - (font.fontBoundingBoxAscent + font.fontBoundingBoxDescent)) / 2 + font.fontBoundingBoxAscent;
    return { top: baseline - m.actualBoundingBoxAscent, bottom: line - baseline - Math.max(m.actualBoundingBoxDescent, 0) };
  };

  const fit = () => {
    document.querySelectorAll('.ladder > i').forEach(arrow => {
      const above = arrow.previousElementSibling, below = arrow.nextElementSibling, svg = arrow.querySelector('svg');
      if (!above || !below || !svg || above.tagName !== 'B' || below.tagName !== 'B') return;
      const up = Math.round(ink(above).bottom + MARGIN - GAP);      // extend the tail upward by this much
      const down = Math.round(ink(below).top + MARGIN - GAP);       // extend the head downward by this much
      // An arrow marked data-rows="2" skips a rung: it is as long as two arrows, their margins and the name between them.
      const style = getComputedStyle(above), lh = style.lineHeight;
      const line = lh.endsWith('px') ? parseFloat(lh) : (parseFloat(lh) || 1.15) * parseFloat(style.fontSize);
      const rows = Math.max(1, parseInt(arrow.dataset.rows || '1', 10));
      const h = ROW + (rows - 1) * (ROW + 2 * MARGIN + line) + up + down;
      svg.setAttribute('viewBox', `0 0 ${WIDTH} ${h}`);
      svg.style.height = h + 'px';
      svg.style.marginTop = -up + 'px';
      svg.style.marginBottom = -down + 'px';
      const [shaft, head] = svg.querySelectorAll('path');
      shaft.setAttribute('d', `M8 1V${h - 16}`);
      head.setAttribute('d', `M1.5 ${h - 17}L8 ${h - 1}L14.5 ${h - 17}Z`);
    });
  };

  const start = () => { fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('load', fit);
  window.addEventListener('load', () => { if (window.Reveal && Reveal.on) { Reveal.on('ready', fit); Reveal.on('slidechanged', fit); } });
})();
