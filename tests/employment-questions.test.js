const assert = require('assert');
const { loadPage } = require('./harness');
const { profile } = require('./fixtures/profile');

const NOW = new Date(2026, 10, 17, 9, 30).getTime(); // 17 Nov 2026
const YN = '<option value="">Select...</option><option>Yes</option><option>No</option>';
const CVS = 'Do you currently work at CVS Health, CVS Pharmacy, Aetna, MinuteClinic, Oak Street Health, Signify Health, or any subsidiaries?';

function selects(questions) {
  return '<!doctype html><body><form><h2>Application Questions</h2>' +
    questions.map((q, i) => `<label for="q${i}">${q}*</label><select id="q${i}">${YN}</select>`).join('') + '</form></body>';
}

async function answers(questions, extra) {
  const page = await loadPage({ html: selects(questions), now: NOW, profile: Object.assign({}, profile, extra || {}) });
  const s = await page.fill();
  return { values: questions.map((_, i) => page.$('#q' + i).value), summary: s, page };
}

// ---------------------------------------------------------------------------------------- current employee

test('current employee: the CVS / subsidiaries question is answered from the profile', async () => {
  assert.deepStrictEqual((await answers([CVS], { currentEmployee: 'No' })).values, ['No']);
  assert.deepStrictEqual((await answers([CVS], { currentEmployee: 'Yes' })).values, ['Yes']);
});

test('current employee: radio buttons too', async () => {
  const html = `<!doctype html><body><form><fieldset><legend>${CVS}*</legend>
    <label><input type="radio" name="cvs" value="Y"> Yes</label><label><input type="radio" name="cvs" value="N"> No</label></fieldset></form></body>`;
  const page = await loadPage({ html, profile: Object.assign({}, profile, { currentEmployee: 'No' }) });
  await page.fill();
  assert.strictEqual(page.$$('input[name="cvs"]').find((r) => r.checked).value, 'N');
});

test('current employee: "current or former employee" is yes if either answer is yes', async () => {
  const q = 'Are you a current or former employee of CVS Health or any of its subsidiaries?';
  assert.deepStrictEqual((await answers([q], { currentEmployee: 'No', previouslyEmployed: 'No' })).values, ['No']);
  assert.deepStrictEqual((await answers([q], { currentEmployee: 'No', previouslyEmployed: 'Yes' })).values, ['Yes']);
  assert.deepStrictEqual((await answers([q], { currentEmployee: 'Yes', previouslyEmployed: 'No' })).values, ['Yes']);
});

test('current employee: "have you ever worked for" still uses the previous-employment answer', async () => {
  const q = 'Have you ever worked for CVS Health or any of its subsidiaries?';
  assert.deepStrictEqual((await answers([q], { currentEmployee: 'Yes', previouslyEmployed: 'No' })).values, ['No']);
});

test('current employee: "Are you currently employed?" is about having a job anywhere', async () => {
  // the fixture profile has a current job at Acme Robotics
  assert.deepStrictEqual((await answers(['Are you currently employed?'], { currentEmployee: 'No' })).values, ['Yes']);
});

test('current employee: left for the user until the answer is saved', async () => {
  const p = Object.assign({}, profile);
  delete p.currentEmployee;
  const { values } = await answers([CVS], p);
  assert.deepStrictEqual(values, ['']);
});

// ---------------------------------------------------------------------------------------- government employment

const GOV_PAST_2Y = 'Did you ever work for the government in the past 2 years?';
const GOV_12M = 'Have you been employed by a federal, state, or local government agency within the last twelve (12) months?';
const GOV_EVER = 'Have you ever been employed by a federal, state or local government agency?';
const GOV_NOW = 'Are you currently a government employee?';
const GOV_SINCE = 'Have you worked for any government entity since January 2026?';
const GOV_FIVE = 'Have you held a position with a public sector employer in the last five years?';

test('government: "Never" answers No to every period', async () => {
  const { values } = await answers([GOV_PAST_2Y, GOV_12M, GOV_EVER, GOV_NOW], { govEmployment: 'Never' });
  assert.deepStrictEqual(values, ['No', 'No', 'No', 'No']);
});

test('government: "Currently" answers Yes to every period', async () => {
  const { values } = await answers([GOV_PAST_2Y, GOV_12M, GOV_EVER, GOV_NOW], { govEmployment: 'Currently' });
  assert.deepStrictEqual(values, ['Yes', 'Yes', 'Yes', 'Yes']);
});

test('government: "In the past" is checked against the period each question asks about', async () => {
  // job ended March 2025 = 20 months before 17 Nov 2026
  const { values } = await answers([GOV_PAST_2Y, GOV_12M, GOV_EVER, GOV_NOW, GOV_SINCE, GOV_FIVE], { govEmployment: 'In the past', govEmploymentEnd: '2025-03' });
  assert.deepStrictEqual(values, [
    'Yes', // past 2 years (24 months)
    'No', // last 12 months
    'Yes', // ever
    'No', // currently
    'No', // since January 2026
    'Yes', // last five years
  ]);
});

test('government: a period question without an end date is left for the user', async () => {
  const { values } = await answers([GOV_PAST_2Y, GOV_EVER], { govEmployment: 'In the past', govEmploymentEnd: '' });
  assert.deepStrictEqual(values, ['', 'Yes']);
});

test('government: "None of the above" lists get None for a No', async () => {
  const html = `<!doctype html><body><form><label for="g">${GOV_PAST_2Y}*</label>
    <select id="g"><option value="">Select...</option><option>Yes, federal government</option><option>Yes, state or local government</option><option>None of the above</option></select></form></body>`;
  const page = await loadPage({ html, now: NOW, profile: Object.assign({}, profile, { govEmployment: 'Never' }) });
  await page.fill();
  assert.strictEqual(page.$('#g').value, 'None of the above');
});

test('government: officials, relatives, military and work authorization are not this question', async () => {
  const qs = [
    'Are you or any of your relatives a current or former government official?',
    'Have you served in the military or armed forces?',
    'Are you legally authorized to work in the United States?',
    'Have you worked for a government contractor in the past 2 years?',
  ];
  const { values } = await answers(qs, { govEmployment: 'Currently', authorizedToWork: 'Yes' });
  assert.deepStrictEqual(values, ['', '', 'Yes', '']);
});

test('government: the questions work alongside the CVS question on one page', async () => {
  const { values, summary } = await answers([CVS, GOV_PAST_2Y], { currentEmployee: 'No', govEmployment: 'In the past', govEmploymentEnd: '2023-06' });
  assert.deepStrictEqual(values, ['No', 'No']); // June 2023 is 41 months ago
  assert.strictEqual(summary.counts.failed, 0);
});
