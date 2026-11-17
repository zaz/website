// Drawers: content that slides open inside a slide instead of fading into a reserved gap.
//
// Markup (in Org, around a block), as a direct child of the slide:
//   #+reveal_html: <div class="fragment drawer"><div class="drawer-inner">
//   ...
//   #+reveal_html: </div></div>
// on a slide whose container class includes "drawer-slide".
// Add the class "drawer-up" to a drawer that sits above what it belongs to: its last line then comes out first.
//
// Nothing changes size. The slide is always laid out with every drawer open, so reveal.js centres it where it
// will sit in the end, and a closed drawer is made by moving things, with transforms only:
//   - every direct child of the slide is moved by --drawer-y: up by the heights of the closed drawers above it,
//     and down by half of all that is closed, which keeps what is showing centred;
//   - a drawer is a clipping window of its full height. It and its contents (.drawer-inner) are moved against
//     each other by --drawer-closed (the drawer's height when closed, 0 when open), so the contents sit outside
//     the window when it is closed. A drawer's contents stay with what is above them and are uncovered from the
//     first line down; a drawer-up's contents stay with what is below them and come out last line first.
// This script only writes those two numbers; styles/presentation.css turns them into transforms that all run for
// the same time on the same curve, so the pieces are in step at every frame.
//
// (Until 16 Nov 2026 a drawer grew by a transition of grid-template-rows from 0fr to 1fr while a transform
// re-centred the slide. Firefox makes such a grid taller than its row while the fraction is below one, by up to
// a quarter of the open height, which opened a band of slide colour beside the drawer mid-way; and the browser
// moved the transforms between the frames in which it laid the drawer out again, so the boxes jittered.)
(() => {
  const slides = () => [...document.querySelectorAll('.reveal .slides section.drawer-slide')];
  const px = value => (Math.abs(value) < 0.001 ? 0 : +value.toFixed(3)) + 'px';

  const update = animate => {
    const height = Reveal.getConfig().height;
    slides().forEach(slide => {
      const kids = [...slide.children].filter(c => !c.matches('aside'));
      const drawers = kids.filter(c => c.matches('.drawer'));
      const full = new Map(drawers.map(d => [d, parseFloat(getComputedStyle(d).height)]));
      // Not laid out (reveal.js does not display slides far from the current one): keep what is there.
      if (slide.offsetParent === null || [...full.values()].some(Number.isNaN)) return;
      // Layout positions, which transforms do not move.
      const all = Math.max(0, ...kids.filter(c => c.offsetParent !== null).map(c => c.offsetTop + c.offsetHeight + parseFloat(getComputedStyle(c).marginBottom || 0)));
      const closed = d => (d.classList.contains('visible') ? 0 : full.get(d));
      const open = all - drawers.reduce((a, d) => a + closed(d), 0);
      let y = Math.max((Math.min(all, height) - open) / 2, 0);
      const values = [];
      kids.forEach(c => {
        values.push([c, '--drawer-y', px(y)]);
        if (full.has(c)) { values.push([c, '--drawer-closed', px(closed(c))]); y -= closed(c); }
      });
      const changed = values.filter(([c, name, value]) => c.style.getPropertyValue(name) !== value);
      if (!changed.length) return;
      // Only a fragment step is animated. Anything else (arriving on the slide, the first layout) is put in place at once.
      if (!animate) slide.classList.add('drawer-still');
      changed.forEach(([c, name, value]) => c.style.setProperty(name, value));
      if (!animate) { void slide.offsetHeight; getComputedStyle(kids[0]).transform; slide.classList.remove('drawer-still'); }
    });
  };

  const start = () => {
    ['ready', 'resize', 'slidechanged', 'pdf-ready'].forEach(e => Reveal.on(e, () => update(false)));
    ['fragmentshown', 'fragmenthidden'].forEach(e => Reveal.on(e, () => update(true)));
    update(false);
    window.addEventListener('load', () => update(false));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => update(false));
  };
  const boot = () => { if (Reveal.isReady()) start(); else Reveal.on('ready', start); };
  if (window.Reveal) boot(); else window.addEventListener('load', boot);
})();
