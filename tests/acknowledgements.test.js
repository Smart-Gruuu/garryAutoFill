const assert = require('assert');
const { loadPage } = require('./harness');
const { profile } = require('./fixtures/profile');

// The three statements from real applications
const NDA = 'I acknowledge that participation in the interview process may involve access to confidential information and agree to sign a Candidate Non-Disclosure Agreement if requested.';
const IDV = 'By applying for this role, you understand and agree that progression in the recruitment process may be contingent upon successful completion of an identity verification check, in accordance with applicable laws and company policies.';
const BGC = 'By submitting this online application, I acknowledge that Prenuvo conducts background checks only upon issuance of a written offer of employment, as a standard part of the hiring process for all prospective employees.';

const box = (id, text) => `<div class="field"><label><input type="checkbox" id="${id}" required> ${text}*</label></div>`;

test('acknowledgements: the three statements as tick-boxes are ticked', async () => {
  const page = await loadPage({ html: `<!doctype html><body><form>${box('a', NDA)}${box('b', IDV)}${box('c', BGC)}</form></body>` });
  const s = await page.fill();
  assert.strictEqual(page.$('#a').checked, true, 'candidate NDA');
  assert.strictEqual(page.$('#b').checked, true, 'identity verification');
  assert.strictEqual(page.$('#c').checked, true, 'background checks');
  const agreed = s.attention.filter((x) => x.reason === 'acknowledged');
  assert.strictEqual(agreed.length, 3, 'each one is listed for review: ' + JSON.stringify(s.attention));
});

test('acknowledgements: Yes/No dropdowns, radio buttons and "I acknowledge" options', async () => {
  const html = `<!doctype html><body><form>
    <label for="s1">${NDA}*</label>
    <select id="s1"><option value="">Select...</option><option>Yes</option><option>No</option></select>
    <fieldset><legend>${IDV}*</legend>
      <label><input type="radio" name="idv" value="yes"> Yes</label><label><input type="radio" name="idv" value="no"> No</label></fieldset>
    <label for="s3">${BGC}*</label>
    <select id="s3"><option value="">Select...</option><option>I do not acknowledge</option><option>I acknowledge</option></select>
  </form></body>`;
  const page = await loadPage({ html });
  await page.fill();
  assert.strictEqual(page.$('#s1').value, 'Yes');
  assert.strictEqual(page.$$('input[name="idv"]').find((r) => r.checked).value, 'yes');
  assert.strictEqual(page.$('#s3').value, 'I acknowledge');
});

test('acknowledgements: a single "I acknowledge" box under the statement', async () => {
  const html = `<!doctype html><body><form>
    <fieldset><legend>${BGC}*</legend><label><input type="checkbox" name="bgc_ack" id="k"> I acknowledge</label></fieldset>
  </form></body>`;
  const page = await loadPage({ html });
  await page.fill();
  assert.strictEqual(page.$('#k').checked, true);
});

test('acknowledgements: "Leave for me" leaves them for the user', async () => {
  const p = Object.assign({}, profile, { ackConfidentiality: 'Leave for me', ackIdentity: 'Leave for me', ackBackground: 'Leave for me' });
  const page = await loadPage({ html: `<!doctype html><body><form>${box('a', NDA)}${box('b', IDV)}${box('c', BGC)}</form></body>`, profile: p });
  const s = await page.fill();
  assert.deepStrictEqual(['#a', '#b', '#c'].map((id) => page.$(id).checked), [false, false, false]);
  assert.strictEqual(s.attention.filter((x) => x.reason === 'consent').length, 3);
});

test('acknowledgements: a statement mixing an allowed and a not-allowed topic is left alone', async () => {
  const text = 'I acknowledge the Candidate Privacy Notice and agree to sign a Non-Disclosure Agreement if requested.';
  const page = await loadPage({ html: `<!doctype html><body><form>${box('m', text)}</form></body>` }); // privacy defaults to "Leave for me"
  await page.fill();
  assert.strictEqual(page.$('#m').checked, false);
  const page2 = await loadPage({ html: `<!doctype html><body><form>${box('m', text)}</form></body>`, profile: Object.assign({}, profile, { ackPrivacy: 'Agree for me' }) });
  await page2.fill();
  assert.strictEqual(page2.$('#m').checked, true, 'ticked once privacy is allowed too');
});

test('acknowledgements: optional kinds are off by default and work when switched on', async () => {
  const html = `<!doctype html><body><form>
    ${box('p', 'I have read and acknowledge the Candidate Privacy Notice.')}
    ${box('t', 'I certify that the information in this application is true and complete.')}
    ${box('e', 'I understand that this employer participates in E-Verify.')}
    ${box('w', 'I understand that employment with the company is at-will.')}
  </form></body>`;
  let page = await loadPage({ html });
  await page.fill();
  assert.deepStrictEqual(['#p', '#t', '#e', '#w'].map((id) => page.$(id).checked), [false, false, false, false]);
  page = await loadPage({ html, profile: Object.assign({}, profile, { ackPrivacy: 'Agree for me', ackTruthful: 'Agree for me', ackEVerify: 'Agree for me', ackAtWill: 'Agree for me' }) });
  await page.fill();
  assert.deepStrictEqual(['#p', '#t', '#e', '#w'].map((id) => page.$(id).checked), [true, true, true, true]);
});

test('acknowledgements: never agreed to - opt-ins, criminal history, consumer reports, signatures', async () => {
  const everything = Object.assign({}, profile, {
    ackConfidentiality: 'Agree for me', ackIdentity: 'Agree for me', ackBackground: 'Agree for me', ackPrivacy: 'Agree for me',
    ackTruthful: 'Agree for me', ackEVerify: 'Agree for me', ackAtWill: 'Agree for me',
  });
  const html = `<!doctype html><body><form>
    ${box('o1', 'I agree to receive text messages about my application and background check status.')}
    ${box('o2', 'Yes, I would like to join the talent community and hear about future opportunities. I consent to the privacy policy.')}
    ${box('o3', 'I certify that I have not been convicted of a felony and that this information is true and complete.')}
    ${box('o4', 'I authorize the company to obtain a consumer report and background check about me.')}
    ${box('o5', 'I acknowledge the confidentiality terms. Electronic signature: by checking this box I e-sign this form.')}
    <label for="sig">Type your full name to acknowledge the background check policy</label><input id="sig">
  </form></body>`;
  const page = await loadPage({ html, profile: everything });
  await page.fill();
  assert.deepStrictEqual(['#o1', '#o2', '#o3', '#o4', '#o5'].map((id) => page.$(id).checked), [false, false, false, false, false]);
  assert.strictEqual(page.$('#sig').value, '', 'nothing typed into a signature box');
});

test('acknowledgements: willingness questions still use the screening answers', async () => {
  const html = `<!doctype html><body><form>
    <label for="q">Are you willing to undergo a background check?</label>
    <select id="q"><option value="">Select</option><option>Yes</option><option>No</option></select></form></body>`;
  const page = await loadPage({ html, profile: Object.assign({}, profile, { backgroundCheck: 'No', ackBackground: 'Agree for me' }) });
  await page.fill();
  assert.strictEqual(page.$('#q').value, 'No', 'a question, not a statement: answered from "background check" in Eligibility');
});

test('acknowledgements: privacy-policy checkbox on the generic form stays unticked by default', async () => {
  const { loadFixture } = require('./harness');
  const page = await loadPage({ html: loadFixture('generic-form.html') });
  const s = await page.fill();
  assert.strictEqual(page.$('#privacy').checked, false);
  assert.ok(s.attention.some((a) => /privacy policy/.test(a.label) && a.reason === 'consent'));
});
