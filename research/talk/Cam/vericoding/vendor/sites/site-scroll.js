'use strict';
// Deck glue (not part of either website): lets "next" presses move around a website slide.
// A slide whose page is a background iframe may contain empty fragments such as
//   <span class="fragment" data-site-scroll="#pr-footer" data-site-scroll-at="0.3"></span>
//   <span class="fragment" data-site-scroll="#services-body h2" data-site-scroll-at="0.4" data-site-zoom="2.6"></span>
// When a fragment is shown, the page scrolls so that the element matching the selector sits
// at that fraction of the page's viewport height (0 = top, 1 = bottom): its top edge, or its
// centre when zooming. data-site-zoom also magnifies the page about the element's centre.
// data-site-scroll-edge="bottom" uses the element's bottom edge instead of its top, and
// data-site-scroll-under="#header" places that edge just below a sticky header, so
//   <span class="fragment" data-site-scroll="#p" data-site-scroll-edge="bottom" data-site-scroll-under="#pr-header"></span>
// scrolls until #p has just disappeared under the header.
// Stepping back returns to the previous target, or to the unzoomed top of the page.
//
// A fragment can also stand an image in for one of the page's own until it is shown:
//   <span class="fragment" data-site-swap=".hero__image img" data-site-swap-src="./img/old.jpg"></span>
// Until that fragment is shown, the stand-in is drawn over the matching element, in exactly its
// box, and the element itself is hidden; showing the fragment cross-fades to the page's own
// image. Nothing else in the page's layout changes.
(() => {
  const frameOf = slide => {
    const bg = slide && window.Reveal && Reveal.getSlideBackground(slide);
    return bg ? bg.querySelector('iframe') : null;
  };
  // Position in the page's own layout, unaffected by any zoom transform or scrolling.
  const pagePos = el => {
    let x = 0, y = 0;
    for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  const scrollSlide = slide => {
    const frame = frameOf(slide);
    if (!frame) return;
    let win, doc;
    try { win = frame.contentWindow; doc = win.document; } catch (e) { return; }
    if (!doc || !doc.body) return;
    const body = doc.body, root = doc.documentElement;
    const shown = [...slide.querySelectorAll('.fragment.visible[data-site-scroll]')].pop();
    const el = shown && doc.querySelector(shown.dataset.siteScroll);
    const zoom = el ? parseFloat(shown.dataset.siteZoom || '1') : 1;
    const at = el ? parseFloat(shown.dataset.siteScrollAt || '0') : 0;
    body.style.transition = 'transform 0.9s ease';
    let top = 0;
    if (el) {
      const p = pagePos(el);
      if (zoom !== 1) {
        const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
        root.style.overflowX = 'hidden';
        body.style.transformOrigin = cx + 'px ' + cy + 'px';
        body.style.transform = 'scale(' + zoom + ')';
        top = cy - win.innerHeight * at;       // the centre stays put under the zoom
      } else {
        const under = shown.dataset.siteScrollUnder && doc.querySelector(shown.dataset.siteScrollUnder);
        const edge = shown.dataset.siteScrollEdge === 'bottom' ? p.y + p.h : p.y;
        top = edge - win.innerHeight * at - (under ? under.offsetHeight : 0);
      }
    }
    if (zoom === 1) { body.style.transform = ''; root.style.overflowX = ''; }
    win.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };
  const swapSlide = slide => {
    const frame = frameOf(slide);
    if (!frame) return;
    let win, doc;
    try { win = frame.contentWindow; doc = win.document; } catch (e) { return; }
    if (!doc || !doc.body) return;
    if (!frame.dataset.siteSwapWatching) {          // keep up with late loads and resizes
      frame.dataset.siteSwapWatching = '1';
      frame.addEventListener('load', () => swapSlide(slide));
    }
    if (!win.__siteSwapResize) { win.__siteSwapResize = true; win.addEventListener('resize', () => swapSlide(slide)); }
    slide.querySelectorAll('.fragment[data-site-swap]').forEach((fragment, n) => {
      const el = doc.querySelector(fragment.dataset.siteSwap);
      if (!el || !el.offsetParent) return;
      const id = 'deck-site-swap-' + n;
      let standIn = doc.getElementById(id);
      if (!standIn) {
        standIn = doc.createElement('img');
        standIn.id = id;
        standIn.alt = '';
        standIn.src = new URL(fragment.dataset.siteSwapSrc, location.href).href;
        Object.assign(standIn.style, { position: 'absolute', objectFit: 'contain', pointerEvents: 'none', margin: '0', maxWidth: 'none', maxHeight: 'none' });
        el.offsetParent.appendChild(standIn);
        el.style.opacity = '0';                     // start swapped, without a fade
        standIn.style.opacity = '1';
        void standIn.offsetWidth;
        el.style.transition = standIn.style.transition = 'opacity 0.9s ease';
      }
      // The element's box as drawn (including any CSS transform on it), relative to its offset parent.
      const r = el.getBoundingClientRect(), parent = el.offsetParent, pr = parent.getBoundingClientRect();
      Object.assign(standIn.style, {
        left: (r.left - pr.left - parent.clientLeft) + 'px', top: (r.top - pr.top - parent.clientTop) + 'px',
        width: r.width + 'px', height: r.height + 'px',
      });
      const shown = fragment.classList.contains('visible');
      el.style.opacity = shown ? '1' : '0';
      standIn.style.opacity = shown ? '0' : '1';
    });
  };
  window.addEventListener('load', () => {
    if (!window.Reveal || !Reveal.on) return;
    const current = () => scrollSlide(Reveal.getCurrentSlide());
    const swaps = () => document.querySelectorAll('.reveal .slides section').forEach(slide => {
      if (!slide.querySelector('section') && slide.querySelector('.fragment[data-site-swap]')) swapSlide(slide);
    });
    Reveal.on('fragmentshown', () => { current(); swaps(); });
    Reveal.on('fragmenthidden', () => { current(); swaps(); });
    Reveal.on('slidechanged', () => { setTimeout(current, 50); swaps(); setTimeout(swaps, 600); });
    Reveal.on('ready', swaps);
    swaps(); setTimeout(swaps, 800); setTimeout(swaps, 2500);
  });
})();

// The embedded pages are laid out 2560 px wide whatever the screen, and scaled to fit (see presentation.css).
(() => {
  const fit = () => document.documentElement.style.setProperty('--site-scale', (window.innerWidth / 2560).toFixed(4));
  fit();
  window.addEventListener('resize', fit);
})();
