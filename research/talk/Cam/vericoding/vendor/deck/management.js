// The Management title slide: on its second press the word "Management" at the foot of the ladder moves up
// and grows until it sits in the middle of the slide, at the size and colour of a slide title.
// The move is one transform, computed from where the two elements are laid out; stepping back undoes it.
(() => {
  const boot = () => document.querySelectorAll('section.mgmt-slide').forEach(slide => {
    const step = slide.querySelector('.mgmt-step[data-step="title"]');
    const word = slide.querySelector('.mgmt-ladder .mgmt'), title = slide.querySelector('h2, h3');
    if (!step || !word || !title) return;
    const centre = el => { let x = el.offsetWidth / 2, y = el.offsetHeight / 2; for (let e = el; e && e !== slide; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; };
    const sync = () => {
      if (!step.classList.contains('visible')) { word.style.transform = ''; word.style.color = ''; return; }
      // The word ends in the middle of the slide (not where the title sits), at the title's size and colour.
      const [wx, wy] = centre(word);
      const tx = slide.offsetWidth / 2, ty = Reveal.getConfig().height / 2 - slide.offsetTop;
      const k = parseFloat(getComputedStyle(title).fontSize) / parseFloat(getComputedStyle(word).fontSize);
      word.style.transform = `translate(${(tx - wx).toFixed(1)}px, ${(ty - wy).toFixed(1)}px) scale(${k.toFixed(4)})`;
      word.style.color = getComputedStyle(title).color;
    };
    new MutationObserver(sync).observe(step, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('load', sync);
    sync();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
