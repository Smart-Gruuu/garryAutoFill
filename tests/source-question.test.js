const assert = require('assert');
const { loadPage, loadFixture } = require('./harness');
const { profile } = require('./fixtures/profile');

const ICIMS_URL = 'https://careers-frontdoor.icims.com/jobs/4163/software-engineer/candidate?in_iframe=1';
const withProfile = (extra) => Object.assign({}, profile, extra || {});

/** The iCIMS source fixture, optionally with other lists for the two dropdowns. */
function icimsSource(sources, specify) {
  let html = loadFixture('icims-source.html');
  const setup = [sources && `window.__SOURCES = ${JSON.stringify(sources)};`, specify && `window.__SPECIFY = ${JSON.stringify(specify)};`].filter(Boolean).join('');
  if (setup) html = html.replace('<body>', `<body><script>${setup}</script>`);
  return html;
}
const shown = (page, id) => page.document.getElementById(id + '_fakeSelected_icimsDropdown').textContent;

// ---------------------------------------------------------------------------------------- option matching

test('source: a specific source picks the kind of source the site lists', async () => {
  const page = await loadPage({ html: '<!doctype html><body></body>' });
  const pick = (opts, ans, key) => { const i = page.GAF.options.pick(opts, ans, key || 'howDidYouHear'); return i < 0 ? null : opts[i]; };
  const cats = ['Company Website', 'Employee Referral', 'Job Board', 'Social Media', 'Other'];
  assert.strictEqual(pick(cats, 'LinkedIn'), 'Job Board');
  assert.strictEqual(pick(['Company Website', 'Social Media', 'Other'], 'LinkedIn'), 'Social Media');
  assert.strictEqual(pick(['Company Website', 'Internet', 'Newspaper', 'Other'], 'LinkedIn'), 'Internet');
  assert.strictEqual(pick(['Company Website', 'Newspaper', 'Other'], 'LinkedIn'), 'Other', 'a company website is not "a website"');
  assert.strictEqual(pick(cats, 'Indeed'), 'Job Board');
  assert.strictEqual(pick(['Job Board', 'Search Engine (Google, Bing)', 'Other'], 'Google'), 'Search Engine (Google, Bing)');
  assert.strictEqual(pick(cats, 'Referral'), 'Employee Referral');
  assert.strictEqual(pick(cats, 'Company careers page'), 'Company Website');
  assert.strictEqual(pick(['Online Job Posting', 'Employee Referral'], 'LinkedIn'), 'Online Job Posting');
  assert.strictEqual(pick(['Linked In', 'Indeed', 'Other'], 'LinkedIn'), 'Linked In');
  assert.strictEqual(pick(['Indeed', 'LinkedIn Job Posting', 'Other'], 'LinkedIn'), 'LinkedIn Job Posting');
  // Workday's strict pass drills into categories itself, so it must not settle for one
  assert.strictEqual(pick(cats, 'LinkedIn', 'howDidYouHear:strict'), null);
  // the follow-up names the source itself
  assert.strictEqual(pick(['Indeed', 'Glassdoor', 'LinkedIn.com', 'Other'], 'LinkedIn', 'howDidYouHearDetail'), 'LinkedIn.com');
  assert.strictEqual(pick(['Facebook', 'Instagram', 'Other'], 'LinkedIn', 'howDidYouHearDetail'), 'Other');
  assert.strictEqual(pick(['Facebook', 'Instagram'], 'LinkedIn', 'howDidYouHearDetail'), null);
});

// ---------------------------------------------------------------------------------------- iCIMS

test('source (iCIMS): "How did you hear about us?" -> Job Board, "Please specify further" -> LinkedIn', async () => {
  const page = await loadPage({ html: icimsSource(), url: ICIMS_URL });
  assert.strictEqual(page.GAF.engine.detectAdapter().id, 'icims');
  const s = await page.fill();
  assert.strictEqual(shown(page, 'rcf3048'), 'Job Board', JSON.stringify(s.attention));
  assert.strictEqual(shown(page, 'rcf3049'), 'LinkedIn', JSON.stringify(s.attention));
  const native = page.document.getElementById('rcf3049');
  assert.strictEqual(native.options[native.selectedIndex].textContent, 'LinkedIn');
  assert.strictEqual(s.counts.failed, 0, JSON.stringify(s.attention));
  assert.strictEqual(page.window.__submitClicks, 0);
  assert.strictEqual(page.$$('.dropdown-container:not(.dropdown-invisible)').length, 0, 'both dropdowns closed');
});

test('source (iCIMS): a list without "Job Board" falls back to Social Media, then LinkedIn', async () => {
  const page = await loadPage({ html: icimsSource(['Company Website', 'Employee Referral', 'Social Media', 'Other']), url: ICIMS_URL });
  await page.fill();
  assert.strictEqual(shown(page, 'rcf3048'), 'Social Media');
  assert.strictEqual(shown(page, 'rcf3049'), 'LinkedIn');
});

test('source (iCIMS): an employee referral is specified with the referrer name', async () => {
  const specify = { 'Employee Referral': ['Sam Lee', 'Alex Kim', 'Other'] };
  const page = await loadPage({ html: icimsSource(null, specify), url: ICIMS_URL, profile: withProfile({ howDidYouHear: 'Employee referral', referrerName: 'Sam Lee' }) });
  await page.fill();
  assert.strictEqual(shown(page, 'rcf3048'), 'Employee Referral');
  assert.strictEqual(shown(page, 'rcf3049'), 'Sam Lee');
});

test('source (iCIMS): a referral without a referrer name leaves "Please specify further" for the user', async () => {
  const specify = { 'Employee Referral': ['Sam Lee', 'Alex Kim', 'Other'] };
  const page = await loadPage({ html: icimsSource(null, specify), url: ICIMS_URL, profile: withProfile({ howDidYouHear: 'Employee referral', referrerName: '' }) });
  const s = await page.fill();
  assert.strictEqual(shown(page, 'rcf3048'), 'Employee Referral');
  assert.ok(/Make a Selection/.test(shown(page, 'rcf3049')));
  assert.ok(s.attention.some((a) => /specify further/i.test(a.label)), JSON.stringify(s.attention));
});

// ---------------------------------------------------------------------------------------- other sites

test('source: a follow-up that appears and loads its options only after the source is chosen', async () => {
  const html = `<!doctype html><body><form>
    <label for="src">How did you hear about us?*</label>
    <select id="src"><option value="">Select...</option><option>Company Website</option><option>Job Board</option><option>Social Media</option><option>Other</option></select>
    <div id="row" style="display:none"><label for="det">Please specify further*</label><select id="det"><option value="">Select...</option></select></div>
    </form>
    <script>
      var LISTS = { 'Job Board': ['Indeed', 'LinkedIn', 'Glassdoor'], 'Social Media': ['Facebook', 'LinkedIn'] };
      document.getElementById('src').addEventListener('change', function () {
        var det = document.getElementById('det');
        var chosen = this.options[this.selectedIndex].textContent;
        document.getElementById('row').style.display = '';
        det.length = 1;
        setTimeout(function () { (LISTS[chosen] || []).forEach(function (t) { var o = document.createElement('option'); o.textContent = t; det.appendChild(o); }); }, 400);
      });
    </script></body>`;
  const page = await loadPage({ html });
  const s = await page.fill();
  assert.strictEqual(page.$('#src').value, 'Job Board');
  assert.strictEqual(page.$('#det').value, 'LinkedIn', JSON.stringify(s.attention));
});

test('source: "If other, please specify" text box gets the source when the list has no match', async () => {
  const html = `<!doctype html><body><form>
    <label for="src">How did you hear about this position?</label>
    <select id="src"><option value="">Select...</option><option>Company Website</option><option>Newspaper</option><option>Other</option></select>
    <label for="det">If other, please specify</label><input type="text" id="det">
    </form></body>`;
  const page = await loadPage({ html });
  await page.fill();
  assert.strictEqual(page.$('#src').value, 'Other');
  assert.strictEqual(page.$('#det').value, 'LinkedIn');
});

test('source: "Please specify" after an unrelated question is left alone', async () => {
  const html = `<!doctype html><body><form>
    <label for="src">How did you hear about us?</label><select id="src"><option value="">Select...</option><option>LinkedIn</option><option>Other</option></select>
    <label for="lang">Do you speak another language?</label><select id="lang"><option value="">Select...</option><option>Yes</option><option>No</option></select>
    <label for="det">Please specify</label><input type="text" id="det">
    </form></body>`;
  const page = await loadPage({ html });
  await page.fill();
  assert.strictEqual(page.$('#src').value, 'LinkedIn');
  assert.strictEqual(page.$('#det').value, '');
});
