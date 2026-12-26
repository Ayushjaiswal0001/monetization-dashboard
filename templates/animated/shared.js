/* Shared scene helpers for the animated renderer.
 * Follows the claude-animation-skills architecture: a paused GSAP timeline
 * with window.__timelines["main"], deterministic seek, and safe-area layout. */
(function () {
  function stage(spec) {
    var root = document.getElementById('root');
    root.style.width = spec.width + 'px';
    root.style.height = spec.height + 'px';
    document.documentElement.style.width = spec.width + 'px';
    document.documentElement.style.height = spec.height + 'px';
    document.body.style.width = spec.width + 'px';
    document.body.style.height = spec.height + 'px';
    root.dataset.width = String(spec.width);
    root.dataset.height = String(spec.height);
    root.dataset.duration = String(spec.duration);
    document.documentElement.style.setProperty('--accent', spec.accent || '#38BDF8');
    document.body.classList.toggle('long', spec.format === 'long');
    var handle = document.getElementById('handle');
    if (handle) handle.textContent = spec.handle || '';
    return root;
  }

  function addCaptions(spec, tl, ease) {
    var wrap = document.getElementById('captions');
    if (!wrap) return;
    (spec.captions || []).forEach(function (c) {
      var el = document.createElement('div');
      el.className = 'cap-item';
      el.textContent = c.text;
      wrap.appendChild(el);
      var start = Math.max(0, c.start);
      var end = Math.min(spec.duration, c.end);
      var inDur = Math.min(0.24, Math.max(0.1, (end - start) * 0.3));
      if (start <= 0.001) {
        tl.set(el, { autoAlpha: 1, y: 0, scale: 1 }, 0);
      } else {
        tl.fromTo(el, { autoAlpha: 0, y: 26, scale: 0.94 },
          { autoAlpha: 1, y: 0, scale: 1, duration: inDur, ease: ease || 'power3.out' }, start);
      }
      tl.to(el, { autoAlpha: 0, y: -18, duration: Math.min(0.14, inDur), ease: 'power1.in' },
        Math.max(start + inDur, end - Math.min(0.14, inDur)));
    });
  }

  function finish(spec, tl) {
    tl.set({}, {}, spec.duration);
    window.__timelines = window.__timelines || {};
    window.__timelines.main = tl;
    window.__seek = function (t) {
      tl.time(Math.max(0, Math.min(spec.duration, Number(t) || 0)), false);
    };
    document.documentElement.dataset.ready = '1';
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.Anim = { stage: stage, addCaptions: addCaptions, finish: finish, esc: esc };
})();
