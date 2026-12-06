/* ---------------------------------------------------------------------------
   Cookie consent.

   🔴 CONSENT FIRST, NOT CONSENT-SHAPED.

   The common pattern - load the tracker, show a banner, honour the answer next
   time - is not consent under UK PECR and the GDPR. The tracking has already
   happened by the time the person is asked, and "Decline" only applies from the
   second page view. This file therefore loads NOTHING until the visitor says
   yes, which is why pixel.js is started from here rather than from a script tag.

   Declining is as easy as accepting, in one click, because a banner where
   "reject" is three menus deep is the other way this goes wrong.

   None of this applies to the Hush extension itself, which does no tracking at
   all and never has. This is about the website.
--------------------------------------------------------------------------- */
(function () {
  var KEY = 'hush-consent';          /* "granted" | "denied" */
  var listeners = [];

  function stored() {
    /*
     * localStorage throws outright in some privacy modes rather than simply
     * being empty. A tracker that cannot remember a choice is a nuisance; a
     * site that white-screens because it could not read one is a broken site.
     */
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function remember(value) {
    try { localStorage.setItem(KEY, value); } catch (e) { /* ask again later */ }
  }

  window.hushConsent = {
    granted: function () { return stored() === 'granted'; },
    /* Called by pixel.js so it can start the moment consent arrives, rather
       than only on the next page load. */
    onGrant: function (fn) {
      if (stored() === 'granted') { fn(); return; }
      listeners.push(fn);
    },
    /* The footer link, so a decision can be changed - withdrawing consent has
       to be as available as giving it. */
    reopen: function () { show(true); }
  };

  function grant() {
    remember('granted');
    hide();
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](); } catch (e) { /* never break the page */ }
    }
    listeners = [];
  }

  function deny() {
    remember('denied');
    hide();
    /*
     * 🔴 Nothing to tear down, because nothing was ever started. If the pixel
     * had been loaded first, this branch would have to delete cookies that had
     * already been set and identifiers already sent - which it cannot do,
     * because they are on Meta's servers by then.
     */
  }

  var el = null;

  function hide() { if (el) { el.parentNode.removeChild(el); el = null; } }

  function show(force) {
    if (el) return;
    if (!force && stored()) return;      /* already answered */

    el = document.createElement('div');
    el.className = 'consent';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Cookie choices');
    el.innerHTML =
      '<p>This site would like to use Meta’s advertising cookies, to see ' +
      'which adverts lead to downloads. Nothing is loaded unless you agree, ' +
      'and Hush itself never tracks you. ' +
      '<a href="privacy.html">Privacy notice</a>.</p>' +
      '<div class="consent-btns">' +
      '<button type="button" id="consentNo" class="consent-no">Decline</button>' +
      '<button type="button" id="consentYes" class="consent-yes">Accept</button>' +
      '</div>';
    document.body.appendChild(el);
    document.getElementById('consentYes').onclick = grant;
    document.getElementById('consentNo').onclick = deny;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { show(false); });
  } else {
    show(false);
  }
})();
