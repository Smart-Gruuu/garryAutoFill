const assert = require('assert');
const { loadPage, loadFixture } = require('./harness');
const { profile } = require('./fixtures/profile');

const noReasons = Object.assign({}, profile, {
  experience: profile.experience.map((e) => Object.assign({}, e, { reasonForLeaving: '' })),
});

const PER_ROLE = `<!doctype html><body><form>
  <h2>Work Experience 1</h2>
  <label for="t0">Job Title</label><input id="t0">
  <label for="rl0">Reason for leaving</label><input id="rl0" name="exp0_reason">
  <h2>Work Experience 2</h2>
  <label for="t1">Job Title</label><input id="t1">
  <label for="rl1">Why did you leave this position?</label><textarea id="rl1"></textarea>
</form></body>`;

const SELECTS = `<!doctype html><body><form>
  <h2>Work Experience 1</h2>
  <label for="t0">Job Title</label><input id="t0">
  <label for="rl0">Reason for leaving</label>
  <select id="rl0"><option value="">Select one</option><option>Resigned</option><option>Laid off</option><option>Terminated</option><option>Contract ended</option><option>Still employed</option></select>
  <h2>Work Experience 2</h2>
  <label for="t1">Job Title</label><input id="t1">
  <label for="rl1">Reason for leaving</label>
  <select id="rl1"><option value="">Select one</option><option>Resigned</option><option>Laid off</option><option>Terminated</option><option>Contract ended</option><option>Still employed</option></select>
</form></body>`;

test('reason for leaving: one per role, matched to the right job', async () => {
  const page = await loadPage({ html: PER_ROLE });
  await page.fill();
  assert.strictEqual(page.$('#t0').value, 'Senior Software Engineer');
  assert.strictEqual(page.$('#rl0').value, 'Seeking more ownership on a larger product');
  assert.strictEqual(page.$('#t1').value, 'Software Engineer');
  assert.strictEqual(page.$('#rl1').value, 'Offered a senior role at Acme Robotics');
});

test('reason for leaving: on the generic application form', async () => {
  const page = await loadPage({ html: loadFixture('generic-form.html') });
  await page.fill();
  assert.strictEqual(page.$('#rl0').value, 'Seeking more ownership on a larger product');
  assert.strictEqual(page.$('#rl1').value, 'Offered a senior role at Acme Robotics');
});

test('reason for leaving: asked once outside any role section means the current job', async () => {
  const html = `<!doctype html><body><form><h2>Questions</h2>
    <label for="a">Reason for leaving your current employer</label><input id="a">
    <label for="b">Why are you looking to leave your current role?</label><textarea id="b"></textarea>
  </form></body>`;
  const page = await loadPage({ html });
  await page.fill();
  assert.strictEqual(page.$('#a').value, 'Seeking more ownership on a larger product');
  assert.strictEqual(page.$('#b').value, 'Seeking more ownership on a larger product');
});

test('reason for leaving: dropdowns map the saved text to the closest option', async () => {
  const page = await loadPage({ html: SELECTS });
  await page.fill();
  assert.strictEqual(page.$('#rl0').value, 'Still employed', 'a job you still hold is not "Resigned"');
  assert.strictEqual(page.$('#rl1').value, 'Resigned');
});

test('reason for leaving: a dropdown without a "still employed" option uses the reason text', async () => {
  const html = SELECTS.replace(/<option>Still employed<\/option>/g, '');
  const page = await loadPage({
    html,
    profile: Object.assign({}, profile, {
      experience: [Object.assign({}, profile.experience[0], { reasonForLeaving: 'Position eliminated in a company restructure' }), profile.experience[1]],
    }),
  });
  await page.fill();
  assert.strictEqual(page.$('#rl0').value, 'Laid off');
});

test('reason for leaving: stays the user\'s to answer while the profile has no reasons', async () => {
  const page = await loadPage({ html: PER_ROLE, profile: noReasons });
  const s = await page.fill();
  assert.strictEqual(page.$('#rl1').value, '', 'essay-style question left blank');
  assert.ok(s.attention.some((a) => /Why did you leave/.test(a.label) && a.reason === 'essay'), JSON.stringify(s.attention));
});

test('reason for leaving: not confused with reason for applying, or employment gaps', async () => {
  const html = `<!doctype html><body><form><h2>Questions</h2>
    <label for="a">What is your reason for applying to this role?</label><textarea id="a"></textarea>
    <label for="b">Please explain any gaps in your employment history</label><textarea id="b"></textarea>
  </form></body>`;
  const page = await loadPage({ html });
  const s = await page.fill();
  assert.strictEqual(page.$('#a').value, '');
  assert.strictEqual(page.$('#b').value, '');
  assert.strictEqual(s.attention.filter((a) => a.reason === 'essay').length, 2, JSON.stringify(s.attention));
});

test('reason for leaving: saved profiles without the field keep working', async () => {
  const legacy = Object.assign({}, profile, { experience: profile.experience.map((e) => { const c = Object.assign({}, e); delete c.reasonForLeaving; return c; }) });
  const page = await loadPage({ html: PER_ROLE, profile: legacy });
  const s = await page.fill();
  assert.strictEqual(page.$('#rl0').value, '');
  assert.strictEqual(page.$('#t0').value, 'Senior Software Engineer');
  assert.strictEqual(s.counts.failed, 0, JSON.stringify(s.attention));
});
