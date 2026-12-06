/*
 * Every link on the site goes somewhere.
 *
 *     node test/links.test.js
 *
 * 🔴 Written because of a dead one that nobody noticed.
 *
 * The nav had a "Watch" link pointing at a section further down the page. The
 * video was later moved into the hero and that section removed — so the link
 * stayed, looked completely normal, and scrolled nowhere. Nothing errors, no
 * console warning, no 404: the page simply does not move, and the visitor
 * concludes the site is broken.
 *
 * That class of break is invisible to every other kind of testing, which is
 * why it gets its own file: anchors are checked against the ids that actually
 * exist, and page links against the files that actually exist.
 */
var fs = require('fs');
var path = require('path');

var ROOT = path.dirname(__dirname);
var pass = 0, fail = 0;

function check(name, ok, detail) {
    if (ok) { pass++; console.log('  ok   ' + name); }
    else { fail++; console.log('  FAIL ' + name + (detail ? '  -> ' + detail : '')); }
}

var pages = fs.readdirSync(ROOT).filter(function (f) { return /\.html$/.test(f); });

console.log('\ninternal links');

pages.forEach(function (page) {
    var src = fs.readFileSync(path.join(ROOT, page), 'utf8');

    /* Ignore anything inside a comment: removed markup is often left there
       deliberately as a record, and it is not a link. */
    var live = src.replace(/<!--[\s\S]*?-->/g, '');

    var ids = {};
    (live.match(/id="([^"]+)"/g) || []).forEach(function (m) {
        ids[m.slice(4, -1)] = true;
    });

    var broken = [];
    var hrefs = live.match(/href="([^"]+)"/g) || [];

    hrefs.forEach(function (h) {
        var target = h.slice(6, -1);

        if (target.charAt(0) === '#') {
            if (target === '#') return;                 /* a JS-driven button */
            if (!ids[target.slice(1)]) broken.push(target);
            return;
        }

        /* Same-site page links, with or without an anchor on the end. */
        if (/^(https?:|mailto:|tel:)/.test(target)) return;
        var file = target.split('#')[0];
        if (!file) return;
        if (!fs.existsSync(path.join(ROOT, file))) broken.push(target);
    });

    check(page + ' has no dead links' + (broken.length ? ' -> ' + broken.join(', ') : ''),
          broken.length === 0);
});

/*
 * 🔴 And the specific one, named, so that removing the hero video without
 * moving the id cannot quietly reintroduce it.
 */
var index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
check('the Watch link still has something to scroll to',
      /href="#watch"/.test(index) && /id="watch"/.test(index));

/*
 * 🔴 The download button's hardcoded fallback.
 *
 * version.json rewrites that href on load, so a stale filename here is
 * invisible right up until the fetch fails - and then the one button the page
 * exists for returns a 404. It is checked against version.json AND against
 * the file actually sitting in downloads/.
 */
var declared = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
var install = fs.readFileSync(path.join(ROOT, 'install.html'), 'utf8');
var fallback = /href="(downloads\/Hush-[^"]+\.zxp)"/.exec(install);

check('the download fallback names the published version',
      !!fallback && fallback[1] === 'downloads/Hush-' + declared + '.zxp',
      fallback ? fallback[1] + ' vs version.json ' + declared : 'no fallback href');
check('and that file is actually in downloads/',
      !!fallback && fs.existsSync(path.join(ROOT, fallback[1])),
      fallback ? fallback[1] : '');

/*
 * 🔴 Anchors have to clear the sticky nav.
 *
 * The nav is fixed to the top and 62px tall. An anchor scrolled to the top of
 * the window therefore lands behind it, with its first lines hidden — which
 * looks like a broken link rather than a layout detail. Every in-page target
 * on the home page needs scroll-margin-top, and the value has to be at least
 * the nav's own height.
 */
var navHeight = /nav \.wrap \{[^}]*height: (\d+)px/.exec(index);
var margin = /scroll-margin-top: (\d+)px/.exec(index);
check('in-page targets clear the sticky nav',
      !!navHeight && !!margin && parseInt(margin[1], 10) >= parseInt(navHeight[1], 10),
      (margin ? margin[1] : 'none') + ' against nav ' + (navHeight ? navHeight[1] : '?'));

var targeted = margin ? /([^{]+)\{ scroll-margin-top/.exec(index)[1] : '';
['#how', '#watch', '#try', '#faq'].forEach(function (id) {
    check('  ' + id + ' is among them', targeted.indexOf(id) >= 0);
});

/*
 * 🔴 Where somebody PAYS and which store the panel ASKS about their key have
 * to be the same store.
 *
 * index.html's BUY link decides the first; licence.json decides the second.
 * Change one without the other and a customer buys from Polar, pastes a
 * perfectly good key, and is told it does not exist - after being charged.
 * There is no per-customer rollback, so this is checked rather than
 * remembered.
 */
/* The line that actually decides, not the constants declared beside it:
   both stores' URLs are present on purpose so the switch is one word. */
var buy = /var STORE = (\w+);/.exec(index);
if (buy) {
    var which = new RegExp('var ' + buy[1] + " = '([^']+)'").exec(index);
    buy = which || null;
}
if (!buy) buy = /monthly: '([^']+)'/.exec(index);
var store = JSON.parse(fs.readFileSync(path.join(ROOT, 'licence.json'), 'utf8'));
var buyHost = buy ? (buy[1].indexOf('polar.sh') >= 0 ? 'polar' : 'lemonsqueezy') : '?';
var keyHost = /polar\.sh/.test(store.activate || '') ? 'polar' : 'lemonsqueezy';

check('the checkout and the licence server are the same store',
      buyHost === keyHost,
      'buy -> ' + buyHost + ', licence.json -> ' + keyHost);

console.log('\n' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
