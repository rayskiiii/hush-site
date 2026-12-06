/*
 * Cookie consent, tested against a stub browser.
 *
 *     node test/consent.test.js
 *
 * 🔴 The thing under test is ORDER, not appearance.
 *
 * The usual way this is got wrong looks identical from the outside: load the
 * tracker, show a banner, honour the answer next time. The banner is there,
 * the buttons work, and it is still not consent — the identifiers reached Meta
 * before anyone was asked, and "Decline" cannot call them back.
 *
 * So these tests assert that nothing is fetched until a yes exists, that a no
 * fetches nothing ever, and that a yes starts it without needing a reload.
 */
var fs = require('fs');
var path = require('path');

var ROOT = path.dirname(__dirname);
var consentSrc = fs.readFileSync(path.join(ROOT, 'consent.js'), 'utf8');
var pixelSrc = fs.readFileSync(path.join(ROOT, 'pixel.js'), 'utf8');

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log('  ok   ' + name); }
    else { fail++; console.log('  FAIL ' + name + (detail ? '  -> ' + detail : '')); }
}

/* ---- the smallest browser that can run both files --------------------- */
function browser(opts) {
    opts = opts || {};
    var store = {};
    if (opts.saved) store['hush-consent'] = opts.saved;

    var scripts = [];          /* every <script src> the page ends up fetching */
    var els = {};
    var body = { children: [] };

    function makeEl(tag) {
        return {
            tag: tag, className: '', _html: '', style: {},
            parentNode: null,
            setAttribute: function () {},
            addEventListener: function (ev, fn) { this['on' + ev] = fn; },
            appendChild: function (c) { c.parentNode = this; },
            removeChild: function (c) { c.parentNode = null; body.children = []; },
            get innerHTML() { return this._html; },
            set innerHTML(v) {
                this._html = v;
                /* the banner's two buttons become findable by id */
                els.consentYes = els.consentYes || makeEl('button');
                els.consentNo = els.consentNo || makeEl('button');
            }
        };
    }

    var doc = {
        readyState: 'complete',
        body: {
            appendChild: function (c) { body.children.push(c); c.parentNode = doc.body; },
            removeChild: function (c) {
                body.children = body.children.filter(function (x) { return x !== c; });
            }
        },
        getElementById: function (id) { return els[id] || null; },
        createElement: makeEl,
        getElementsByTagName: function () {
            return [{ parentNode: { insertBefore: function (node) { scripts.push(node.src); } } }];
        },
        addEventListener: function () {}
    };

    var win = {
        document: doc,
        localStorage: {
            getItem: function (k) {
                if (opts.throws) throw new Error('blocked');
                return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
            },
            setItem: function (k, v) { if (opts.throws) throw new Error('blocked'); store[k] = v; }
        }
    };
    win.window = win;

    function run(src) {
        new Function('window', 'document', 'localStorage',
                     'with (window) { ' + src + ' }')(win, doc, win.localStorage);
    }

    run(consentSrc);
    run(pixelSrc.replace("'PIXEL-ID-HERE'", "'1234567890'"));   /* as if configured */

    return {
        win: win, els: els, store: store, scripts: scripts,
        bannerShown: function () { return body.children.length > 0; }
    };
}

console.log('\nthe consent banner');

/* ---- first visit ------------------------------------------------------- */
var fresh = browser();
check('a first-time visitor is asked', fresh.bannerShown());
check('and NOTHING is fetched before they answer',
      fresh.scripts.length === 0, fresh.scripts.join(','));
check('and hushTrack is a no-op meanwhile',
      typeof fresh.win.hushTrack === 'function' && !fresh.win.fbq);

/* ---- declining --------------------------------------------------------- */
var no = browser();
no.els.consentNo.onclick();
check('declining loads nothing at all', no.scripts.length === 0, no.scripts.join(','));
check('and the refusal is remembered', no.store['hush-consent'] === 'denied');
check('and the banner goes away', !no.bannerShown());

var returningNo = browser({ saved: 'denied' });
check('a visitor who declined is not asked again', !returningNo.bannerShown());
check('and still loads nothing on later visits', returningNo.scripts.length === 0);

/* ---- accepting --------------------------------------------------------- */
var yes = browser();
yes.els.consentYes.onclick();
/*
 * 🔴 Immediately, not on the next page load. Somebody who accepts and then
 * downloads in the same visit is exactly the conversion the pixel exists to
 * measure, and deferring to the next page view loses it.
 */
check('accepting starts the pixel there and then',
      yes.scripts.length === 1 && /fbevents\.js/.test(yes.scripts[0]),
      yes.scripts.join(','));
check('and the consent is remembered', yes.store['hush-consent'] === 'granted');

var returningYes = browser({ saved: 'granted' });
check('a visitor who accepted is not asked again', !returningYes.bannerShown());
check('and the pixel loads straight away', returningYes.scripts.length === 1);

/* ---- the awkward browsers ---------------------------------------------- */
/*
 * 🔴 localStorage THROWS in some privacy modes rather than returning null. A
 * tracker that cannot remember a choice is a nuisance; a site that white-
 * screens because it could not read one is a broken site.
 */
var locked = browser({ throws: true });
check('a browser that forbids storage still renders the page', locked.bannerShown());
check('and errs towards not tracking', locked.scripts.length === 0);

console.log('\n' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
