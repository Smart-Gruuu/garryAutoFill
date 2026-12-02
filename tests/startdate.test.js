const assert = require('assert');
const { loadPage } = require('./harness');
const { profile } = require('./fixtures/profile');

// A fixed "today" so the expected values never depend on when the suite runs.
const NOW = new Date(2026, 10, 17, 9, 30).getTime(); // 17 Nov 2026, local time

const HTML = `<!doctype html><body><form>
  <h2>Availability</h2>
  <label for="d1">Earliest start date</label><input type="date" id="d1" name="start_date">
  <label for="d2">When can you start?</label><input type="text" id="d2" name="available_start" placeholder="MM/DD/YYYY">
  <label for="d3">Available start date</label><input type="text" id="d3" name="avail" placeholder="YYYY-MM-DD">
  <label for="d4">Date available</label><input type="text" id="d4" name="date_available">
  <label for="n1">What is your notice period?</label><input type="text" id="n1" name="notice">
</form></body>`;

async function fill(extra) {
  const page = await loadPage({ html: HTML, now: NOW, profile: Object.assign({}, profile, extra || {}) });
  await page.fill();
  return page;
}

test('start date: defaults to the day you apply, in each field format', async () => {
  const page = await fill({ startDateOption: undefined, availableStartDate: '2026-11-02' });
  assert.strictEqual(page.$('#d1').value, '2026-11-17', 'native date input');
  assert.strictEqual(page.$('#d2').value, '11/17/2026', 'MM/DD/YYYY placeholder');
  assert.strictEqual(page.$('#d3').value, '2026-11-17', 'YYYY-MM-DD placeholder');
  assert.strictEqual(page.$('#d4').value, '11/17/2026', 'no placeholder: US format');
  assert.strictEqual(page.$('#n1').value, '2 weeks', 'notice period is a separate answer');
});

test('start date: a stored date from an older profile no longer wins by default', async () => {
  const page = await fill({ availableStartDate: '2026-11-02' }); // in the past relative to NOW
  assert.strictEqual(page.$('#d1').value, '2026-11-17');
});

test('start date: "A specific date" is used when it is today or later', async () => {
  const page = await fill({ startDateOption: 'A specific date', availableStartDate: '2027-01-04' });
  assert.strictEqual(page.$('#d1').value, '2027-01-04');
  assert.strictEqual(page.$('#d2').value, '01/04/2027');
});

test('start date: a specific date in the past falls back to today', async () => {
  const page = await fill({ startDateOption: 'A specific date', availableStartDate: '2026-01-05' });
  assert.strictEqual(page.$('#d1').value, '2026-11-17');
});

test('start date: "A specific date" with nothing chosen falls back to today', async () => {
  const page = await fill({ startDateOption: 'A specific date', availableStartDate: '' });
  assert.strictEqual(page.$('#d1').value, '2026-11-17');
});

test('start date: option lists ("Immediately / 2 weeks") are still left to the user', async () => {
  const html = `<!doctype html><body><form><label for="s">When are you available to start?</label>
    <select id="s"><option value="">Select</option><option>Immediately</option><option>2 weeks</option><option>1 month</option></select></form></body>`;
  const page = await loadPage({ html, now: NOW });
  await page.fill();
  assert.strictEqual(page.$('#s').value, '');
});

test('start date: today is recomputed per run, not frozen at install time', async () => {
  const later = new Date(2027, 2, 3, 8, 0).getTime();
  const page = await loadPage({ html: HTML, now: later });
  await page.fill();
  assert.strictEqual(page.$('#d1').value, '2027-03-03');
});
