'use strict';
// Glue for the native gap-cells slide. Adapted from the "Local formula" part of
// the online presentation's presentation.js (see sources/README.md); the rest of
// that script drives slides this deck does not include.
(() => {
  const root = document.getElementById('gapCells');
  if (!root || !window.PlankWidgets || !window.PlankGapEquations) return;
  const gapStory = new window.PlankWidgets.GapCellStory(root);
  window.plankGapStory = gapStory;

  // Replace the generic row headings with the one-variable "Local formula" view.
  root.querySelector('.gap-symbolic-equation')?.remove();
  root.querySelector('.gap-input-key')?.remove();
  root.querySelector('.gap-equation-heading').innerHTML =
    '<span>Local formula</span><span>% of triangle covered</span>';
  const intro = document.getElementById('gapFormulaIntroduction');
  if (intro) { gapStory.live.after(intro.content); intro.remove(); }
  for (const row of gapStory.rows) {
    row.sliceExpression = document.createElement('span');
    row.sliceExpression.className = 'gap-slice-expression';
    row.button.insertBefore(row.sliceExpression, row.output.closest('.gap-result'));
  }

  // Break long polynomial sums at term boundaries, measuring the rendered MathML.
  let formulaFitFrame = null;
  const fitGapFormulas = () => {
    if (formulaFitFrame !== null) return;
    formulaFitFrame = requestAnimationFrame(() => {
      formulaFitFrame = null;
      const rows = gapStory.rows.filter(row => row.button.getBoundingClientRect().width > 0);
      for (const row of rows) {
        const i = gapStory.rows.indexOf(row);
        row.sliceExpression.innerHTML = window.PlankGapEquations.sliceFormulaMath(gapStory.formulas[i], i);
        row.button.classList.toggle('has-stacked-formula', gapStory.formulas[i].denominator.length > 1);
      }
      for (const terms of [3, 2, 1]) {
        const overflowing = rows.filter(row => {
          const value = row.sliceExpression.querySelector('.gap-slice-value');
          // deck: the value shares the row with the percentage, so it must fit the formula column
          const right = row.sliceExpression.getBoundingClientRect().right;
          return (value || row.sliceExpression.querySelector('math')).getBoundingClientRect().right > right + .5;
        });
        if (!overflowing.length) break;
        for (const row of overflowing) {
          const i = gapStory.rows.indexOf(row);
          row.sliceExpression.innerHTML = window.PlankGapEquations.sliceFormulaMath(gapStory.formulas[i], i, terms);
          row.button.classList.add('has-stacked-formula');
        }
      }
    });
  };
  new ResizeObserver(fitGapFormulas).observe(gapStory.live.parentElement);
  gapStory.onSliceUpdate = fitGapFormulas;

  const fullFormulaLink = document.getElementById('gapFullFormulaLink');
  if (fullFormulaLink && typeof gapStory.showFormulas === 'function') {
    fullFormulaLink.addEventListener('click', () => gapStory.showFormulas(true, fullFormulaLink, true));
    gapStory.infoButtons?.push(fullFormulaLink);
  }
  gapStory.update();

  // The slide may be hidden when this runs; redraw when reveal.js shows it.
  const refresh = () => { gapStory.diagram.render(); fitGapFormulas(); };
  window.addEventListener('load', () => {
    if (!window.Reveal || !Reveal.on) return;
    Reveal.on('ready', refresh);
    Reveal.on('slidechanged', event => {
      if (event.currentSlide && event.currentSlide.contains(root)) requestAnimationFrame(refresh);
    });
  });
})();
