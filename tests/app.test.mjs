// Plays a founder, an expert, an individual and the admin against the emulators.
import {chromium} from 'playwright-core';
import {readFileSync, mkdirSync} from 'node:fs';
import http from 'node:http';
import {strict as assert} from 'node:assert';
const type = {html: 'text/html', js: 'text/javascript', css: 'text/css'};
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; try { const f = 'public' + (p === '/' ? '/index.html' : p); r.writeHead(200, {'content-type': type[f.split('.').pop()]}); r.end(readFileSync(f)); } catch { r.writeHead(404); r.end(); } }).listen(5055);
mkdirSync('tests/shots', {recursive: true});
const fail = [], b = await chromium.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome'});
async function join(id, name, w = 390) {
  const c = await b.newContext({viewport: {width: w, height: 850}}), p = await c.newPage(); p.setDefaultTimeout(12000);
  await c.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({contentType: 'text/javascript', body: readFileSync('node_modules/firebase/' + r.request().url().split('/').pop())}));
  p.on('pageerror', e => fail.push(id + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) fail.push(id + ' console: ' + m.text().slice(0, 300)); });
  await p.goto('http://127.0.0.1:5055/'); await p.waitForSelector('.roles');
  if (id === 'f') await p.screenshot({path: 'tests/shots/home.png', fullPage: true});
  await p.evaluate(a => window.testLogin(...a), [id, name]);
  await p.waitForSelector('[data-form=profile]');
  p.shot = async n => { await p.waitForTimeout(250); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) fail.push(`${n} is ${o}px too wide`); await p.screenshot({path: `tests/shots/${n}.png`, fullPage: true}); };
  p.fillAll = async o => { for (const [k, v] of Object.entries(o)) await p.fill('#' + k, v); };
  p.see = t => p.waitForSelector(`text=${t}`); p.act = a => p.click(`[data-act=${a}]`); p.nav = v => p.click(`nav [data-go=${v}]`);
  return p;
}
const profile = async (p, role, o) => { await p.selectOption('#role', role); await p.fillAll({name: o.name, city: o.city || 'Indore', headline: o.headline}); for (const s of o.skills) await p.check(`[name=skills][value="${s}"]`); for (const s of o.sectors || []) await p.check(`[name=sectors][value="${s}"]`); if (o.needs) await p.selectOption('#needs', o.needs); await p.shot('profile-' + role); await p.click('form .go'); };
try {
  const [f, e, i, a] = await Promise.all([join('f', 'Asha'), join('e', 'Vikram'), join('i', 'Imran'), join('a', 'Team', 1100)]);
  await profile(f, 'founder', {name: 'Asha <b>Rao', headline: 'Runs a mess', skills: ['Product'], needs: 'Engineering'});
  await profile(i, 'individual', {name: 'Imran', headline: 'Android developer', skills: ['Engineering'], sectors: ['Food']});
  await profile(a, 'founder', {name: 'Team', headline: 'Parakh', skills: ['Operations'], needs: 'Design'});
  await profile(e, 'expert', {name: 'Vikram', headline: 'Food business mentor', skills: ['Operations']});
  // the admin is set by hand, as in the Firebase console
  const uid = await a.evaluate(async () => { const m = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'), p = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'); return m.getAuth(p.getApp()).currentUser.uid; });
  await fetch(`http://127.0.0.1:8080/v1/projects/demo-parakh/databases/(default)/documents/admins?documentId=${uid}`, {method: 'POST', headers: {authorization: 'Bearer owner', 'content-type': 'application/json'}, body: '{"fields":{}}'}).then(r => assert(r.ok));

  // expert sends proof; cannot review yet
  await e.fillAll({field: 'Food business', years: '12', 'd-title-0': 'BSc Food Technology', 'd-place-0': 'Pune University', 'd-year-0': '2010', 'l-0': 'https://example.com/work', 'q-text-0': 'Fixed our kitchen costs', 'q-who-0': 'Ravi, cafe owner'});
  await e.shot('proof'); await e.click('form .go'); await e.see('Sent. We are checking it.');
  const png = await e.screenshot(); await e.setInputFiles('#f-p1', {name: 'c.png', mimeType: 'image/png', buffer: png}); await e.waitForSelector('.proofs img');
  await e.nav('desk'); await e.see('We are checking your proof');

  // founder writes and sends
  await f.see('Write down your first idea'); await f.click('main [data-go=write]');
  await f.fillAll({name: 'Tiffin Hisaab', line: 'Keeps the bill for home tiffin services', problem: 'Notebook', customer: 'Home cooks', model: '149 a month'}); await f.selectOption('#sector', 'Food');
  await f.click('form .go'); await f.act('send'); await f.see('Waiting for an expert');

  // admin approves, desk opens live
  await a.nav('check'); await a.waitForSelector('.proofs img'); await a.check('[value=Degree]'); await a.shot('check'); await a.click('[data-form=approve] .go'); await a.see('Nobody is waiting');
  await e.see('1 idea is waiting'); await e.click('main [data-go^=review]'); await e.see('Your review');
  for (const k of ['problem', 'customer', 'evidence', 'build', 'money']) await e.check(`#r-${k}-4`, {force: true});
  await e.fillAll({good: 'Real pain', fix: 'Thin proof', next: 'Ten paying kitchens'}); await e.shot('review'); await e.click('form .go'); await e.see('80 out of 100');

  // founder sees the score live, thanks the expert, shows the idea
  await f.see('Ten paying kitchens'); await f.shot('idea'); await f.fill('#text', 'Very useful review'); await f.click('[data-form=thanks] button'); await f.see('Your thanks');
  await f.act('list'); await f.see('hunt for a co-founder'); await f.click('main [data-go^=person]'); await f.see('Why you can trust this expert'); await f.see('Very useful review'); await f.shot('expert-profile');

  // co-founder hunt both ways
  await i.nav('hunt'); await i.see('Tiffin Hisaab'); await i.shot('hunt-ideas');
  await f.nav('hunt'); await f.waitForSelector('.person'); assert.equal((await f.textContent('.person h3')), 'Imran'); assert.equal(await f.textContent('.fit'), '100%fit'); await f.shot('hunt-people');
  await f.act('ask'); await f.fill('#hello', 'Build this with me?'); await f.click('[data-form=hello] .go'); await f.see('Request sent');
  await i.waitForSelector('nav >> text=Matches (1)'); await i.nav('matches'); await i.act('answer'); await i.see('Build this with me?');
  await f.nav('matches'); await f.click('main [data-go^=match]'); await f.fill('#text', 'half typed');
  await i.fill('#text', 'Yes, <i>let us</i>'); await i.click('[data-form=message] .go'); await f.see('Yes, <i>let us</i>'); assert.equal(await f.inputValue('#text'), 'half typed', 'typing survives a new message');
  await f.click('[data-form=message] .go'); await i.see('half typed');
  await f.act('trial'); await i.see('Day 1 of 14'); await i.check('#t-0'); await f.see('1 of 6 steps'); await f.shot('match');
  for (const [p, n] of [[f, 5], [i, 4]]) { for (const k of ['time', 'decide', 'clash', 'again']) await p.check(`#r-${k}-${n}`, {force: true}); await p.click('button[value=continue]'); await p.see('Your answer'); if (p === f) await p.see('Has not answered yet'); }
  await i.see('You both chose to continue'); await f.see('put it in writing');

  // editing an idea takes the score and the listing away
  await f.nav('ideas'); await f.click('main [data-go^=idea]'); await f.click('main [data-go^=write]'); await f.fill('#line', 'New line'); await f.click('form .go'); await f.see('Next: get it scored');
  await i.nav('hunt'); await i.see('No validated ideas yet');
  await i.nav('experts'); await i.see('Food business, 12 years');
  // report, then delete an account
  await i.click('main [data-go^=person]'); await i.act('ask'); await i.fill('#why', 'Test report'); await i.click('[data-form=report] .go'); await i.see('Report sent'); await a.reload(); await a.see('Test report');
  await f.click('#me'); await f.click('[data-key=account]'); await f.act('leave'); await f.waitForSelector('.roles'); await i.nav('matches'); await i.see('Ended');
  await e.click('#me'); await e.click('[data-key=account]'); await e.act('leave'); await e.waitForSelector('.roles');
  console.log('Full journey passed');
} catch (x) { fail.push(x.message); for (const [n, c] of b.contexts().entries()) for (const p of c.pages()) { await p.screenshot({path: `tests/shots/fail-${n}.png`}); console.log(n, p.url(), await p.textContent('#toast'), await p.textContent('h1')); } }
await b.close(); srv.close();
if (fail.length) { console.log('FAILED\n' + fail.join('\n')); process.exit(1); }
