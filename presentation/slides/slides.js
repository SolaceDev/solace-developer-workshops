// Derive slide number and prev/next links from deck.js (window.DECK_SLIDES).
(function applyDeckOrder() {
  var list = window.DECK_SLIDES;
  if (!list) return;
  var file = decodeURIComponent(location.pathname.split('/').pop());
  var idx = -1;
  for (var i = 0; i < list.length; i++) { if (list[i].file === file) { idx = i; break; } }
  if (idx === -1) return;

  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  document.querySelectorAll('.slide-num').forEach(function (el) {
    el.textContent = pad(idx + 1) + ' / ' + pad(list.length);
  });

  function setLink(cls, target, symbol, label) {
    var a = document.querySelector('.' + cls);
    if (!target) { if (a) a.remove(); return; }
    if (!a) {
      a = document.createElement('a');
      a.className = cls;
      a.textContent = symbol;
      a.title = label;
      document.body.appendChild(a);
    }
    a.setAttribute('href', target.file);
  }
  setLink('nav-prev', list[idx - 1], '‹', 'Previous slide');
  setLink('nav-next', list[idx + 1], '›', 'Next slide');
})();

// Step-animated slides register their advance function here.
// Return true  = a step was revealed (don't navigate).
// Return false = all steps done (allow navigation).
window.advanceStep = null;

function goNext() {
  if (window.advanceStep && window.advanceStep()) return;
  var next = document.querySelector('.nav-next');
  if (next) next.click();
}

function goPrev() {
  var prev = document.querySelector('.nav-prev');
  if (prev) prev.click();
}

document.addEventListener('keydown', function(e) {
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
    e.preventDefault();
    goNext();
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    goPrev();
  }
});

// Click anywhere on the slide to advance / go to next slide
document.addEventListener('click', function(e) {
  if (e.target.closest('a, button')) return;
  goNext();
});
