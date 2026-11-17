// "Ask, don't demand" answer slides. Each .answer-view holds one whole answer
// (.answer-doc) set in columns that fill the view. Three states, stepped by two
// empty fragments placed before the view:
//   start: zoomed in on the first column, so the opening is readable;
//   out:   the whole document;
//   end:   zoomed in on the last lines.
(() => {

  const fit = view => {
    const doc = view.querySelector('.answer-doc');
    // Shrink the type until the columns stop spilling past the right edge.
    let size = 11;
    do {
      doc.style.fontSize = size + 'px';
      size -= 0.25;
    } while (doc.scrollWidth > doc.clientWidth + 1 && size > 5);
    // A displayed equation cannot wrap. One wider than its column would run into the next column's
    // text, so shrink just that equation until it fits.
    const narrow = () => {
      const st = getComputedStyle(doc);
      const n = parseInt(st.columnCount, 10), g = parseFloat(st.columnGap);
      const col = (doc.clientWidth - g * (n - 1)) / n;
      doc.querySelectorAll('.MathJax_Display').forEach(display => {
        const math = display.querySelector('.MathJax');
        if (!math) return;
        math.style.fontSize = '';
        const width = math.offsetWidth;
        if (width > col) math.style.fontSize = Math.floor(100 * col / width * 0.97) + '%';
      });
    };
    narrow();
    // Zoomed in, exactly one column fills the view.
    const style = getComputedStyle(doc);
    const count = parseInt(style.columnCount, 10), gap = parseFloat(style.columnGap);
    const column = (doc.clientWidth - gap * (count - 1)) / count;
    const zoom = view.clientWidth / column;
    // Where the last block ends, in the document's own (unscaled) pixels.
    const d = doc.getBoundingClientRect(), l = doc.lastElementChild.getBoundingClientRect();
    const k = d.width / doc.offsetWidth;
    const left = (l.left - d.left) / k, bottom = (l.bottom - d.top) / k;
    const h = view.clientHeight / zoom;
    const y = Math.max(0, Math.min(doc.offsetHeight - h, bottom - h + 4));
    view.style.setProperty('--zoom', zoom);
    view.style.setProperty('--end-x', -left * zoom + 'px');
    view.style.setProperty('--end-y', -y * zoom + 'px');
  };

  const state = slide => {
    const view = slide && slide.querySelector('.answer-view');
    if (!view) return;
    const shown = [...slide.querySelectorAll('.answer-step.visible')];
    view.dataset.state = shown.length ? shown[shown.length - 1].dataset.answer : (view.dataset.initial || 'start');
  };

  const prepare = slide => {
    const view = slide && slide.querySelector('.answer-view');
    if (!view) return;
    const run = () => {
      const doc = view.querySelector('.answer-doc');
      doc.style.transition = 'none';
      const was = view.dataset.state;
      view.dataset.state = 'out';       // measure at natural size
      fit(view);
      view.dataset.state = was || view.dataset.initial || 'start';
      state(slide);
      void doc.offsetWidth;
      doc.style.transition = '';
    };
    if (window.MathJax && MathJax.Hub) MathJax.Hub.Queue(run);
    else run();
  };

  const start = () => {
    Reveal.on('slidechanged', e => prepare(e.currentSlide));
    Reveal.on('fragmentshown', () => state(Reveal.getCurrentSlide()));
    Reveal.on('fragmenthidden', () => state(Reveal.getCurrentSlide()));
    Reveal.on('resize', () => prepare(Reveal.getCurrentSlide()));
    prepare(Reveal.getCurrentSlide());
  };
  // This file is included inside a slide, before reveal.js itself has loaded.
  const boot = () => { if (Reveal.isReady()) start(); else Reveal.on('ready', start); };
  if (window.Reveal) boot(); else window.addEventListener('load', boot);
})();
