// The Claude "thinking" spark on the QuadParsers slide: it pulses until the right half of the slide appears,
// then carries on to the next moment it is fully open and stops there, where the still symbol takes over.
// Stopping at once would freeze it mid-pulse, at whatever size it happened to be: a jump.
//
// Markup: <div class="quad-by-claude"><div class="claude-thinking"><img strip></div><img still></div> after a
// .quad-right fragment in the same slide. The strip is 9 frames of 90 ms (see styles/presentation.css);
// frames 3 and 4 are the full spark. The class "done" on the box swaps strip for still.
(() => {
  const FRAME = 90, FRAMES = 9, FULL = 3.5;          // stop midway through the full-size frames
  const boot = () => document.querySelectorAll('.quad-by-claude').forEach(box => {
    const right = box.closest('section').querySelector('.quad-right');
    const strip = box.querySelector('.claude-thinking img');
    if (!right || !strip) return;
    let timer = 0;
    const sync = () => {
      clearTimeout(timer);
      const run = strip.getAnimations()[0];
      if (!right.classList.contains('visible')) {
        box.classList.remove('done');
        if (run) run.play();
        return;
      }
      if (!run) { box.classList.add('done'); return; }
      const period = FRAME * FRAMES, now = (run.currentTime || 0) % period;
      timer = setTimeout(() => { run.pause(); box.classList.add('done'); }, (FULL * FRAME - now + period) % period);
    };
    new MutationObserver(sync).observe(right, { attributes: true, attributeFilter: ['class'] });
    sync();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
