// Keep a shared title still across a fade.
//
// reveal.js centres every slide vertically, so two slides with the same title
// but different amounts of content put that title at different heights, and it
// jumps when one fades into the other. For each run of consecutive slides in a
// stack that share a title and are joined by a fade, this sets every slide's
// top to the smallest of their tops (the tallest slide's), so the title sits at
// one height throughout and the shorter slides hang from it.
(() => {
  const title = slide => {
    const h = slide.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4');
    return h ? h.textContent.trim() : '';
  };
  const fadesIn = slide => /(^|\s)fade(-in)?(\s|$)/.test(slide.dataset.transition || '');

  const runs = () => {
    const found = [];
    document.querySelectorAll('.reveal .slides > section').forEach(stack => {
      const slides = [...stack.querySelectorAll(':scope > section')];
      let run = [];
      const close = () => { if (run.length > 1) found.push(run); run = []; };
      slides.forEach((slide, i) => {
        const joins = i > 0 && title(slide) && title(slide) === title(slides[i - 1]) && fadesIn(slide);
        if (!joins) close();
        run.push(slide);
      });
      close();
    });
    return found;
  };

  // reveal.js rewrites each slide's inline `top` whenever it lays out, with no
  // event to hook, so the pinned value is written as an !important stylesheet
  // rule, which an inline style cannot override.
  const sheet = document.createElement('style');
  document.head.appendChild(sheet);

  const pin = () => {
    const height = Reveal.getConfig().height;
    const rules = [];
    runs().forEach((run, k) => {
      // What reveal would choose for each slide on its own.
      const top = Math.min(...run.map(s => Math.max((height - s.scrollHeight) / 2, 0)));
      run.forEach(s => { s.dataset.pinTitle = k; });
      rules.push(`.reveal .slides section[data-pin-title="${k}"] { top: ${top}px !important; }`);
    });
    const css = rules.join('\n');
    if (sheet.textContent !== css) sheet.textContent = css;
  };

  const start = () => {
    ['ready', 'resize', 'slidechanged', 'fragmentshown', 'fragmenthidden'].forEach(e => Reveal.on(e, pin));
    pin();
    // MathJax and late images change heights after the first layout.
    window.addEventListener('load', pin);
    if (window.MathJax && MathJax.Hub) MathJax.Hub.Queue(pin);
  };
  const boot = () => { if (Reveal.isReady()) start(); else Reveal.on('ready', start); };
  if (window.Reveal) boot(); else window.addEventListener('load', boot);
})();
