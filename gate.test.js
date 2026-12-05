/*
 * The email gate on install.html, tested against a stub DOM.
 *
 *     node test/gate.test.js
 *
 * 🔴 What is actually being tested is the FAILURE path.
 *
 * The happy path is obvious and will be noticed within a day of going live.
 * The one that matters is ConvertKit being slow, blocked by an ad blocker, or
 * down: in every one of those the download must still happen. A gate that
 * quietly stops releasing the file when a third party has a bad afternoon
 * loses customers who never report it - they conclude the product is broken
 * and leave, and the only visible symptom is that the numbers sag.
 *
 * The script under test is extracted from install.html rather than copied, so
 * this cannot pass against a version of the code the page no longer has.
 */
var fs = require('fs');
var path = require('path');

var ROOT = path.dirname(__dirname);
var html = fs.readFileSync(path.join(ROOT, 'install.html'), 'utf8');

var pass = 0, fail = 0;
function check(name, ok, detail) {
    if (ok) { pass++; console.log('  ok   ' + name); }
    else { fail++; console.log('  FAIL ' + name + (detail ? '  -> ' + detail : '')); }
}

/* ---- pull the gate out of the page ------------------------------------ */
var marker = '  var form = document.getElementById(\'dlGate\');';
var from = html.indexOf(marker);
if (from < 0) {
    console.log('  FAIL could not find the gate script in install.html');
    process.exit(1);
}
var open = html.lastIndexOf('(function () {', from);
var close = html.indexOf('})();', from) + '})();'.length;
var source = html.slice(open, close);

/* ---- the smallest DOM that can run it --------------------------------- */
/*
 * 🔴 The button and the confirmation start HIDDEN, as they do in the markup.
 *
 * The first version of this stub started everything visible, so the central
 * assertion - that a blocked ConvertKit still releases the download - passed
 * without release() ever running. A stub that begins in the state you are
 * trying to prove proves nothing.
 */
function makeEl(id) {
    return {
        id: id, value: '', textContent: '',
        hidden: (id === 'dlBtn' || id === 'dlReady'),
        clicks: 0,
        _attrs: { href: id === 'dlBtn' ? 'downloads/Hush-1.0.0.zxp' : null },
        focus: function () {},
        click: function () { this.clicks++; },
        getAttribute: function (k) { return this._attrs[k]; },
        addEventListener: function (ev, fn) { this['on' + ev] = fn; }
    };
}

function run(opts) {
    var els = {
        dlGate: makeEl('dlGate'), dlEmail: makeEl('dlEmail'),
        dlErr: makeEl('dlErr'), dlBtn: makeEl('dlBtn'), dlReady: makeEl('dlReady')
    };
    var timers = [];
    var fetched = 0;
    var tracked = [];

    var sandbox = {
        document: { getElementById: function (id) { return els[id] || null; } },
        setTimeout: function (fn, ms) { timers.push({ fn: fn, ms: ms }); },
        hushTrack: function (e) { tracked.push(e); },
        CONVERTKIT: opts.configured
            ? { formId: '123456', apiKey: 'pk_test' }
            : { formId: 'CONVERTKIT-FORM-ID-HERE', apiKey: 'CONVERTKIT-PUBLIC-KEY-HERE' },
        fetch: opts.noFetch ? undefined : function () {
            fetched++;
            if (opts.fetchMode === 'reject') return Promise.reject(new Error('blocked'));
            if (opts.fetchMode === 'hang') return new Promise(function () {});
            return Promise.resolve({ ok: true });
        }
    };
    sandbox.window = sandbox;

    var fn = new Function('window', 'document', 'setTimeout', 'fetch', 'CONVERTKIT',
                          'with (window) { ' + source + ' }');
    fn(sandbox, sandbox.document, sandbox.setTimeout, sandbox.fetch, sandbox.CONVERTKIT);

    els.dlEmail.value = opts.email;
    els.dlGate.onsubmit({ preventDefault: function () {} });

    return {
        els: els, tracked: tracked, fetched: fetched,
        fireTimers: function () { timers.forEach(function (t) { t.fn(); }); },
        timerDelays: timers.map(function (t) { return t.ms; })
    };
}

console.log('\nthe email gate');

/* A typo must not cost somebody the download, but it must not be sent either. */
var bad = run({ email: 'not-an-email', configured: true });
check('a malformed address is refused', /does not look like/.test(bad.els.dlErr.textContent));
check('and nothing is sent', bad.fetched === 0);
check('and the file stays behind the gate', bad.els.dlBtn.hidden === true);

/*
 * 🔴 ConvertKit refusing, erroring or being blocked by an extension releases
 * the download anyway. This is the whole point of the gate's design.
 */
/* Several turns, because the release runs off a rejected promise's catch -
   one microtask is not always enough to have reached it. */
function settle() {
    return Promise.resolve().then().then().then().then();
}

var blocked = run({ email: 'ray@studio.com', configured: true, fetchMode: 'reject' });
settle().then(function () {
    check('a blocked ConvertKit still releases the download',
          blocked.els.dlBtn.hidden === false);
    check('and the form gets out of the way', blocked.els.dlGate.hidden === true);
    check('and the file is actually started, not just offered',
          blocked.els.dlBtn.clicks === 1);
    check('the lead is still counted', blocked.tracked.indexOf('Lead') >= 0);

    /*
     * 🔴 And one that never answers at all - the case a try/catch does not
     * cover, because nothing throws. Without the timer the visitor waits
     * forever on a spinner-less page having already given their address.
     */
    var hung = run({ email: 'ray@studio.com', configured: true, fetchMode: 'hang' });
    check('a hanging request leaves the file locked until the timer',
          hung.els.dlBtn.hidden === true);
    check('and two seconds is the longest anyone waits',
          hung.timerDelays.indexOf(2000) >= 0, hung.timerDelays.join(','));
    hung.fireTimers();
    check('the timer releases it', hung.els.dlBtn.hidden === false);
    check('and releasing twice does not download twice',
          hung.els.dlBtn.clicks === 1, 'clicks=' + hung.els.dlBtn.clicks);

    /*
     * Unconfigured is the state the file ships in. It must behave like a
     * normal download page, not like a broken one.
     */
    var unset = run({ email: 'ray@studio.com', configured: false });
    check('with no ConvertKit ids, nothing is sent', unset.fetched === 0);
    check('and the download still works', unset.els.dlBtn.hidden === false);

    /* An old browser with no fetch is still somebody's browser. */
    var nofetch = run({ email: 'ray@studio.com', configured: true, noFetch: true });
    check('no fetch in the browser still releases the download',
          nofetch.els.dlBtn.hidden === false);

    console.log('\n' + pass + ' passed, ' + fail + ' failed\n');
    process.exit(fail ? 1 : 0);
});
