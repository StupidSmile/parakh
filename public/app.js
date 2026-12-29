import config, {contact} from './config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {getAuth, connectAuthEmulator, GoogleAuthProvider, signInWithPopup, signInWithCredential, reauthenticateWithPopup, onAuthStateChanged, signOut, deleteUser} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {getFirestore, connectFirestoreEmulator, doc, collection, query, where, limit, limitToLast, orderBy, onSnapshot, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp as now} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import {PASS, CRIT, SKILLS, HOURS, TYPES, SECT, QR, TASKS, WAIT} from './content.js';

const $ = i => document.getElementById(i);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const low = s => esc(String(s ?? '').toLowerCase());
const toast = t => { $('toast').textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').textContent = '', 5000); };
const web = u => /^https:\/\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>` : '';
const hero = (h, p = '', x = '') => `<div class="hero"><div><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</div>${x}</div>`;
const btn = (act, t, c = 'alt', d = {}) => `<button class="${c}" data-act="${act}"${Object.entries(d).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${t}</button>`;
const to = (v, t, c = 'alt') => `<button class="${c}" data-go="${esc(v)}">${t}</button>`;
const next = (h, p, a = '') => `<section class="next"><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}${a ? `<div class="acts">${a}</div>` : ''}</section>`;
const say = (t, x) => x ? `<div class="say"><h3>${t}</h3><p>${esc(x)}</p></div>` : '';

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const ready = local || !!config.apiKey;
let auth, db;
if (ready) {
  const app = initializeApp(local ? {apiKey: 'demo', projectId: 'demo-parakh', authDomain: 'localhost'} : config);
  auth = getAuth(app); db = getFirestore(app);
  if (local) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true}); connectFirestoreEmulator(db, '127.0.0.1', 8080);
    window.testLogin = (id, name) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({sub: id, email: id + '@example.com', email_verified: true, name})));
  }
}
const D = (...p) => doc(db, ...p), Q = (c, ...w) => query(collection(db, c), ...w);
const rows = s => s.docs.map(d => ({...d.data({serverTimestamps: 'estimate'}), id: d.id}));

// ---------- state ----------
let user, S = {}, stops = [], page = {}, C = {}, confirming = '', asking = '';
const blank = () => ({me: undefined, ideas: [], reviews: {}, listings: {}, matches: [], cred: null, expert: null, refusal: null, admin: false, desk: [], done: [], loaded: new Set()});
const by = l => Object.fromEntries(l.map(x => [x.id, x]));
const ms = t => t?.toMillis?.() ?? 0;
const recent = l => l.sort((a, b) => ms(b.at || b.created) - ms(a.at || a.created));

function watch(key, ref, set) {
  stops.push(onSnapshot(ref, s => { set(s); S.loaded.add(key); render(); }, e => { console.error(key, e.code); S.loaded.add(key); toast('Some things did not load. Reload the page.'); render(); }));
}
function start(uid) {
  const one = s => s.exists() ? {...s.data(), id: s.id} : null;
  watch('me', D('users', uid), s => S.me = one(s));
  watch('admin', D('admins', uid), s => S.admin = s.exists());
  watch('ideas', Q('ideas', where('owner', '==', uid)), s => S.ideas = recent(rows(s)));
  watch('reviews', Q('reviews', where('owner', '==', uid)), s => S.reviews = by(rows(s)));
  watch('listings', Q('listings', where('owner', '==', uid)), s => S.listings = by(rows(s)));
  watch('matches', Q('matches', where('members', 'array-contains', uid)), s => S.matches = recent(rows(s)));
  watch('cred', D('credentials', uid), s => S.cred = one(s));
  watch('refusal', D('refusals', uid), s => S.refusal = one(s));
  let desk = false;
  watch('expert', D('experts', uid), s => {
    S.expert = one(s);
    if (S.expert && !desk) {
      desk = true;
      watch('desk', Q('ideas', where('status', '==', 'waiting'), limit(50)), s => S.desk = rows(s).filter(i => i.owner !== uid).sort((a, b) => ms(a.sent) - ms(b.sent)));
      watch('done', Q('reviews', where('expert', '==', uid)), s => S.done = recent(rows(s)));
    }
  });
}
// One-time reads, kept until the page is left.
function load(key, fn) {
  if (key in C) return C[key];
  C[key] = undefined;
  const c = C;
  fn().then(v => { c[key] = v; }, e => { console.error(key, e.code); c[key] = null; }).then(render);
}
const one = (...p) => async () => { const s = await getDoc(D(...p)); return s.exists() ? {...s.data(), id: s.id} : null; };
const many = (...a) => async () => rows(await getDocs(Q(...a)));

// ---------- small pieces ----------
const opts = (a, v) => a.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('');
const input = (id, label, v = '', x = '', hint = '') => `<label for="${id}">${label}${hint ? `<small>${hint}</small>` : ''}<input id="${id}" name="${id}" value="${esc(v)}" ${x}></label>`;
const area = (id, label, hint, v = '', req = true, max = 1500) => `<label for="${id}">${label}<small>${hint}</small><textarea id="${id}" name="${id}" maxlength="${max}"${req ? ' required' : ''}>${esc(v)}</textarea></label>`;
const picks = (id, legend, all, on, hint = 'Pick one or more.') => `<fieldset id="${id}" tabindex="-1"><legend>${legend}<small>${hint}</small></legend><div class="picks">${all.map((x, k) => `<label for="${id}-${k}"><input type="checkbox" id="${id}-${k}" name="${id}" value="${esc(x)}"${on?.includes(x) ? ' checked' : ''}>${esc(x)}</label>`).join('')}</div></fieldset>`;
const rate = (k, t, h) => `<fieldset><legend>${t}${h ? `<small>${h}</small>` : ''}</legend><div class="rate">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" id="r-${k}-${n}" name="${k}" value="${n}" required aria-label="${n} out of 5"><span>${n}</span></label>`).join('')}</div></fieldset>`;
const bars = (list, v) => list.map(c => `<div class="row"><span>${c[1]}</span><div class="track"><i style="width:${(+v[c[0]] || 0) * 20}%"></i></div><b>${+v[c[0]] || 0}/5</b></div>`).join('');
const sure = (key, text, act, d = {}) => confirming === key ? `<div class="ask"><p>${text}</p><div class="acts">${btn(act, 'Yes, do it', 'alt', d)}${btn('sure', 'No, keep it', 'txt', {key: ''})}</div></div>` : '';
const facts = i => `<div class="facts">${[['talked', 'customers spoken to'], ['signups', 'signed up'], ['paying', 'paid']].map(([k, t]) => `<div><b>${+i[k] || 0}</b><span>${t}</span></div>`).join('')}</div>`;
const about = i => `<h2>The idea</h2>${say('Problem', i.problem)}${say('Who pays', i.customer)}${say('How it earns', i.model)}${say('Made so far', i.built || 'Nothing yet')}`;
const meta = i => `${esc(i.type)}, ${esc(i.sector)}, ${esc(i.city)}`;

const review = i => { const r = S.reviews[i.id]; return r && i.status === 'reviewed' && r.v === i.v ? r : null; };
const passed = i => (review(i)?.score ?? 0) >= PASS;
const active = () => S.matches.filter(m => ['matched', 'trial', 'joined'].includes(m.status));
const waitingOnMe = () => S.matches.filter(m => m.status === 'asked' && m.by !== user.uid);
const other = m => m.owner === user.uid ? {id: m.person, name: m.names[1]} : {id: m.owner, name: m.names[0]};

const stamp = i => {
  const s = review(i)?.score, w = s == null ? {draft: 'Not sent', waiting: 'With expert'}[i.status] || '' : s >= PASS ? 'Validated' : 'Needs work';
  return `<svg class="stamp" viewBox="0 0 240 240" role="img" aria-label="${s == null ? w : `${w}, ${s} out of 100`}"><defs><path id="arc" d="M120 120m-89 0a89 89 0 1 1 178 0a89 89 0 1 1 -178 0"/></defs><g fill="none" stroke="#fff"${s == null ? ' stroke-dasharray="7 7" opacity=".75"' : ''}><circle cx="120" cy="120" r="114" stroke-width="6"/><circle cx="120" cy="120" r="74" stroke-width="3"/></g><g fill="#fff" font-family="Anek Latin,sans-serif" text-anchor="middle"><text font-size="21" font-weight="600" text-anchor="start"><textPath href="#arc" textLength="545">Parakh review ★ Parakh review ★ Parakh review ★</textPath></text>${s == null ? `<text x="120" y="127" font-size="23" font-weight="650">${w}</text>` : `<text x="120" y="133" font-size="70" font-weight="750">${+s}</text><text x="120" y="158" font-size="21" font-weight="600">${w}</text>`}</g></svg>`;
};

function fitPerson(p, i) {
  const u = S.me, same = low(p.city.trim()) === low(u.city.trim());
  return score([[50, p.skills.includes(u.needs), 'brings ' + u.needs, 'does not list ' + u.needs], [20, p.hours === u.hours, 'same working hours', 'works ' + p.hours],
    [15, same || (p.remote && u.remote), same ? 'same city' : 'both fine with remote', 'lives in ' + p.city], [15, p.sectors.includes(i?.sector), 'interested in ' + i?.sector, i ? 'did not pick ' + i.sector : 'no idea chosen yet']]);
}
function fitIdea(l) {
  const u = S.me, same = low(l.city.trim()) === low(u.city.trim());
  return score([[50, u.skills.includes(l.needs), 'needs ' + l.needs, 'looking for ' + l.needs], [30, u.sectors.includes(l.sector), l.sector + ' is one of your fields', 'field is ' + l.sector], [20, same || u.remote, same ? 'same city' : 'remote is fine for you', 'based in ' + l.city]]);
}
const score = r => ({n: r.reduce((s, x) => s + (x[1] ? x[0] : 0), 0), yes: r.filter(x => x[1]).map(x => x[2]), no: r.filter(x => !x[1]).map(x => x[3])});
const fitText = f => `<p>${f.yes.length ? `<b>Fits:</b> ${low(f.yes.join(', '))}. ` : ''}${f.no.length ? `<b>Differs:</b> ${low(f.no.join(', '))}.` : ''}</p>`;

// ---------- pages: each returns [hero, main] ----------
const P = {};
P.home = () => user ? P[home()]() : [
  hero('Is your startup idea worth building?', 'Checked experts score it. Then find a co-founder and try two weeks together before you commit.') +
  `<div class="roles">${[['founder', 'I have an idea', 'Get it scored by an expert, then hunt for a co-founder.', 'Sign up as a founder'], ['individual', 'I want to join one', 'Find a validated idea that needs your skills.', 'Sign up as an individual'], ['expert', 'I am an expert', 'Show your degrees and work, get checked, and review ideas.', 'Expert login']].map(r => `<button data-act="login" data-role="${r[0]}"><b>${r[1]}</b><span>${r[2]}</span><em>${r[3]}</em></button>`).join('')}</div>`,
  `<section class="two"><div><h2>How an idea moves</h2>${[['Write it', 'Problem, customer, price and what you have proved so far. Only experts can read it.'], ['Get a score', 'An expert marks five things out of 5 and says what to do next.'], ['Find a co-founder', `At ${PASS} out of 100 you can show a short version to people looking to join.`], ['Try two weeks', 'One small project together. Then both decide in private.']].map(x => say(x[0], x[1])).join('')}</div>
  <div><h2>Who the experts are</h2><p class="para">Every expert sends degrees, work and testimonials. We check them before that person can score a single idea, and their profile shows what was checked.</p><div class="acts">${btn('login', 'Already joined? Sign in', 'go')}</div><p class="note say">Sign in uses your Google account. You must be 18 or older. By joining you accept the <a href="#privacy">privacy and rules</a>.</p></div></section>`];
const home = () => S.me?.role === 'expert' ? 'desk' : S.me?.role === 'individual' ? 'hunt' : 'ideas';

P.profile = () => {
  const u = S.me;
  if (u && page.id !== 'edit') return [hero('Your profile', 'This is what other members see.'),
    `<section>${card(u, S.expert)}<div class="acts">${to('profile-edit', 'Edit profile', 'go')}${u.role === 'expert' ? to('proof', 'My proof') : ''}${btn('logout', 'Sign out')}</div></section>
    <section><h2>Leave Parakh</h2><p class="note">This removes your profile, ideas, scores and proof. People you chatted with keep the messages.</p>${btn('sure', 'Delete my account', 'txt', {key: 'account'})}${sure('account', 'Delete your account and everything in it? This cannot be undone.', 'leave')}</section>`];
  const role = page.role || u?.role || sessionRole() || 'founder', v = u || {name: user.displayName || '', remote: true, skills: [], sectors: [], listed: true};
  return [hero(u ? 'Edit your profile' : 'Make your profile', 'Other members see this. Do not write a phone number or address here.'),
    `<form data-form="profile"><label for="role">I am here to<select id="role" name="role" data-role-pick>${[['founder', 'Get my idea checked and find a co-founder'], ['individual', 'Join someone else’s idea'], ['expert', 'Review ideas as an expert']].map(r => `<option value="${r[0]}"${r[0] === role ? ' selected' : ''}>${r[1]}</option>`).join('')}</select></label>
    <div class="g2">${input('name', 'Your name', v.name, 'required maxlength="60" autocomplete="name"')}${input('city', 'Your city', v.city, 'required maxlength="50"')}</div>
    ${input('headline', 'What you do, in one line', v.headline, 'required maxlength="120"')}
    ${picks('skills', 'What are you good at?', SKILLS, v.skills)}
    ${role === 'expert' ? '' : picks('sectors', 'Which fields interest you?', SECT, v.sectors, 'This helps us show the right people and ideas.')}
    <div class="g3">${role === 'founder' ? `<label for="needs">You need someone for<select id="needs" name="needs">${opts(SKILLS, v.needs)}</select></label>` : ''}<label for="hours">You can work<select id="hours" name="hours">${opts(HOURS, v.hours)}</select></label><label for="remote">Different cities?<select id="remote" name="remote"><option value="yes">Remote is fine</option><option value="no"${v.remote ? '' : ' selected'}>Same city only</option></select></label></div>
    ${area('about', 'About you', 'What have you made, run or learned? You can leave this empty.', v.about, false)}
    ${input('link', 'Link to your work', v.link, 'type="url" maxlength="300" pattern="https://.+" title="Start the link with https://"', 'LinkedIn, GitHub or a website, starting with https://. Optional.')}
    <div class="picks"><label for="listed"><input type="checkbox" id="listed" name="listed"${v.listed ? ' checked' : ''}>Show me in search, so others can find me</label></div>
    <div class="acts"><button class="go">Save profile</button>${u ? to('profile', 'Cancel') : btn('logout', 'Sign out', 'txt')}</div></form>`];
};
function card(u, ex) {
  return `<article class="card"><h3>${esc(u.name)}</h3><p>${esc(u.headline)}</p><p class="note">${esc(u.city)}, ${low(u.hours)}, ${u.remote ? 'remote is fine' : 'same city only'}</p>
  <p style="margin-top:8px"><span class="tag">${{founder: 'Founder', individual: 'Individual', expert: ex ? 'Checked expert' : 'Expert, not checked yet'}[u.role] || ''}</span></p>
  ${say('Good at', u.skills.join(', '))}${u.role === 'founder' ? say('Looking for', u.needs) : ''}${u.sectors.length ? say('Interested in', u.sectors.join(', ')) : ''}${say('About', u.about)}${web(u.link) ? `<div class="say"><h3>Work</h3><p>${web(u.link)}</p></div>` : ''}</article>`;
}
const credView = (c, ex) => `${say('Field', `${c.field}, ${c.years} years`)}
  ${c.degrees.length ? `<div class="say"><h3>Degrees and certificates</h3><ul class="pts">${c.degrees.map(d => `<li>${esc(d.title)}${d.place ? ', ' + esc(d.place) : ''}${d.year ? ', ' + esc(d.year) : ''}</li>`).join('')}</ul></div>` : ''}
  ${c.links.length ? `<div class="say"><h3>Proof of work</h3><ul class="pts">${c.links.map(l => `<li>${web(l) || esc(l)}</li>`).join('')}</ul></div>` : ''}
  ${c.testimonials.length ? `<div class="say"><h3>Testimonials added by the expert</h3>${c.testimonials.map(t => `<blockquote>${esc(t.text)}<cite>${esc(t.who)}</cite></blockquote>`).join('')}</div>` : ''}
  ${ex ? `<p class="note say">${ex.checked.length ? 'Parakh checked: ' + low(ex.checked.join(', ')) + '.' : ''}</p>` : ''}`;
const thanksView = l => l?.length ? `<section><h2>From founders they reviewed</h2>${l.map(t => `<blockquote>${esc(t.text)}<cite>${esc(t.fromName)}</cite></blockquote>`).join('')}</section>` : '';

P.person = () => {
  const id = page.id, u = load('u' + id, one('users', id)), ex = load('x' + id, one('experts', id));
  if (u === undefined || ex === undefined) return WAIT;
  if (!u) return [hero('This person is not here any more'), next('Profile not found', 'They may have left Parakh.', to(home(), 'Go back', 'go'))];
  const c = ex ? load('c' + id, one('credentials', id)) : null, t = ex ? load('t' + id, many('thanks', where('expert', '==', id), limit(30))) : [];
  return [hero(esc(u.name), esc(u.headline)), `<section>${card(u, ex)}</section>
    ${ex ? `<section><h2>Why you can trust this expert</h2>${c ? credView(c, ex) : `<p class="para">${c === null ? 'This expert changed their details. We are checking the new ones.' : 'Loading…'}</p>`}</section>${thanksView(t)}` : ''}
    ${id === user.uid ? '' : `<section>${asking === 'report' ? `<h2>Report ${esc(u.name)}</h2><form data-form="report" data-id="${esc(id)}" data-name="${esc(u.name)}">${area('why', 'What happened?', 'Only the Parakh team reads this.', '', true, 1000)}<div class="acts"><button class="go">Send report</button>${btn('ask', 'Cancel', 'alt', {key: ''})}</div></form>` : btn('ask', 'Report this person', 'txt', {key: 'report'})}</section>`}`];
};

// Founder ----------------------------------------------------------------
P.ideas = () => [hero('Your ideas', S.ideas.length ? 'Open one to see its score and the next step.' : 'Small ideas are welcome, from an app to a shop.'),
  S.ideas.length ? `<section><div class="rows">${S.ideas.map(i => `<div><div class="grow"><h3>${esc(i.name)}</h3><p class="note">${esc(i.line)}</p></div><span class="tag">${review(i) ? `${+review(i).score} out of 100` : i.status === 'waiting' ? 'With expert' : 'Draft'}</span>${to('idea-' + i.id, 'Open')}</div>`).join('')}</div><div class="acts">${to('write', 'Write another idea', 'go')}</div></section>`
    : next('Write down your first idea', 'It takes about five minutes. Only checked experts can read it.', to('write', 'Write my idea', 'go'))];
P.write = () => {
  const i = page.id ? S.ideas.find(x => x.id === page.id) : null; if (page.id && !i) return gone();
  const v = i || {}, num = (k, t) => input(k, t, v[k] ?? 0, 'type="number" inputmode="numeric" min="0" max="9999999" step="1" required');
  return [hero(i ? 'Update ' + esc(i.name) : 'Write down your idea', i && review(i) ? 'Saving removes the current score, because the expert read the old version.' : 'Plain words are best.'),
    `<form data-form="idea" data-id="${esc(i?.id || '')}">${input('name', 'Name of the idea', v.name, 'required maxlength="60"')}${input('line', 'What is it, in one sentence?', v.line, 'required maxlength="180"')}
    <div class="g3"><label for="type">Kind<select id="type" name="type">${opts(TYPES, v.type)}</select></label><label for="sector">Field<select id="sector" name="sector">${opts(SECT, v.sector)}</select></label>${input('city', 'City', v.city || S.me.city, 'required maxlength="50"')}</div>
    ${area('problem', 'What problem does it solve?', 'Say what goes wrong today and what people do about it.', v.problem)}${area('customer', 'Who will pay for it?', 'Be narrow: “hostel students in Kota” is better than “students”.', v.customer)}
    ${area('model', 'How will it earn?', 'A price, a commission or a fee. A guess is fine.', v.model)}${area('built', 'What have you made so far?', 'Leave empty if nothing yet.', v.built, false)}
    <div class="g3">${num('talked', 'Customers you spoke to')}${num('signups', 'People who signed up')}${num('paying', 'People who paid')}</div>
    <div class="acts"><button class="go">Save idea</button>${to(i ? 'idea-' + i.id : 'ideas', 'Cancel')}</div></form>`];
};
const gone = () => S.loaded.has('ideas') && S.loaded.has('matches') ? [hero('Nothing here'), next('This page is empty', 'It may have been deleted.', to(home(), 'Go back', 'go'))] : WAIT;
P.idea = () => {
  const i = S.ideas.find(x => x.id === page.id); if (!i) return gone();
  const r = review(i), l = S.listings[i.id], ok = passed(i), t = r ? load('t-' + i.id, one('thanks', i.id)) : null;
  const on = S.matches.filter(m => m.idea === i.id), n = !r && i.status === 'draft' ? 1 : !r || !ok ? 1 : on.some(m => m.status === 'joined') ? 4 : on.some(m => m.status === 'trial') ? 3 : 2;
  const step = i.status === 'draft' ? next('Next: get it scored', 'An expert reads it, scores it out of 100 and tells you what to do next. It is free for now.', btn('send', 'Send to experts', 'go', {id: i.id}))
    : i.status === 'waiting' ? next('Waiting for an expert', 'The score will appear on this page.', btn('unsend', 'Take it back', 'alt', {id: i.id}))
    : !ok ? next('Not validated yet', `It needs ${PASS} out of 100. Work on the advice below, update the idea and send it again.`, to('write-' + i.id, 'Update the idea', 'go'))
    : l ? next('Next: hunt for a co-founder', `Members can see the name, one-line summary, field, city and score. The rest stays private.`, to('hunt', 'See people', 'go') + btn('unlist', 'Hide it again', 'alt', {id: i.id}))
    : next('Show it to possible co-founders?', 'They will see only the name, one-line summary, field, city and score. The rest stays private.', btn('list', 'Yes, show it', 'go', {id: i.id}));
  return [hero(esc(i.name), esc(i.line), stamp(i)) + `<ol class="steps">${['Write idea', 'Expert score', 'Co-founder', 'Trial', 'Together'].map((x, k) => `<li class="${k < n ? 'done' : k === n ? 'now' : ''}">${x}</li>`).join('')}</ol>`,
    `${step}${r ? `<section class="two"><div><h2>Expert score</h2><div class="say">${bars(CRIT, r.scores)}</div></div><div><h2>What ${esc(r.expertName)} said</h2>${say('Good', r.good)}${say('Worry', r.fix)}${say('Do this next', r.next)}<div class="acts">${to('person-' + r.expert, 'See this expert')}</div></div></section>
    <section>${t ? `<h2>Your thanks</h2><blockquote>${esc(t.text)}</blockquote>${btn('unthank', 'Remove it', 'txt', {id: i.id})}` : t === null ? `<h2>Was this review useful?</h2><form data-form="thanks" data-id="${esc(i.id)}" data-expert="${esc(r.expert)}">${area('text', 'Write a testimonial', 'It shows on the expert’s profile with your name.', '', true, 500)}<div class="acts"><button class="alt">Post testimonial</button></div></form>` : ''}</section>` : ''}
    <section class="two"><div>${about(i)}</div><div><h2>Proof so far</h2>${facts(i)}<div class="acts">${i.status === 'waiting' ? '' : to('write-' + i.id, 'Edit idea')}${btn('sure', 'Delete', 'txt', {key: 'idea'})}</div>${sure('idea', `Delete “${esc(i.name)}” and its score? This cannot be undone.`, 'delidea', {id: i.id})}</div></section>`];
};

// Co-founder hunt ----------------------------------------------------------
const hello = (id, label) => `<form data-form="hello" data-id="${esc(id)}" style="margin-top:14px">${area('hello', label, 'Say who you are and why you picked them.', '', true, 500)}<div class="acts"><button class="go">Send request</button>${btn('ask', 'Cancel', 'alt', {key: ''})}</div></form>`;
const state = m => m ? ({asked: m.by === user.uid ? 'Request sent' : 'Asked you', declined: 'Said no', ended: 'Ended'}[m.status] ? `<p class="note">${{asked: m.by === user.uid ? 'Request sent' : 'They asked you', declined: 'Not this time', ended: 'Ended'}[m.status]}</p>${m.status === 'asked' && m.by !== user.uid ? to('matches', 'Answer', 'go') : ''}` : to('match-' + m.id, 'Open')) : null;
P.hunt = () => S.me.role === 'founder' ? huntPeople() : huntIdeas();
function huntPeople() {
  const open = S.ideas.filter(i => S.listings[i.id]), i = open.find(x => x.id === page.idea) || open[0];
  const ps = load('people', many('users', where('listed', '==', true), limit(200)));
  const l = (ps || []).filter(p => p.id !== user.uid && p.role !== 'expert').map(p => ({p, f: fitPerson(p, i)})).sort((a, b) => b.f.n - a.f.n).slice(0, 60);
  return [hero('Co-founder hunt', i ? `Looking for someone to build ${esc(i.name)} with. Best fits come first.` : 'You can look around now. You can write to people once an expert validates your idea.') + (open.length > 1 ? `<div class="tabs">${open.map(x => `<button data-act="pick" data-id="${esc(x.id)}" aria-pressed="${x === i}">${esc(x.name)}</button>`).join('')}</div>` : ''),
    `${i ? '' : next('Get an idea validated first', `A score of ${PASS} or more shows people it is worth their time.`, to('ideas', 'Go to my ideas', 'go'))}
    <section><h2>People</h2>${ps === undefined ? '<p class="note">Loading…</p>' : l.length ? l.map(({p, f}) => {
      const m = i && S.matches.find(m => m.id === i.id + '_' + p.id);
      return `<article class="person"><div class="fit">${f.n}%<small>fit</small></div><div><h3>${esc(p.name)}</h3><p>${esc(p.headline)}</p><p class="note">${esc(p.city)}, ${low(p.hours)}. Good at ${low(p.skills.join(', '))}</p>${fitText(f)}${i && asking === p.id ? hello(p.id, 'Write to ' + esc(p.name)) : ''}</div><div class="do acts" style="margin:0">${state(m) || (asking === p.id ? '' : `<button class="go" data-act="ask" data-key="${esc(p.id)}"${i ? '' : ' disabled'}>Write to them</button>`)}${to('person-' + p.id, 'Profile', 'txt')}</div></article>`;
    }).join('') : '<p class="para">Nobody else has joined yet. Share Parakh with builders you know, and they will show up here.</p>'}</section>`];
}
function huntIdeas() {
  const ls = load('ideas', many('listings', limit(200)));
  const l = (ls || []).filter(x => x.owner !== user.uid).map(x => ({x, f: fitIdea(x)})).sort((a, b) => b.f.n - a.f.n || b.x.score - a.x.score).slice(0, 60);
  return [hero('Ideas that need someone', 'Each one was scored by a checked expert. Best fits for you come first.'),
    `<section>${ls === undefined ? '<p class="note">Loading…</p>' : l.length ? l.map(({x, f}) => {
      const m = S.matches.find(m => m.id === x.id + '_' + user.uid);
      return `<article class="person"><div class="fit">${f.n}%<small>fit</small></div><div><h3>${esc(x.name)}</h3><p>${esc(x.line)}</p><p class="note">Scored ${+x.score} out of 100. ${meta(x)}</p>${fitText(f)}${asking === x.id ? hello(x.id, 'Write to the founder') : ''}</div><div class="do acts" style="margin:0">${state(m) || (asking === x.id ? '' : btn('ask', 'I want to join', 'go', {key: x.id}))}${to('person-' + x.owner, 'Founder', 'txt')}</div></article>`;
    }).join('') : '<p class="para">No validated ideas yet. New ones show up here as experts score them.</p>'}</section>`];
}

// Matches --------------------------------------------------------------------
P.matches = () => {
  const inb = waitingOnMe(), act = active(), rest = S.matches.filter(m => !inb.includes(m) && !act.includes(m));
  const row = (m, x) => `<div><div class="grow"><h3>${esc(other(m).name)}</h3><p class="note">${esc(m.ideaName)}</p></div>${x}</div>`;
  return [hero('Matches', 'Requests, conversations and trials.'), `${!S.matches.length ? next('No matches yet', 'Find someone and write to them first.', to('hunt', S.me.role === 'founder' ? 'Hunt for a co-founder' : 'See ideas', 'go')) : ''}
    ${inb.length ? `<section><h2>Waiting for your answer</h2>${inb.map(m => `<article class="card"><h3>${esc(other(m).name)}</h3><p class="note">About ${esc(m.ideaName)}</p><p class="para">${esc(m.hello)}</p><div class="acts">${btn('answer', 'Say yes', 'go', {id: m.id, s: 'matched'})}${btn('answer', 'Not this time', 'alt', {id: m.id, s: 'declined'})}${to('person-' + other(m).id, 'Profile', 'txt')}</div></article>`).join('')}</section>` : ''}
    ${act.length ? `<section><h2>Active</h2><div class="rows">${act.map(m => row(m, `<span class="tag">${{matched: 'Talking', trial: 'In trial', joined: 'Building together'}[m.status]}</span>${to('match-' + m.id, 'Open')}`)).join('')}</div></section>` : ''}
    ${rest.length ? `<section><h2>Others</h2><div class="rows">${rest.map(m => row(m, `<span class="tag">${{asked: 'Request sent', declined: 'Said no', ended: 'Ended'}[m.status]}</span>${m.status === 'asked' ? btn('unask', 'Take back', 'txt', {id: m.id}) : m.status === 'ended' ? to('match-' + m.id, 'Open') : ''}`)).join('')}</div></section>` : ''}`];
};
const day0 = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const due = (m, n) => { const d = day0(ms(m.started)); d.setDate(d.getDate() + n - 1); return d.toLocaleDateString('en-IN', {day: 'numeric', month: 'short'}); };
let chat = {id: '', list: null, stop: null};
function openChat(id) {
  if (chat.id === id) return; chat.stop?.(); chat = {id, list: null, stop: null}; if (!id) return;
  const c = chat;
  c.stop = onSnapshot(query(collection(db, 'matches', id, 'messages'), orderBy('at'), limitToLast(200)), s => { c.list = rows(s); if (chat === c) render(); }, e => { console.error('chat', e.code); c.list = []; });
}
P.match = () => {
  const m = S.matches.find(x => x.id === page.id); if (!m || ['asked', 'declined'].includes(m.status)) return gone();
  openChat(m.id);
  const o = other(m), n = m.started ? Math.round((day0(Date.now()) - day0(ms(m.started))) / 864e5) + 1 : 0, live = m.status !== 'ended', trial = m.status === 'trial';
  const mine = m.started ? load(`r-${m.id}-me`, one('matches', m.id, 'ratings', user.uid)) : null, theirs = mine ? load(`r-${m.id}-o`, one('matches', m.id, 'ratings', o.id)) : null;
  const words = {continue: 'continue together', part: 'part ways'};
  return [hero(`You and ${esc(o.name)}`, {matched: 'You both said yes. Talk first, then start a two-week trial.', trial: n > 14 ? 'The two weeks are over. Time to decide.' : `Day ${n} of 14. ${m.tasks.filter(Boolean).length} of 6 steps are done.`, joined: 'You both chose to continue together.', ended: 'This match has ended.'}[m.status]) + `<p class="meta" style="padding-bottom:20px">About ${esc(m.ideaName)}</p>`,
    `${m.status === 'joined' ? next('Next: put it in writing', 'Agree the equity split, vesting and who does what, and have a lawyer check it before you sign.') : ''}
    <section><h2>Conversation</h2><div class="chat" id="chat">${chat.list ? [`<p${m.by === user.uid ? ' class="mine"' : ''}>${esc(m.hello)}</p>`, ...chat.list.map(x => `<p${x.from === user.uid ? ' class="mine"' : ''}>${esc(x.text)}</p>`)].join('') : '<span class="note">Loading…</span>'}</div>
    ${live ? `<form data-form="message" data-id="${esc(m.id)}"><label for="text">Your message<textarea id="text" name="text" maxlength="2000" required style="min-height:64px"></textarea></label><div class="acts" style="margin:0"><button class="go">Send</button>${to('person-' + o.id, 'Profile', 'txt')}</div></form>` : ''}</section>
    ${m.status === 'matched' ? next('Start the two-week trial', 'One small project together. Neither of you owes the other anything if it does not work out.', btn('trial', 'Start today', 'go', {id: m.id})) : ''}
    ${m.started ? `<section><h2>The plan</h2><ol class="tasks">${TASKS.map((t, k) => `<li><label for="t-${k}"><input type="checkbox" id="t-${k}" data-task="${k}" data-id="${esc(m.id)}"${m.tasks[k] ? ' checked' : ''}${trial ? '' : ' disabled'}><span><b>${t[1]}</b>${t[2]}</span><em class="${trial && !m.tasks[k] && n > t[0] ? 'late' : ''}">Day ${t[0]}<br>${due(m, t[0])}</em></label></li>`).join('')}</ol></section>` : ''}
    ${trial && mine === null ? `<section><h2 style="margin-bottom:6px">How did it go?</h2><p class="note" style="margin-bottom:18px">${esc(o.name)} sees your answer only after giving theirs. You cannot change it later. 1 is poor, 5 is great.</p><form data-form="rating" data-id="${esc(m.id)}">${QR.map(q => rate(q[0], q[1])).join('')}<div class="acts"><button class="go" name="end" value="continue">Continue together</button><button class="alt" name="end" value="part">Part ways</button></div></form></section>` : ''}
    ${mine ? `<section class="two"><div><h2>Your answer</h2><p>You chose to ${words[mine.decision]}.</p><div class="say">${bars(QR, mine)}</div></div><div><h2>${esc(o.name)}</h2>${theirs ? `<p>Chose to ${words[theirs.decision]}.</p><div class="say">${bars(QR, theirs)}</div>` : `<p>Has not answered yet.</p>${trial ? `<div class="acts">${btn('again', 'Check again', 'alt', {id: m.id})}</div>` : ''}`}</div></section>` : ''}
    ${live ? `<section>${btn('sure', 'End this match', 'txt', {key: 'end'})}${sure('end', `End the match with ${esc(o.name)}? You will not be able to message each other.`, 'end', {id: m.id})}</section>` : ''}`];
};

// Expert ---------------------------------------------------------------------
P.desk = () => {
  if (!S.expert) return [hero('Review desk', 'Ideas open here once we have checked your proof.'), S.refusal && S.refusal.v === S.cred?.v ? next('We could not check your proof yet', esc(S.refusal.note), to('proof', 'Update my proof', 'go')) : S.cred ? next('We are checking your proof', 'You will be able to review ideas as soon as this is done.', to('proof', 'See what I sent')) : next('Show that you are an expert', 'Add your degrees, work and testimonials. We check them before you can score ideas.', to('proof', 'Add my proof', 'go'))];
  return [hero('Review desk', S.desk.length ? `${S.desk.length} ${S.desk.length === 1 ? 'idea is' : 'ideas are'} waiting. Each takes about 10 minutes.` : 'No ideas are waiting right now.'),
    `${S.desk.length ? `<section><div class="rows">${S.desk.map(i => `<div><div class="grow"><h3>${esc(i.name)}</h3><p class="note">${esc(i.line)}</p></div><span class="tag">${esc(i.sector)}</span>${to('review-' + i.id, 'Review')}</div>`).join('')}</div></section>` : ''}
    <section><h2>Reviews you gave</h2>${S.done.length ? `<div class="rows">${S.done.map(r => `<div><div class="grow"><h3>${esc(r.ideaName)}</h3></div><span class="tag">${+r.score} out of 100</span></div>`).join('')}</div>` : '<p class="note">None yet.</p>'}</section>`];
};
P.review = () => {
  const i = S.desk.find(x => x.id === page.id);
  if (!i) return S.loaded.has('desk') || !S.expert ? [hero('This idea is no longer waiting'), next('Someone may have reviewed it already', '', to('desk', 'Back to the desk', 'go'))] : WAIT;
  return [hero(esc(i.name), esc(i.line)) + `<p class="meta" style="padding-bottom:20px">${meta(i)}. Please keep it private.</p>`,
    `<section class="two"><div>${about(i)}</div><div><h2>Proof so far</h2>${facts(i)}<div class="acts">${to('person-' + i.owner, 'Founder’s profile')}</div></div></section>
    <section><h2 style="margin-bottom:18px">Your review</h2><form data-form="review" data-id="${esc(i.id)}">${CRIT.map(c => rate(c[0], c[1], c[2] + ' 1 is weak, 5 is strong.')).join('')}${area('good', 'What is good?', 'One or two sentences.')}${area('fix', 'What worries you?', 'Be honest and specific.')}${area('next', 'What should the founder do next?', 'One step they can take this week.')}
    <p class="note">Each point is worth 4, so the total is out of 100. An idea is validated at ${PASS}. You cannot change a review after sending it.</p><div class="acts"><button class="go">Send review</button>${to('desk', 'Cancel')}</div></form></section>`];
};
P.proof = () => {
  const c = S.cred, v = c || {degrees: [], links: [], testimonials: []}, k3 = [0, 1, 2];
  if (!S.loaded.has('cred')) return WAIT;
  const ph = load('ph', async () => by(rows(await getDocs(collection(db, 'credentials', user.uid, 'proofs')))));
  const now3 = S.expert && S.expert.v === c?.v ? `Checked: ${low(S.expert.checked.join(', ')) || 'your profile'}.` : S.refusal && S.refusal.v === c?.v ? esc(S.refusal.note) : c ? 'Sent. We are checking it.' : 'Add what you have. One strong proof is better than many weak ones.';
  return [hero('Your proof as an expert', now3), `<form data-form="proof">
    <div class="g2">${input('field', 'Your field', v.field, 'required maxlength="60"', 'For example: food business, Android apps, tax.')}${input('years', 'Years of experience', v.years ?? '', 'type="number" inputmode="numeric" min="0" max="60" step="1" required')}</div>
    <fieldset><legend>Degrees and certificates<small>Up to three. Members see these after we check them.</small></legend>${k3.map(k => `<div class="g3" style="margin-top:12px">${input('d-title-' + k, 'Degree or certificate', v.degrees[k]?.title, 'maxlength="100"')}${input('d-place-' + k, 'College or institute', v.degrees[k]?.place, 'maxlength="100"')}${input('d-year-' + k, 'Year', v.degrees[k]?.year, 'inputmode="numeric" pattern="[0-9]{4}" title="Four digits, like 2015" maxlength="4"')}</div>`).join('')}</fieldset>
    <fieldset><legend>Links that show your work<small>A company page, app, article or LinkedIn. Start with https://.</small></legend>${k3.map(k => input('l-' + k, 'Link ' + (k + 1), v.links[k], 'type="url" pattern="https://.+" title="Start the link with https://" maxlength="300"')).join('')}</fieldset>
    <fieldset><legend>Testimonials<small>What someone you worked with said about you. Ask them before adding their name.</small></legend>${k3.map(k => `<div style="margin-top:12px">${area('q-text-' + k, 'Testimonial ' + (k + 1), 'Their own words.', v.testimonials[k]?.text, false, 500)}${input('q-who-' + k, 'Who said it?', v.testimonials[k]?.who, 'maxlength="120"', 'Name and how they know you.')}</div>`).join('')}</fieldset>
    <div class="acts"><button class="go">${c ? 'Send again for checking' : 'Send for checking'}</button>${to('desk', 'Cancel')}</div>${S.expert ? '<p class="note">You can keep reviewing. The new details stay hidden from members until we check them.</p>' : ''}</form>
    <section><h2>Photos of certificates</h2><p class="note">Only you and the Parakh team can see these. Cover any Aadhaar, PAN or phone number first.</p><div class="proofs">${['p1', 'p2', 'p3'].map((p, k) => { const x = ph?.[p]; return `<div>${x && /^data:image\/jpeg;base64,[\w+/=]+$/.test(x.image) ? `<img src="${esc(x.image)}" alt="Certificate ${k + 1}">${btn('delphoto', 'Remove', 'txt', {id: p})}` : ''}<label for="f-${p}">${x ? 'Replace' : 'Add'} photo ${k + 1}<input id="f-${p}" type="file" accept="image/*" data-photo="${p}"></label></div>`; }).join('')}</div></section>`];
};
P.experts = () => {
  const l = load('experts', many('experts', limit(100)));
  return [hero('Experts', 'Everyone here was checked by Parakh before scoring ideas.'), `<section>${l === undefined ? '<p class="note">Loading…</p>' : l?.length ? `<div class="rows">${l.map(x => `<div><div class="grow"><h3>${esc(x.name)}</h3><p class="note">${esc(x.field)}, ${+x.years || 0} years</p></div><span class="tag">${x.checked.length ? 'Checked: ' + low(x.checked.join(', ')) : 'Checked'}</span>${to('person-' + x.id, 'Profile')}</div>`).join('')}</div>` : '<p class="para">No experts have been checked yet.</p>'}</section>`];
};

// Parakh team ------------------------------------------------------------------
P.check = () => {
  if (!S.admin) return gone();
  const d = load('check', async () => {
    const [c, x, r, rep] = await Promise.all(['credentials', 'experts', 'refusals', 'reports'].map(k => getDocs(collection(db, k)).then(rows)));
    const X = by(x), R = by(r), list = c.filter(k => X[k.id]?.v !== k.v && R[k.id]?.v !== k.v && k.id !== user.uid);
    return {rep, list: await Promise.all(list.map(async k => ({...k, u: (await getDoc(D('users', k.id))).data(), photos: rows(await getDocs(collection(db, 'credentials', k.id, 'proofs')))})))};
  });
  if (!d) return d === null ? [hero('Check experts'), next('This did not load', 'Reload the page.')] : WAIT;
  return [hero('Check experts', d.list.length ? `${d.list.length} waiting for you.` : 'Nobody is waiting.'),
    `${d.list.map(c => `<section class="card" style="max-width:none"><h3>${esc(c.u?.name || 'No name')}</h3><p>${esc(c.u?.headline)}</p>${credView(c)}${c.photos.length ? `<div class="proofs">${c.photos.map(p => /^data:image\/jpeg;base64,[\w+/=]+$/.test(p.image) ? `<img src="${esc(p.image)}" alt="Certificate photo">` : '').join('')}</div>` : '<p class="note say">No certificate photos.</p>'}
      <form data-form="approve" data-id="${esc(c.id)}" data-v="${+c.v}" style="margin-top:18px">${picks('checked-' + c.id, 'What did you check yourself?', ['Degree', 'Work', 'Testimonials'], [], 'Members will see this list.')}<div class="acts"><button class="go">Approve as expert</button></div></form>
      <form data-form="refuse" data-id="${esc(c.id)}" data-v="${+c.v}" style="margin-top:18px">${area('note-' + c.id, 'Or ask for more', 'They will see this note.', '', true, 500)}<div class="acts"><button class="alt">Send back</button></div></form></section>`).join('')}
    <section><h2>Reports</h2>${d.rep.length ? `<div class="rows">${d.rep.map(r => `<div><div class="grow"><h3>About ${esc(r.name)}</h3><p class="para">${esc(r.text)}</p></div>${to('person-' + r.about, 'Profile')}${btn('delreport', 'Done', 'alt', {id: r.id})}</div>`).join('')}</div>` : '<p class="note">None.</p>'}</section>`];
};
P.privacy = () => [hero('Privacy and rules', 'Short and plain.'), `<section>${[
  ['What we keep', 'Your Google account’s name and email for signing in, and whatever you write in Parakh. Your email is never shown to other members.'],
  ['Who sees your idea', 'You, and checked experts while it waits for a review. The expert who reviewed it can still open it later. If you choose to show it, members see only the name, one-line summary, field, city and score.'],
  ['Who sees your proof', 'Certificate photos: only you and the Parakh team. Degrees, links and testimonials: members, after we have checked them.'],
  ['Who sees your messages', 'Only the two of you in that match, and the Parakh team if it must look into a problem.'],
  ['Leaving', 'You can delete your account from your profile at any time. Messages and trial answers you sent stay with the other person.'],
  ['Rules', 'Be 18 or older. Tell the truth about your degrees and work. Keep other people’s ideas private. Do not harass anyone or ask for money.'],
  ['What a score means', 'It is one expert’s opinion, not a promise. Check people yourself, and talk to a lawyer before sharing equity.'],
  ...(contact ? [['Contact', contact]] : [])].map(x => say(x[0], x[1])).join('')}<div class="acts">${to('home', 'Back', 'go')}</div></section>`];

// ---------- drawing ----------
const NAV = {founder: [['ideas', 'Ideas'], ['hunt', 'Co-founders'], ['matches', 'Matches'], ['experts', 'Experts']], individual: [['hunt', 'Ideas'], ['matches', 'Matches'], ['experts', 'Experts']], expert: [['desk', 'Review desk'], ['proof', 'My proof'], ['experts', 'Experts']]};
const UNDER = {idea: 'ideas', write: 'ideas', match: 'matches', review: 'desk'};
let shown = '';
function render() {
  if (!ready) { $('hero').innerHTML = hero('Parakh is almost ready', 'The database is not connected yet.'); return; }
  if (user === undefined || (user && ['me', 'admin', 'expert'].some(k => !S.loaded.has(k)))) return;
  const [name, ...r] = (location.hash.slice(1) || 'home').split('-'), id = r.join('-');
  let v = P[name] ? name : 'home';
  if (!user && v !== 'privacy') v = 'home'; if (user && !S.me && v !== 'privacy') v = 'profile';
  if (user && S.me && v === 'home') v = home();
  if (page.v !== v || page.id !== id) { page = {v, id}; C = {}; confirming = asking = ''; }
  if (v !== 'match') openChat('');
  const nav = user && S.me ? [...NAV[S.me.role], ...(S.me.role !== 'expert' && S.expert ? [['desk', 'Review desk']] : []), ...(S.me.role === 'expert' && S.matches.length ? [['matches', 'Matches']] : []), ...(S.admin ? [['check', 'Check']] : [])] : [], n = waitingOnMe2();
  $('nav').innerHTML = nav.map(([k, t]) => `<button data-go="${k}"${(UNDER[v] || v) === k ? ' aria-current="page"' : ''}>${t}${k === 'matches' && n ? ` (${n})` : ''}</button>`).join('');
  $('me').hidden = !(user && S.me); $('me').textContent = S.me?.name || ''; v === 'profile' ? $('me').setAttribute('aria-current', 'page') : $('me').removeAttribute('aria-current');
  const [h, m] = P[v](), key = v + id + (page.role || ''), same = shown === key, main = $('main');
  // Live data can redraw the page while someone types: put their words back.
  const keep = same ? [...main.querySelectorAll('input:not([type=file]),textarea,select')].map(e => [e.id, e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value, e.closest('form')?.dataset.form, e.dataset.task]) : [];
  const f = document.activeElement, fid = same && main.contains(f) ? f.id : '', sel = fid && 'selectionStart' in f ? [f.selectionStart, f.selectionEnd] : null, box = $('chat'), end = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 60, st = box?.scrollTop;
  $('hero').innerHTML = h; main.innerHTML = m; shown = key;
  for (const [i, val, form, task] of keep) { const e = i && $(i); if (!e || task != null || e.closest('form')?.dataset.form !== form) continue; typeof val === 'boolean' ? e.checked = val : e.value = val; }
  if (fid && $(fid)) { $(fid).focus({preventScroll: true}); if (sel && sel[0] != null) try { $(fid).setSelectionRange(...sel); } catch {} }
  if ($('chat')) $('chat').scrollTop = end ? 1e9 : st;
  if (!same) scrollTo(0, 0);
}
const waitingOnMe2 = () => user ? waitingOnMe().length : 0;
const go = v => { if (location.hash.slice(1) === v) { page = {}; shown = ''; render(); } else location.hash = v; };
const sessionRole = () => { try { const r = sessionStorage.getItem('role'); return ['founder', 'individual', 'expert'].includes(r) ? r : ''; } catch { return ''; } };

// ---------- actions ----------
const act = {
  async login(b) {
    try { if (b.dataset.role) sessionStorage.setItem('role', b.dataset.role); } catch {}
    try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (e) {
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
      console.error(e.code); toast(e.code === 'auth/popup-blocked' ? 'Your browser blocked the sign-in window. Allow pop-ups and try again.' : 'Sign-in did not work. If you opened this inside Reddit, Discord or Instagram, open it in Chrome instead.');
    }
  },
  logout: () => signOut(auth).then(() => go('home')),
  sure: b => { confirming = b.dataset.key; render(); },
  ask: b => { asking = b.dataset.key; render(); $('hello')?.focus(); },
  pick: b => { page.idea = b.dataset.id; asking = ''; render(); },
  send: b => updateDoc(D('ideas', b.dataset.id), {status: 'waiting', sent: now()}).then(() => toast('Sent. The score will show on this page.')),
  unsend: b => updateDoc(D('ideas', b.dataset.id), {status: 'draft'}),
  list: b => { const i = S.ideas.find(x => x.id === b.dataset.id); return setDoc(D('listings', i.id), {owner: user.uid, name: i.name, line: i.line, type: i.type, sector: i.sector, city: i.city, score: review(i).score, needs: S.me.needs, at: now()}); },
  unlist: b => deleteDoc(D('listings', b.dataset.id)),
  delidea: async b => { const w = writeBatch(db); dropIdea(w, b.dataset.id); await w.commit(); go('ideas'); toast('Deleted.'); },
  unthank: async b => { await deleteDoc(D('thanks', b.dataset.id)); C = {}; render(); },
  answer: async b => { await updateDoc(D('matches', b.dataset.id), {status: b.dataset.s}); if (b.dataset.s === 'matched') go('match-' + b.dataset.id); },
  unask: b => deleteDoc(D('matches', b.dataset.id)),
  trial: b => updateDoc(D('matches', b.dataset.id), {status: 'trial', started: now()}),
  end: async b => { confirming = ''; await updateDoc(D('matches', b.dataset.id), {status: 'ended'}); },
  again: async b => { await settle(b.dataset.id); C = {}; render(); },
  delphoto: async b => { await deleteDoc(D('credentials', user.uid, 'proofs', b.dataset.id)); C = {}; render(); },
  delreport: async b => { await deleteDoc(D('reports', b.dataset.id)); C = {}; render(); },
  async leave() {
    // Google asks again first, so a borrowed phone cannot delete an account.
    if (!local) await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider());
    const uid = user.uid, all = [];
    for (const i of S.ideas) all.push(w => dropIdea(w, i.id));
    for (const m of S.matches) if (m.status === 'asked' && m.by === uid) all.push(w => w.delete(D('matches', m.id))); else if (m.status === 'asked') all.push(w => w.update(D('matches', m.id), {status: 'declined'})); else if (['matched', 'trial', 'joined'].includes(m.status)) all.push(w => w.update(D('matches', m.id), {status: 'ended'}));
    for (const t of await many('thanks', where('from', '==', uid))()) all.unshift(w => w.delete(D('thanks', t.id)));
    for (const f of all) { const w = writeBatch(db); f(w); await w.commit(); }
    for (const p of ['p1', 'p2', 'p3']) await deleteDoc(D('credentials', uid, 'proofs', p));
    if (S.cred) { const w = writeBatch(db); w.delete(D('experts', uid)); w.delete(D('refusals', uid)); w.delete(D('credentials', uid)); await w.commit(); }
    const a = auth.currentUser; stops.forEach(f => f()); stops = [];
    await deleteDoc(D('users', uid)); await deleteUser(a); go('home'); toast('Your account is deleted.');
  }
};
function dropIdea(w, id) {
  if (S.listings[id]) w.delete(D('listings', id));
  if (S.reviews[id]) w.delete(D('reviews', id));
  w.delete(D('ideas', id));
}
// After both have answered, move the match on.
async function settle(id) {
  const m = S.matches.find(x => x.id === id); if (m?.status !== 'trial') return;
  const [a, b] = await Promise.all(m.members.map(u => one('matches', id, 'ratings', u)()));
  if (a?.decision === 'part' || b?.decision === 'part') await updateDoc(D('matches', id), {status: 'ended'});
  else if (a && b) await updateDoc(D('matches', id), {status: 'joined'});
}
const num = v => Math.max(0, Math.round(+v || 0));
const forms = {
  async profile(v, f, fd) {
    const skills = fd.getAll('skills'); if (!skills.length) { $('skills').focus(); return toast('Pick at least one thing you are good at.'); }
    await setDoc(D('users', user.uid), {role: v.role, name: v.name, headline: v.headline, city: v.city, skills, sectors: fd.getAll('sectors'), needs: v.needs || '', hours: v.hours, remote: v.remote === 'yes', about: v.about, link: v.link, listed: !!v.listed, at: now()});
    toast('Profile saved.'); go(v.role === 'expert' && !S.cred ? 'proof' : page.id === 'edit' ? 'profile' : 'home');
  },
  async idea(v, f) {
    const d = {name: v.name, line: v.line, type: v.type, sector: v.sector, city: v.city, problem: v.problem, customer: v.customer, model: v.model, built: v.built, talked: num(v.talked), signups: num(v.signups), paying: num(v.paying)}, id = f.dataset.id;
    if (!id) { const r = doc(collection(db, 'ideas')); await setDoc(r, {...d, owner: user.uid, v: 1, status: 'draft', created: now(), sent: null}); return go('idea-' + r.id); }
    const i = S.ideas.find(x => x.id === id), w = writeBatch(db);
    if (S.listings[id]) w.delete(D('listings', id));
    w.update(D('ideas', id), {...d, v: i.v + 1, status: 'draft'}); await w.commit(); go('idea-' + id);
  },
  async review(v, f) {
    const i = S.desk.find(x => x.id === f.dataset.id); if (!i) return toast('This idea is no longer waiting.');
    const scores = Object.fromEntries(CRIT.map(c => [c[0], +v[c[0]]])), w = writeBatch(db);
    w.set(D('reviews', i.id), {owner: i.owner, expert: user.uid, expertName: S.me.name, ideaName: i.name, v: i.v, scores, score: 4 * Object.values(scores).reduce((a, b) => a + b, 0), good: v.good, fix: v.fix, next: v.next, at: now()});
    w.update(D('ideas', i.id), {status: 'reviewed'}); await w.commit(); go('desk'); toast('Review sent. Thank you.');
  },
  async thanks(v, f) { await setDoc(D('thanks', f.dataset.id), {expert: f.dataset.expert, from: user.uid, fromName: S.me.name, text: v.text, at: now()}); C = {}; render(); },
  async hello(v, f) {
    const mine = S.me.role === 'founder', i = mine ? S.listings[page.idea] || Object.values(S.listings).find(x => x.id === S.ideas.find(y => S.listings[y.id])?.id) : C.ideas.find(x => x.id === f.dataset.id);
    const owner = i.owner, person = mine ? f.dataset.id : user.uid, o = (await getDoc(D('users', mine ? person : owner))).data();
    if (!o) return toast('This person has left Parakh.');
    await setDoc(D('matches', i.id + '_' + person), {idea: i.id, ideaName: i.name, owner, person, members: [owner, person], names: mine ? [S.me.name, o.name] : [o.name, S.me.name], by: user.uid, hello: v.hello, status: 'asked', tasks: Array(6).fill(false), started: null, at: now()});
    asking = ''; render(); toast('Request sent. You can talk once they say yes.');
  },
  async message(v, f) { f.reset(); try { await addDoc(collection(db, 'matches', f.dataset.id, 'messages'), {from: user.uid, text: v.text, at: now()}); } catch (e) { if ($('text') && !$('text').value) $('text').value = v.text; throw e; } },
  async rating(v, f, fd, end) {
    const id = f.dataset.id; await setDoc(D('matches', id, 'ratings', user.uid), {...Object.fromEntries(QR.map(q => [q[0], +v[q[0]]])), decision: end, at: now()});
    await settle(id); C = {}; render();
  },
  async proof(v) {
    const k = [0, 1, 2], degrees = k.map(n => ({title: v['d-title-' + n], place: v['d-place-' + n], year: v['d-year-' + n]})).filter(d => d.title), links = k.map(n => v['l-' + n]).filter(Boolean), testimonials = k.map(n => ({text: v['q-text-' + n], who: v['q-who-' + n]})).filter(t => t.text);
    if (testimonials.some(t => !t.who)) return toast('Say who gave each testimonial.');
    if (!degrees.length && !links.length) return toast('Add at least one degree or one link to your work.');
    await setDoc(D('credentials', user.uid), {field: v.field, years: num(v.years), degrees, links, testimonials, v: (S.cred?.v || 0) + 1, at: now()}); shown = ''; render(); toast('Sent for checking. You can add certificate photos below.');
  },
  async approve(v, f, fd) {
    const id = f.dataset.id, c = C.check.list.find(x => x.id === id), checked = fd.getAll('checked-' + id); if (!checked.length) return toast('Tick what you checked.');
    const w = writeBatch(db); w.set(D('experts', id), {v: +f.dataset.v, checked, name: c.u?.name || '', field: c.field, years: c.years, at: now()}); w.delete(D('refusals', id)); await w.commit(); C = {}; shown = ''; render(); toast('Approved.');
  },
  async refuse(v, f) { const id = f.dataset.id; await setDoc(D('refusals', id), {v: +f.dataset.v, note: v['note-' + id], at: now()}); C = {}; shown = ''; render(); toast('Sent back.'); },
  async report(v, f) { await addDoc(collection(db, 'reports'), {by: user.uid, about: f.dataset.id, name: f.dataset.name, text: v.why, at: now()}); asking = ''; render(); toast('Report sent.'); }
};
async function run(fn) {
  try { await fn(); } catch (e) {
    console.error(e.code || e); if (/popup-closed|cancelled/.test(e.code || '')) return;
    toast(e.code === 'permission-denied' ? 'That is not allowed right now. Reload the page and try again.' : 'That did not work. Check your connection and try again.');
  }
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  b.disabled = true; run(() => act[b.dataset.act](b)).finally(() => b.disabled = false);
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, fd = new FormData(f), v = Object.fromEntries([...fd].map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x])), end = e.submitter?.value;
  const empty = [...f.querySelectorAll('input[required]:not([type=radio]),textarea[required]')].find(x => !x.value.trim()); if (empty) { empty.focus(); return toast('Please fill this in first.'); }
  if (f.dataset.busy) return; f.dataset.busy = 1; run(() => forms[f.dataset.form](v, f, fd, end)).finally(() => delete f.dataset.busy);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.task != null) { const m = S.matches.find(x => x.id === t.dataset.id); run(() => updateDoc(D('matches', m.id), {tasks: m.tasks.map((x, k) => k === +t.dataset.task ? t.checked : x)})); }
  if (t.dataset.rolePick != null) { page.role = t.value; const old = shown; shown = shown && page.v + (page.id || '') + t.value; if (old) render(); }
  if (t.dataset.photo && t.files[0]) run(async () => {
    if (!S.cred) { t.value = ''; return toast('Send your details above first, then add photos.'); }
    const image = await shrink(t.files[0]); if (!image) return toast('This photo could not be opened. Try a JPG or PNG.');
    await setDoc(D('credentials', user.uid, 'proofs', t.dataset.photo), {title: 'Certificate photo', image, at: now()}); C = {}; render(); toast('Photo saved.');
  });
});
async function shrink(file) {
  let img; try { img = await createImageBitmap(file); } catch { return ''; }
  for (const [side, q] of [[1600, .8], [1300, .7], [1000, .6]]) {
    const s = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const u = c.toDataURL('image/jpeg', q); if (u.length <= 900000) return u;
  }
  return '';
}
addEventListener('hashchange', () => { page = {}; render(); });
if (ready) onAuthStateChanged(auth, u => { stops.forEach(f => f()); stops = []; S = blank(); C = {}; page = {}; shown = ''; openChat(''); user = u; if (u) start(u.uid); render(); });
else render();
