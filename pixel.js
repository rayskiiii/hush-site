/* ---------------------------------------------------------------------------
   Meta Pixel, in one file, loaded by every page.

   PIXEL-ID-HERE is the only thing to edit. One id in one place, because a
   tracking id pasted into six pages is a tracking id that is wrong on two of
   them - and the pages it is missing from are invisible: nothing breaks, the
   numbers are just quietly short, and you tune ad spend against them.

   🔴 Leave it as the placeholder and this file does NOTHING. No pixel loads,
   no requests go out, and the site behaves exactly as it did before. That is
   deliberate: a half-configured tracker that fires against an empty id costs
   real money in misattributed ads.
--------------------------------------------------------------------------- */
(function () {
  /* Dataset "Hush website", owned by the Lake Media Ltd business portfolio
     (1638589523267059) and connected to ad account 1430531265819870. Meta now
     calls this a Dataset ID in Events Manager; it is the same number fbq has
     always wanted. */
  var PIXEL_ID = '1488329672660916';

  window.hushTrack = function () {};          /* a no-op until proven otherwise */

  if (!PIXEL_ID || PIXEL_ID === 'PIXEL-ID-HERE') return;

  /*
   * 🔴 Nothing below runs until the visitor has agreed.
   *
   * consent.js calls this back - immediately if they have already said yes,
   * on the click if they say yes now, never if they decline. Loading the
   * pixel first and "honouring the answer next time" is the usual shape of
   * this, and it is not consent: the identifiers have already gone to Meta by
   * the time anyone is asked, and Decline cannot call them back.
   */
  if (!window.hushConsent) return;             /* consent.js missing: stay off */
  window.hushConsent.onGrant(start);

  function start() {
  /* Meta's standard loader, unmodified. */
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v;
    s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

  fbq('init', PIXEL_ID);
  fbq('track', 'PageView');

  /*
   * Everything else on the site calls hushTrack(), never fbq() directly, so
   * one missing id or one blocked script cannot throw inside a click handler
   * and take the download button down with it. The tracking is the optional
   * part; the button is not.
   */
  window.hushTrack = function (event, params) {
    try {
      if (window.fbq) fbq('track', event, params || {});
    } catch (e) { /* never let a tracker break the page */ }
  };
  }
})();
