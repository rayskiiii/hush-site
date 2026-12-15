/* ---------------------------------------------------------------------------
   The moving backdrop: dust drifting up, over two slow waveforms.

   One file, loaded by every page, so the look cannot drift apart between the
   home page and the download page - and so it can be removed everywhere by
   deleting one script tag.

   🔴 It is DECORATION. Nothing here carries meaning, nothing here is
   interactive, and nothing on the page depends on it running. Every exit
   below is silent: a browser that cannot do canvas, a machine that would
   rather not animate, or a thrown error all end with a page that looks
   exactly like it did before this file existed.
--------------------------------------------------------------------------- */
(function () {
  'use strict';

  /*
   * 🔴 Reduced motion is honoured, and it is not a nicety.
   *
   * Drifting particles in the periphery are a known trigger for people with
   * vestibular disorders - nausea and dizziness, from a decoration that says
   * nothing. Anyone who has asked their system for less motion gets a still
   * page, and loses nothing by it.
   *
   * Checked live rather than once: macOS lets this be toggled without a
   * reload, and someone turning it on mid-visit is very likely doing so
   * because something on screen is making them feel unwell.
   */
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function still() { return !!(mq && mq.matches); }

  var cv, ctx, W = 0, H = 0, DPR = 1, raf = null, last = 0, t = 0;
  var motes = [];

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function build() {
    motes = [];
    /*
     * Density from AREA, not a fixed count. A fixed number is sparse on a
     * 27-inch monitor and soup on a phone; the cap stops a very large
     * display turning this into real work.
     */
    var n = Math.max(16, Math.min(Math.round((W * H) / 17000), 120));
    for (var i = 0; i < n; i++) {
      motes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: rnd(0.5, 1.7),
        sp: rnd(6, 20),                       /* px per second, upward */
        sway: rnd(4, 14),
        ph: Math.random() * Math.PI * 2,
        a: rnd(0.12, 0.5),
        lime: Math.random() < 0.14
      });
    }
  }

  function size() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);   /* 3x costs, shows nothing */
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    build();
  }

  /* A signal rather than a tidy sine: two periods beaten together. */
  function wave(yBase, amp, len, phase, alpha, colour) {
    ctx.beginPath();
    for (var x = 0; x <= W; x += 6) {
      var y = yBase +
              Math.sin((x / len) + phase) * amp +
              Math.sin((x / (len * 0.37)) + phase * 1.7) * (amp * 0.38);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = colour;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = window.requestAnimationFrame(frame);

    /*
     * Capped, because a backgrounded tab can hand back a delta of several
     * seconds and every mote would teleport off the top at once.
     */
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;

    ctx.clearRect(0, 0, W, H);

    /*
     * 🔴 Both layers are DIMMER than either would be alone.
     *
     * Two subtle things at their own comfortable opacity do not add up to one
     * subtle thing. The waves sit behind the motes, which is also the right
     * depth cue: dust is near, the signal is far.
     */
    wave(H * 0.30, 24, 160, -t * 0.20, 0.034, '#a3e635');
    wave(H * 0.68, 32, 215,  t * 0.12, 0.028, '#ff2e7e');

    for (var i = 0; i < motes.length; i++) {
      var p = motes[i];
      p.y -= p.sp * dt;
      if (p.y < -20) { p.y = H + 20; p.x = Math.random() * W; }
      var px = p.x + Math.sin(t * 0.5 + p.ph) * p.sway;
      var tw = 0.75 + Math.sin(t * 1.3 + p.ph) * 0.25;   /* slow twinkle */

      ctx.globalAlpha = p.a * tw * 0.82;
      ctx.fillStyle = p.lime ? '#a3e635' : '#e8e8ef';
      ctx.beginPath();
      ctx.arc(px, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function start() {
    if (raf || still()) return;
    last = window.performance ? performance.now() : Date.now();
    raf = window.requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) { window.cancelAnimationFrame(raf); raf = null; }
  }

  function clear() {
    stop();
    try { ctx.clearRect(0, 0, W, H); } catch (e) {}
  }

  function init() {
    if (!window.requestAnimationFrame) return;

    cv = document.createElement('canvas');
    /*
     * 🔴 z-index -1 puts it in the same layer as the page's background
     * gradients, which are a body::before at -1. Both are negative, so every
     * ordinary element paints above them, and the canvas paints above the
     * pseudo-element because it comes later in the box tree. Nothing on any
     * page needed a z-index change to make room for this.
     *
     * pointer-events none so it can never swallow a click on the thing
     * underneath - which, on the download page, is the button the whole site
     * exists for.
     */
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText =
      'position:fixed;inset:0;z-index:-1;pointer-events:none;display:block';
    ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;                       /* no canvas: leave the page alone */

    document.body.appendChild(cv);
    size();

    window.addEventListener('resize', size);

    /* Nothing runs while the tab is in the background. */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });

    /* Toggled mid-visit: obey immediately, in both directions. */
    if (mq) {
      var onChange = function () { still() ? clear() : start(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }

    start();
  }

  try {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  } catch (e) { /* a decoration must never be the reason a page fails */ }
})();
