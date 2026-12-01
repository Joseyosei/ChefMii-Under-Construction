import { CHEFS, CUISINES, OCCASIONS, AREAS, FEE } from './data.js';
import { messagesPage, bindMessages, stopMessages } from './messages.js';
import { recommendLocal, summariseIntent } from './agent.js';
import { mountMonitor } from './monitor-ui.js';
import { mountSupport } from './support-ui.js';
import { auth, tvPage, bindTv, stopTv, signupPage, bindSignup, loginPage, bindLogin, dashboardPage, bindDashboard } from './chefs-area.js';

const CHEF_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSfwKH4BPHk4PS9OFk5tmeU3t1C-YFD4oieRsf6PxRnTDeTtQQ/viewform';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '£' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 });
const from = c => Math.min(...c.menus.map(m => m.p));
const initials = n => n.replace('Chef ', '').slice(0, 1);

/* ---------- icons (stroke, 24px) ---------- */
const I = {
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  fork: '<path d="M6 3v7a2 2 0 0 0 2 2v9M10 3v7a2 2 0 0 1-2 2M8 3v6M16 21V3c-2 1.5-3 4-3 7v3h3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  shield: '<path d="M12 3 5 6v5c0 4.6 3 8.5 7 10 4-1.5 7-5.4 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  hat: '<path d="M7 18h10v3H7zM6 14.5A4.5 4.5 0 0 1 7.6 6a5 5 0 0 1 8.8 0A4.5 4.5 0 0 1 18 14.5V18H6z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>'
};
const ic = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

/* ---------- consent (UK GDPR + PECR) ---------- */
const CONSENT_KEY = 'chefmii_consent_v1';
const consent = {
  get() { try { return JSON.parse(localStorage.getItem(CONSENT_KEY)); } catch { return null; } },
  set(prefs) { const v = { necessary: true, preferences: !!prefs.preferences, analytics: !!prefs.analytics, date: new Date().toISOString(), version: 1 }; try { localStorage.setItem(CONSENT_KEY, JSON.stringify(v)); } catch {} if (!v.preferences) try { localStorage.removeItem('chefmii_last_search'); } catch {} return v; },
  allows(k) { const c = consent.get(); return !!(c && c[k]); }
};
function cookieBanner() {
  if (consent.get()) { $('#cookieRoot').innerHTML = ''; document.body.classList.remove('cookie-open'); return; }
  document.body.classList.add('cookie-open');
  $('#cookieRoot').innerHTML = `<div class="cookie" role="dialog" aria-labelledby="ckT" aria-live="polite">
    <h3 id="ckT">Cookies on ChefMii</h3>
    <p>We use strictly necessary storage to make the site work, like keeping your booking request and remembering this choice. With your permission we also remember your last search. We do not use advertising cookies. <a href="#/cookies">Cookie policy</a></p>
    <div class="acts"><button class="btn btn-primary" data-ck="all">Accept all</button><button class="btn btn-outline" data-ck="reject">Reject non-essential</button><button class="btn btn-ghost wide" data-ck="manage">Manage preferences</button></div></div>`;
  $('#cookieRoot').querySelectorAll('[data-ck]').forEach(b => b.onclick = () => {
    const k = b.dataset.ck;
    if (k === 'all') { consent.set({ preferences: true, analytics: true }); cookieBanner(); }
    else if (k === 'reject') { consent.set({ preferences: false, analytics: false }); cookieBanner(); }
    else cookieModal();
  });
}
function cookieModal() {
  const c = consent.get() || { preferences: false, analytics: false };
  const root = document.createElement('div'); root.className = 'modal-bg'; root.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cmT">
    <div style="display:flex;justify-content:space-between;align-items:center"><h3 id="cmT" style="font-family:var(--sans);font-size:20px;margin:0">Cookie preferences</h3><button class="btn btn-ghost" id="cmX" aria-label="Close" style="padding:8px">${ic('x')}</button></div>
    <div class="opt"><div><b>Strictly necessary</b><p>Keeps the site working: your cookie choice and booking requests you send from this device. Always on.</p></div><label class="switch"><input type="checkbox" checked disabled><span></span></label></div>
    <div class="opt"><div><b>Preferences</b><p>Remembers your last search (area, cuisine, guests) so you do not type it again.</p></div><label class="switch"><input type="checkbox" id="ckP" ${c.preferences ? 'checked' : ''}><span></span></label></div>
    <div class="opt"><div><b>Analytics</b><p>Helps us understand which pages are used. Not active in this prototype; nothing is loaded even if switched on.</p></div><label class="switch"><input type="checkbox" id="ckA" ${c.analytics ? 'checked' : ''}><span></span></label></div>
    <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><button class="btn btn-primary" id="ckSave">Save choices</button><button class="btn btn-outline" id="ckRej">Reject non-essential</button></div></div>`;
  document.body.appendChild(root);
  const close = () => { root.remove(); cookieBanner(); };
  root.querySelector('#cmX').onclick = close; root.onclick = e => { if (e.target === root) close(); };
  root.querySelector('#ckSave').onclick = () => { consent.set({ preferences: root.querySelector('#ckP').checked, analytics: root.querySelector('#ckA').checked }); close(); };
  root.querySelector('#ckRej').onclick = () => { consent.set({}); close(); };
}

/* ---------- storage ---------- */
let mem = [];
const store = {
  get() { try { return JSON.parse(localStorage.getItem('chefmii_requests') || '[]'); } catch { return mem; } },
  set(v) { mem = v; try { localStorage.setItem('chefmii_requests', JSON.stringify(v)); } catch {} }
};
const lastSearch = {
  get() { if (!consent.allows('preferences')) return {}; try { return JSON.parse(localStorage.getItem('chefmii_last_search') || '{}'); } catch { return {}; } },
  set(v) { if (consent.allows('preferences')) try { localStorage.setItem('chefmii_last_search', JSON.stringify(v)); } catch {} }
};

/* ---------- shared pieces ---------- */
function cover(c) {
  return c.photo ? `<img src="${c.photo}" alt="${esc(c.name)} (demo profile)" loading="lazy">`
    : `<div class="dish" style="--tone:${c.tone}">${esc(c.dishes[0])}</div>`;
}
function avatar(c, size = 44) {
  return c.photo ? `<img class="avatar" style="width:${size}px;height:${size}px" src="${c.photo}" alt="">`
    : `<span class="avatar" style="width:${size}px;height:${size}px;background:${c.tone}">${initials(c.name)}</span>`;
}
function chefCard(c, guests = null) {
  return `<a class="card" href="#/chef/${c.id}${guestQuery(guests)}">
    <div class="cover">${cover(c)}<span class="pill">${ic('shield')}Verified</span>${c.clip ? '<span class="vidtag">Cooking video</span>' : ''}<span class="demo-tag">Demo profile</span><span class="play" aria-hidden="true"></span></div>
    <div class="cbody"><div class="top"><h3>${esc(c.name)}</h3><span class="rate"><span class="s">★</span> <b>${c.rating.toFixed(1)}</b> <span class="muted">(${c.reviews})</span></span></div>
      <div class="meta">${esc(c.cuisine.join(' and '))} · ${esc(c.area)}</div>
      <div class="meta">${esc(c.dishes.slice(0, 3).join(', '))}</div>
      <div class="from">From <b>${money(from(c))}</b> per guest <span class="muted">· min ${c.min}</span></div></div></a>`;
}
const AREA_OPTIONS = Object.keys(AREAS);
const MAX_GUESTS = 300;
function exactGuests(value) {
  const raw=String(value??'').trim();
  if(!/^\d+$/.test(raw))return null;
  const n=Number(raw);return Number.isSafeInteger(n)&&n>=1&&n<=MAX_GUESTS?n:null;
}
function guestParam(value){const n=exactGuests(value);return n===null?'':'&amp;guests='+n;}
function guestQuery(value){const n=exactGuests(value);return n===null?'':'?guests='+n;}
function searchPanel(v = {}, compact = false) {
  const g = exactGuests(v.guests) ?? '';
  return `<form class="search ${compact ? 'compact' : ''}" id="searchForm" role="search" aria-label="Find chefs">
    <div class="field" onclick="this.querySelector('input').focus()"><label for="sLoc">Location</label><div class="ctl">${ic('pin', 'ic')}<input id="sLoc" name="location" list="areaList" placeholder="e.g. Peckham, E15, East London" value="${esc(v.location || '')}" autocomplete="off"></div>
      <datalist id="areaList">${AREA_OPTIONS.map(a => `<option value="${a}">`).join('')}</datalist></div>
    <div class="field"><label for="sCui">Cuisine style</label><div class="ctl">${ic('fork', 'ic')}<select id="sCui" name="cuisine"><option value="">Any West African</option>${CUISINES.map(c => `<option ${v.cuisine === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>${ic('chev', 'chev')}</div>
    <div class="field"><label for="sGst">Number of guests</label><div class="ctl">${ic('users', 'ic')}<input id="sGst" name="guests" type="number" inputmode="numeric" min="1" max="${MAX_GUESTS}" step="1" placeholder="e.g. 17" value="${g}" aria-describedby="sGstHelp"></div><span class="sr" id="sGstHelp">Enter your exact guest count, or leave blank for any size. 1 to ${MAX_GUESTS} guests.</span></div>
    <button class="btn btn-primary go" type="submit">${ic('search')}Find chefs</button></form>`;
}
function bindSearch() {
  const f = $('#searchForm'); if (!f) return;
  $('#sGst').oninput=()=>$('#sGst').setCustomValidity('');
  f.onsubmit = e => { e.preventDefault(); if(!f.reportValidity())return; const d = Object.fromEntries(new FormData(f).entries()); if(d.guests && exactGuests(d.guests)===null){const field=$('#sGst');field.setCustomValidity('Enter a whole number from 1 to '+MAX_GUESTS+'.');field.reportValidity();return;} d.guests=exactGuests(d.guests)?.toString()||''; lastSearch.set(d);
    const q = new URLSearchParams(Object.entries(d).filter(([key, x]) => x || key==='guests')).toString(); location.hash = '#/chefs' + (q ? '?' + q : ''); };
}

/* ---------- concierge (AI agent) ---------- */
const PROMPTS = ['Naming ceremony for 30 in Lewisham, Nigerian food, about £35 a head', 'Ghanaian engagement party, 40 guests, North London, waakye and banku', '15 people for my mum\'s birthday in E15, one guest has a nut allergy', 'Christmas dinner for 12, Igbo food, some vegetarians'];
function conciergeBox(id = 'cg') {
  return `<div class="cbox"><label for="${id}Txt" class="sr">Describe your celebration</label>
    <textarea id="${id}Txt" placeholder="Tell me about your celebration: occasion, guests, area, food you love, budget, allergies"></textarea>
    <div class="prompts">${PROMPTS.map(p => `<button type="button" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <div class="row"><span class="agent-mark"><span class="dot"></span>ChefMii concierge · checks every pick against verified chefs</span><button class="btn btn-primary" id="${id}Go">${ic('hat')}Recommend chefs</button></div>
    <div id="${id}Out" aria-live="polite"></div></div>`;
}
async function askAgent(text, filters) {
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 20000);
    const r = await fetch('/api/recommend', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, filters }), signal: ctrl.signal });
    clearTimeout(t); if (!r.ok) throw new Error(r.status); return await r.json();
  } catch (e) { const out = recommendLocal(text, filters); out.trace.unshift({ step: 'offline', detail: 'Server agent unreachable, ran the same agent in your browser' }); return out; }
}
function renderAnswer(out) {
  const picks = out.picks.map((p, k) => { const c = CHEFS.find(x => x.id === p.id); const mi = Math.max(0, c.menus.findIndex(m => m.n === p.quote.menu));
    return `<div class="pick"><span class="rank">${k + 1}</span><div><div class="who">${avatar(c)}<div><a href="#/chef/${c.id}${guestQuery(p.quote.guests)}" style="font-weight:700;font-size:17px;text-decoration:none">${esc(c.name)}</a><div class="meta">${esc(c.cuisine.join(' and '))} · ${esc(c.area)}</div></div></div>
      <ul>${p.reasons.slice(0, 4).map(r => `<li>${ic('check')}${esc(r)}</li>`).join('')}</ul></div>
      <div class="price">${esc(p.quote.menu)}<b>${money(p.quote.total)}</b>${p.quote.guests} guests incl. fee<br><a class="btn btn-primary" style="margin-top:8px;padding:9px 14px;font-size:14px" href="#/request?chef=${c.id}&menu=${mi}&guests=${p.quote.guests}">Request</a><a class="btn btn-outline small" style="margin-top:8px" href="#/messages/${c.id}">Message chef</a></div></div>`; }).join('');
  const allergy = out.intent?.allergy ? `<div class="alert"><b>Allergy check:</b> you mentioned ${esc(out.intent.allergy === 'unspecified' ? 'an allergy' : 'a ' + out.intent.allergy + ' allergy')}. Your chef will confirm every dish before you book. ChefMii never promises a dish is safe.</div>` : '';
  const eng = out.engine === 'claude' ? `AI model (${esc(out.model)}) with tool use, verified against the catalogue` : 'Rules agent: same tools and verifier, no AI model connected yet';
  return `<div class="answer"><div class="msg">${esc(out.message)}</div><div class="understood"><b>I understood:</b> ${esc(summariseIntent(out.intent))}</div>${allergy}
    ${picks || '<div class="empty">No chef fits yet. <a href="#/request">Send a request</a> and we will find one.</div>'}
    ${out.dishes?.length ? `<p class="small muted" style="margin-top:10px"><b>Dishes that suit this occasion:</b> ${out.dishes.map(esc).join(', ')}</p>` : ''}
    <details class="trace"><summary>How the agent decided</summary><ol>${out.trace.map(t => `<li><b>${esc(t.step)}</b>: ${esc(t.detail)}</li>`).join('')}</ol><p style="margin-top:8px">Engine: ${eng}.</p></details></div>`;
}
function bindConcierge(id = 'cg', seed = '') {
  const txt = $('#' + id + 'Txt'), out = $('#' + id + 'Out'); if (!txt) return;
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { txt.value = b.dataset.p; run(); });
  const run = async () => { const t = txt.value.trim(); if (!t) { txt.focus(); return; }
    out.innerHTML = '<div class="loading"><i></i><i></i><i></i> Checking verified chefs, menus and prices</div>';
    const res = await askAgent(t, {}); out.innerHTML = renderAnswer(res); };
  $('#' + id + 'Go').onclick = run;
  txt.onkeydown = e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(); };
  if (seed) { txt.value = seed; run(); }
}

/* ---------- pages ---------- */

function waitlistPage(){
  return `<section class="vip-page"><div class="wrap vip-grid">
  <div class="vip-story"><p class="eyebrow">ChefMii · Early access</p><h1>Great food.<br>Great chefs.<br><span>First in line.</span></h1>
  <p>Discover West African private chefs in London, watch their signature dishes come to life and be among the first to hear when ChefMii launches.</p>
  <div class="vip-benefits"><div><b>01</b><span>Early access to ChefMii</span></div><div><b>02</b><span>New chef and menu announcements</span></div><div><b>03</b><span>Invitations to share your feedback</span></div></div>
  <div class="vip-pictures">${CHEFS.slice(0,3).map(c=>`<img src="${esc(c.cooking||c.photo)}" alt="Illustrative cooking preview" loading="lazy">`).join('')}</div><p class="small muted">Illustrative demo imagery. Launch dates and availability are not guaranteed.</p></div>
  <div class="vip-form-card"><p class="vip-tag">VIP WAITLIST</p><h2>Save your spot.</h2><p class="muted">Free to join. No payment or password needed.</p>
  <form id="vipForm"><div class="f"><label for="vipName">First name <span class="muted">(optional)</span></label><input id="vipName" name="name" autocomplete="given-name" maxlength="80" placeholder="Your first name"></div>
  <div class="f"><label for="vipEmail">Email address</label><input id="vipEmail" name="email" type="email" autocomplete="email" maxlength="254" required placeholder="you@example.com"></div>
  <fieldset class="vip-roles"><legend>I'm interested in</legend><label><input type="radio" name="role" value="host" required checked> Booking a chef</label><label><input type="radio" name="role" value="chef" required> Joining as a chef</label><label><input type="radio" name="role" value="both" required> Both</label></fieldset>
  <div class="f vip-feedback"><label for="vipFeedback">What problem should ChefMii solve? <span class="muted">(optional)</span></label><p id="vipFeedbackHelp" class="small muted">Tell us about challenges finding, booking or working as a chef, or ideas that would make ChefMii better. Please do not include sensitive personal information.</p><textarea id="vipFeedback" name="feedback" rows="5" maxlength="1000" aria-describedby="vipFeedbackHelp vipFeedbackCount" placeholder="Share your challenges, suggestions or ideas here..."></textarea><p id="vipFeedbackCount" class="small muted" style="text-align:right;margin:4px 0 0">0 / 1,000 characters</p></div>
  <div hidden aria-hidden="true"><label>Leave blank<input name="website" tabindex="-1" autocomplete="off"></label></div>
  <div class="vip-consent"><input type="checkbox" id="vipConsent" name="consent" required><label for="vipConsent">I agree to receive ChefMii waitlist and launch updates by email. I can withdraw at any time. <a href="#/privacy">Privacy policy</a>.</label></div>
  <p id="vipError" role="alert" class="err"></p><button class="btn btn-primary vip-submit" type="submit">Join the VIP waitlist <span aria-hidden="true">→</span></button></form>
  <div id="vipSuccess" hidden tabindex="-1" role="status"><div class="vip-check" aria-hidden="true">✓</div><h2>You're on the list!</h2><p>Your waitlist registration has been received. Look out for future ChefMii launch updates.</p><a class="btn btn-outline" href="#/tv">Explore ChefMii TV</a></div>
  <p class="vip-foot">Already a chef? <a href="#/login">Sign in to Chef Studio</a>.</p></div></div></section>`;
}
function bindWaitlist(){
  const form=$('#vipForm');if(!form)return;
  const feedback=$('#vipFeedback'), feedbackCount=$('#vipFeedbackCount');
  feedback.addEventListener('input',()=>{feedbackCount.textContent=feedback.value.length.toLocaleString('en-GB')+' / 1,000 characters';});
  form.onsubmit=async e=>{
    e.preventDefault();if(!form.reportValidity())return;
    const data=Object.fromEntries(new FormData(form).entries());
    const button=form.querySelector('button[type=submit]'),err=$('#vipError');err.textContent='';button.disabled=true;button.textContent='Joining…';
    try {
      const response=await fetch('/api/waitlist',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...data,consent:data.consent==='on'}),signal:AbortSignal.timeout(18000)});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||result.ok!==true)throw new Error(result.error||'Registration could not be saved. Please try again.');
      if(!form.isConnected)return;
      form.reset();feedbackCount.textContent='0 / 1,000 characters';form.hidden=true;const success=$('#vipSuccess');success.hidden=false;success.focus();
    }catch(error){if(form.isConnected)err.textContent=error.name==='TimeoutError'?'The request timed out. Please try again.':error.message||'Please try again.';}
    finally{button.disabled=false;button.textContent='Join the VIP waitlist →';}
  };
}

function watchLanding(v) {
  return `<style>
  .watch-home{--watch-coral:#F04E37;background:#fff;color:#1c1c1e;padding:36px 0 42px}
  .watch-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(330px,440px);gap:clamp(28px,6vw,84px);align-items:center;max-width:1160px}
  .watch-intro h1{font-family:var(--sans);font-size:clamp(38px,5vw,67px);font-weight:700;line-height:1.06;letter-spacing:-.045em;margin:12px 0 18px}
  .watch-intro h1 span{color:#C93A26}
  .watch-kicker{font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#C93A26}
  .watch-intro .watch-lead{font-size:19px;line-height:1.55;color:#5f5f66;max-width:490px}
  .watch-actions{display:flex;gap:10px;flex-wrap:wrap;margin:22px 0}
  .watch-home .watch-primary{background:#C93A26;color:#fff;border:0;box-shadow:none;min-height:48px;font-weight:700}
  .watch-home .watch-primary:hover{background:#A82F1E}
  .watch-mini{display:flex;align-items:center;gap:8px;margin:20px 0;color:#5f5f66;font-size:14px}
  .watch-faces{display:flex;padding-left:4px}
  .watch-faces img{width:35px;height:35px;object-fit:cover;border-radius:50%;border:2px solid #fff;margin-left:-4px}
  .watch-panel{scroll-margin-top:86px;position:relative;min-width:0;border-radius:24px;background:#161616;overflow:hidden;color:#fff;box-shadow:0 16px 44px rgba(22,22,22,.17)}
  .watch-top{background:#161616;padding:13px 14px 10px;display:flex;flex-direction:column;gap:9px}
  .watch-topline{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .watch-topline b{font-size:18px;letter-spacing:-.02em}
  .watch-topline b span{color:#FF8C7B}
  .watch-topline small{font-size:11px;color:#e0e0e0}
  .watch-filters{display:flex;gap:6px;overflow-x:auto;scrollbar-width:thin}
  .watch-filter{flex:none;min-height:36px;padding:5px 12px;border:1px solid #777;border-radius:999px;background:#252525;color:#fff;font:500 13px var(--sans);cursor:pointer}
  .watch-filter[aria-pressed=true]{background:#C93A26;border-color:#C93A26;font-weight:700}
  .watch-feed{height:clamp(390px,62vh,610px);overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior-y:contain;scrollbar-width:thin;background:#080808}
  .watch-slide{position:relative;min-height:100%;height:100%;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden;background:#151515;isolation:isolate}
  .watch-slide[hidden]{display:none!important}
  .watch-poster,.watch-slide video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .watch-poster{z-index:-2}
  .watch-slide video{z-index:-1;pointer-events:none}
  .watch-slide video.watch-unavailable{visibility:hidden}
  .watch-slide:after{content:"";position:absolute;inset:0;z-index:0;background:linear-gradient(180deg,rgba(0,0,0,.54) 0%,transparent 29%,transparent 43%,rgba(0,0,0,.92) 100%);pointer-events:none}
  .watch-slide-top{position:absolute;inset:14px 14px auto;display:flex;justify-content:space-between;align-items:center;gap:8px;z-index:1}
  .watch-demo{background:rgba(0,0,0,.74);color:#fff;border-radius:999px;padding:6px 9px;font-size:11px;font-weight:700}
  .watch-video-tools{display:flex;gap:6px}
  .watch-video-tools button,.watch-nav button{background:#252525;color:white;border:1px solid #777;border-radius:999px;min-height:40px;min-width:42px;padding:6px 10px;font:500 13px var(--sans);cursor:pointer}
  .watch-detail{position:absolute;inset:auto 16px 18px;z-index:1;color:#fff}
  .watch-detail h2{font-family:var(--sans);font-size:29px;letter-spacing:-.02em;margin:5px 0}
  .watch-detail p{margin:0 0 6px;font-size:14px;line-height:1.45}
  .watch-detail .watch-price{font-size:18px;font-weight:700;margin:8px 0}
  .watch-detail .watch-menu{font-size:12px;color:#eee}
  .watch-bookrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}
  .watch-bookrow .watch-profile{color:#fff;font-size:14px;font-weight:500;min-height:44px;display:inline-flex;align-items:center}
  .watch-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;background:#161616}
  .watch-nav span{font-size:12px;color:#e0e0e0}
  .watch-nav button:disabled{opacity:.45;cursor:default}
  .watch-search{max-width:1160px;margin-top:32px}
  .watch-search .search{box-shadow:none;background:#f7f7f8;border-radius:18px;padding:12px}
  .watch-search .field{border-radius:13px;background:white}
  .watch-search .btn-primary{background:#C93A26}
  @media(max-width:760px){
    .watch-home{padding:22px 0 28px}
    .watch-layout{grid-template-columns:1fr;gap:20px}
    .watch-intro h1{font-size:clamp(32px,8vw,44px);max-width:520px;margin:7px 0 10px}
    .watch-intro .watch-lead{font-size:16px;margin-bottom:0}
    .watch-actions{margin:14px 0 0}
    .watch-mini{display:none}
    .watch-feed{height:clamp(400px,69svh,650px)}
    .watch-panel{max-width:460px;width:100%;margin:auto;border-radius:18px}
    .watch-search{margin-top:22px}
  }
  @media(prefers-reduced-motion:reduce){.watch-feed{scroll-behavior:auto}.watch-home *{transition:none!important}}
  </style>
  <section class="watch-home" aria-labelledby="watch-title"><div class="wrap watch-layout">
    <div class="watch-intro"><p class="watch-kicker">ChefMii TV · London</p>
      <h1 id="watch-title">Watch a chef cook. <span>Book them for your table.</span></h1>
      <p class="watch-lead">Discover West African private chefs through cooking videos. Find the dishes you love, compare menus and request a chef for your next celebration.</p>
      <div class="watch-actions"><a class="btn watch-primary" id="watchJump" href="#/tv">Watch chefs cook ${ic('arrow')}</a><a class="btn btn-outline" href="#/waitlist">Join VIP waitlist</a><a class="vip-chef-link" href="#/join">I'm a chef</a><a class="vip-chef-link" href="#/tv">Watch 2-minute episodes</a></div>
      <div class="watch-mini"><div class="watch-faces">${CHEFS.slice(0,4).map(c=>`<img src="${esc(c.photo)}" alt="" loading="lazy">`).join('')}</div><span>${CHEFS.length} demo chefs · clear prices per guest</span></div>
      <p class="small muted">Explore the prototype. Videos and profiles are demonstration content; no real bookings or payments.</p>
    </div>
    <div class="watch-panel" id="watchPanel" tabindex="-1" aria-label="ChefMii TV cooking video feed">
      <div class="watch-top"><div class="watch-topline"><b>ChefMii <span>TV</span></b><small>Watch · discover · book</small></div>
      <div class="watch-filters" role="group" aria-label="Filter by cuisine">${['All',...CUISINES].map(c=>`<button type="button" class="watch-filter" data-watch-filter="${esc(c)}" aria-pressed="${c==='All'}">${esc(c)}</button>`).join('')}</div></div>
      <div class="watch-feed" id="watchFeed" tabindex="0" aria-label="Scroll to watch more chefs">
        ${CHEFS.map(c=>{
          const mi=c.menus.findIndex(m=>m.p===from(c));
          return `<article class="watch-slide" data-watch-id="${esc(c.id)}" aria-label="${esc(c.name)}">
          <img class="watch-poster" src="${esc(c.clipPoster||c.poster||c.cooking||c.photo)}" alt="" loading="lazy">
          <video src="${esc(c.clip||c.video)}" poster="${esc(c.clipPoster||c.poster||c.cooking||c.photo)}" muted loop playsinline preload="none" aria-label="${esc(c.name)} cooking"></video>
          <div class="watch-slide-top"><span class="watch-demo">AI demo · ${esc(c.clip?'Cooking clip':'Chef introduction')}</span><div class="watch-video-tools"><button type="button" data-watch-play aria-label="Play ${esc(c.name)} video">Play</button><button type="button" data-watch-mute aria-label="Unmute ${esc(c.name)} video">Sound off</button></div></div>
          <div class="watch-detail"><p>${esc(c.cuisine.join(' & '))} · ${esc(c.area)}</p><h2>${esc(c.name)}</h2><p>${esc(c.clipCaption||c.dishes.slice(0,2).join(' · '))}</p>
          <p class="watch-price">From ${money(from(c))} per guest</p><p class="watch-menu">Minimum ${c.min} guests · booking fee shown in estimate</p>
          <div class="watch-bookrow"><a class="btn watch-primary" href="#/request?chef=${esc(c.id)}&amp;menu=${mi}&amp;guests=${c.min}">Book this chef</a><a class="watch-profile" href="#/messages/${esc(c.id)}">Message chef</a><a class="watch-profile" href="#/chef/${esc(c.id)}">View profile ›</a></div></div>
          </article>`;
        }).join('')}
      </div>
      <div class="watch-nav"><button type="button" id="watchPrev" aria-label="Previous chef">↑</button><span id="watchCount" aria-live="polite">1 / ${CHEFS.length} · Swipe for more</span><button type="button" id="watchNext" aria-label="Next chef">↓</button></div>
    </div>
  </div><div class="wrap watch-search"><p class="watch-kicker">Planning an event?</p>${searchPanel(v,true)}<p class="small muted" style="margin:12px 0 0">Not sure what to book? <a href="#/concierge">Ask the ChefMii concierge</a>.</p></div></section>`;
}
let stopWatch = () => {};
function bindWatchLanding() {
  const feed = $('#watchFeed'); if (!feed) return;
  const cards = [...feed.querySelectorAll('.watch-slide')], prev = $('#watchPrev'), next = $('#watchNext'), count = $('#watchCount');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active = null, observer, closed = false;
  const visible = () => cards.filter(c => !c.hidden);
  const updateControls = () => {
    const list=visible(), index=Math.max(0,list.indexOf(active));
    count.textContent=`${list.length?index+1:0} / ${list.length} · Swipe for more`;
    prev.disabled=index===0; next.disabled=index>=list.length-1;
  };
  const tryPlay = card => {
    if(closed||!card||card.hidden||document.hidden||card!==active||card.dataset.paused==='true') return;
    const video=card.querySelector('video');
    if(video.classList.contains('watch-unavailable')) return;
    try { const pending=video.play(); if(pending&&pending.catch)pending.catch(()=>{}); } catch {}
  };
  const activate = card => {
    if(closed||!card||card.hidden) return;
    const changed=active!==card; active=card;
    for(const item of cards)item.classList.toggle('is-current',item===card);
    for(const item of cards) if(item!==card) {const v=item.querySelector('video');v.pause();v.muted=true;}
    if(changed||card.querySelector('video').paused) tryPlay(card);
    updateControls();
  };
  const selectVisible = () => {
    const rect=feed.getBoundingClientRect();
    let best=null, max=0;
    for(const card of visible()) {
      const r=card.getBoundingClientRect();
      const h=Math.max(0,Math.min(rect.bottom,r.bottom,window.innerHeight)-Math.max(rect.top,r.top,0));
      if(h>max){max=h;best=card;}
    }
    if(best&&max>=Math.min(feed.clientHeight*.55,window.innerHeight*.55)) activate(best);
    else {for(const c of cards)c.querySelector('video').pause();}
  };
  for(const card of cards) {
    const v=card.querySelector('video'), play=card.querySelector('[data-watch-play]'), mute=card.querySelector('[data-watch-mute]');
    v.muted=true; v.defaultMuted=true;
    if(reduced)card.dataset.paused='true';
    const sync=()=>{play.textContent=v.paused?'Play':'Pause';play.setAttribute('aria-label',`${v.paused?'Play':'Pause'} ${card.getAttribute('aria-label')} video`);mute.textContent=v.muted?'Sound off':'Sound on';mute.setAttribute('aria-label',`${v.muted?'Unmute':'Mute'} ${card.getAttribute('aria-label')} video`);mute.setAttribute('aria-pressed',String(!v.muted));};
    for(const event of ['play','pause','volumechange']) v.addEventListener(event,sync);
    v.addEventListener('error',()=>{v.classList.add('watch-unavailable');v.pause();play.disabled=true;mute.disabled=true;play.textContent='Video unavailable';});
    play.onclick=()=>{if(v.paused){card.dataset.paused='false';activate(card);}else{card.dataset.paused='true';v.pause();}sync();};
    mute.onclick=()=>{v.muted=!v.muted;sync();};
    sync();
  }
  // Offset calculation via viewport rect also works with hidden filtered cards.
  const navigate=delta=>{
    const list=visible(),i=Math.max(0,list.indexOf(active)),card=list[Math.max(0,Math.min(list.length-1,i+delta))];
    if(card)feed.scrollTo({top:feed.scrollTop+card.getBoundingClientRect().top-feed.getBoundingClientRect().top,behavior:reduced?'auto':'smooth'});
  };
  prev.onclick=()=>navigate(-1);next.onclick=()=>navigate(1);
  feed.addEventListener('keydown',e=>{if(e.target!==feed)return;if(e.key==='ArrowDown'||e.key==='PageDown'){e.preventDefault();navigate(1);}if(e.key==='ArrowUp'||e.key==='PageUp'){e.preventDefault();navigate(-1);}});
  document.querySelectorAll('[data-watch-filter]').forEach(b=>b.onclick=()=>{
    const selected=b.dataset.watchFilter;
    document.querySelectorAll('[data-watch-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    for(const card of cards){const c=CHEFS.find(x=>x.id===card.dataset.watchId);card.hidden=selected!=='All'&&!c.cuisine.includes(selected);card.querySelector('video').pause();}
    feed.scrollTop=0;active=visible()[0]||null;for(const card of cards)card.classList.toggle('is-current',card===active);updateControls();selectVisible();
  });
  $('#watchJump').onclick=e=>{
    const panel=$('#watchPanel'), card=active||visible()[0];
    if(!panel||!card)return; // the link falls back to the TV route
    e.preventDefault(); panel.scrollIntoView({block:'start',behavior:'auto'});
    panel.focus({preventScroll:true});
    card.dataset.paused='false'; activate(card);
    tryPlay(card);
  };
  const onVisibility=()=>{if(document.hidden){for(const c of cards)c.querySelector('video').pause();}else selectVisible();};
  document.addEventListener('visibilitychange',onVisibility);
  feed.addEventListener('scroll',selectVisible,{passive:true});
  window.addEventListener('scroll',selectVisible,{passive:true});
  window.addEventListener('resize',selectVisible,{passive:true});
  if('IntersectionObserver' in window){observer=new IntersectionObserver(selectVisible,{threshold:[0,.25,.55,.75,1]});for(const c of cards)observer.observe(c);}
  stopWatch=()=>{closed=true;if(observer)observer.disconnect();document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('scroll',selectVisible);window.removeEventListener('resize',selectVisible);for(const c of cards)c.querySelector('video').pause();};
  active=visible()[0]||null; if(active)active.classList.add('is-current');updateControls();requestAnimationFrame(selectVisible);
}
function home() {
  const v = lastSearch.get();
  return `${watchLanding(v)}
    <section><div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Featured</p><h2>Chefs hosts love</h2></div><a class="btn btn-outline" href="#/chefs">See all chefs ${ic('arrow')}</a></div>
      <div class="grid g3">${CHEFS.slice(0, 3).map(c=>chefCard(c)).join('')}</div></div></section>
    <section class="bg-cream"><div class="wrap concierge">
      <div><p class="eyebrow">AI concierge</p><h2>Describe your party. Get the right chef.</h2>
        <p class="muted">The ChefMii concierge reads your request, searches the demo catalogue, prices menus for your guest count and explains each pick. It respects minimum guest numbers and flags allergies for a chef to confirm before a real booking.</p>
        <p class="small muted">Prototype: chefs are demo profiles.</p></div>
      ${conciergeBox('hm')}</div></section>
    <section><div class="wrap"><div class="sec-head"><div><p class="eyebrow">Occasions</p><h2>Made for West African celebrations</h2></div></div>
      <div class="occ">${[['Naming ceremony', 'Small chops, jollof, moi moi'], ['Birthday', 'Jollof, suya, plantain'], ['Engagement', 'Both families\' favourites'], ['Graduation', 'Party buffets'], ['Christmas or New Year', 'Turkey jollof, nkwobi']].map(([o, d]) => `<a href="#/concierge?q=${encodeURIComponent(o + ' for 20 guests in London')}">${o}<span>${d}</span></a>`).join('')}</div></div></section>
    ${howBlock()}
    <section style="padding-top:0"><div class="wrap"><div class="band"><div><p class="eyebrow" style="color:#F4B393">For chefs</p><h2>Cook for London's best parties. Keep 100% of your price.</h2><p>Free verified profile, we film your cooking, and payment is taken upfront. The host pays the booking fee, not you.</p><a class="btn btn-light" href="#/join">Become a ChefMii chef ${ic('arrow')}</a></div>
      <ul><li>${ic('check')}Free filming and profile set-up</li><li>${ic('check')}Paid within 48 hours of the event</li><li>${ic('check')}No exclusivity: keep your own clients</li></ul></div></div></section>
    ${faq()}`;
}
function howBlock() {
  return `<section class="bg-cream" id="how"><div class="wrap"><div class="sec-head"><div><p class="eyebrow">How it works</p><h2>Booked in three steps</h2></div></div>
    <div class="steps"><div class="step"><div class="n">1</div><h3>Watch chefs cook</h3><p>Every chef has short cooking videos, set menus and a clear price per guest.</p></div>
    <div class="step"><div class="n">2</div><h3>Send your details</h3><p>Date, guests, postcode and dietary needs. Or ask the concierge to choose for you.</p></div>
    <div class="step"><div class="n">3</div><h3>We confirm in 24 hours</h3><p>We send your chef and quote. Payment is held until after your event.</p></div></div></div></section>`;
}
function faq() {
  return `<section class="faq"><div class="wrap" style="max-width:820px"><h2>Questions</h2>
    <details><summary>How much does a chef cost?</summary><p>Chefs set their price per guest, usually £29 to £42 for party menus, including shopping, cooking, serving and clean-up. ChefMii adds a 15% booking fee. You see the total before you pay.</p></details>
    <details><summary>How do you check chefs?</summary><p>Every chef shows photo ID on a video call, is registered with their local council as a food business, is trained in food hygiene and allergens, and has public liability insurance. We record that checks were done; we never keep copies of ID.</p></details>
    <details><summary>Can you cater for allergies?</summary><p>Yes. Tell us on the request form. With your consent we share it only with your booked chef, who confirms every dish, and we delete it 30 days after your event.</p></details>
    <details><summary>Which areas do you cover?</summary><p>All of London for now.</p></details></div></section>`;
}
function chefsPage(q) {
  const v = { ...lastSearch.get(), ...q }; v.guests=exactGuests(v.guests) ?? '';
  const res = recommendLocal('', { cuisine: v.cuisine, location: v.location, guests: v.guests });
  // filter strictly by cuisine/area/guests for the list, ranked by agent score
  const intent = res.intent;
  let list = CHEFS.filter(c => (!v.cuisine || c.cuisine.includes(v.cuisine)) && (!intent.area || c.area === intent.area) && (!v.guests || +v.guests >= c.min));
  const order = recommendLocal('', { cuisine: v.cuisine, area: intent.area, guests: v.guests }).picks.map(p => p.id);
  list.sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99) || b.rating - a.rating);
  const more = list.length >= 3 ? [] : CHEFS.filter(c => !list.includes(c) && (!v.cuisine || c.cuisine.includes(v.cuisine)) && (!v.guests || +v.guests >= c.min)).slice(0, 3 - Math.min(list.length, 2) + 1);
  return `<section style="padding-top:36px"><div class="wrap"><h1 style="font-size:clamp(28px,3.6vw,42px)">West African chefs in London</h1>
    ${searchPanel(v, true)}
    <div class="toolbar"><span class="muted">${list.length} chef${list.length === 1 ? '' : 's'}${intent.area ? ' in ' + intent.area : ''}${v.cuisine ? ' · ' + v.cuisine : ''}${v.guests ? ' · ' + v.guests + ' guests' : ''} · ranked by the concierge</span>
    <a class="btn btn-ghost" href="#/concierge">Not sure? Ask the concierge ${ic('arrow')}</a></div>
    <div class="grid">${list.map(c=>chefCard(c,v.guests)).join('')}</div>
    ${!list.length ? `<div class="empty">No chef matches all of that yet. <a href="#/request">Send a request</a> and we will find one.</div>` : ''}
    ${more.length ? `<h3 style="margin:44px 0 16px">${list.length ? 'More chefs who travel across London' : 'Chefs close to what you asked for'}</h3><div class="grid">${more.map(c=>chefCard(c,v.guests)).join('')}</div>` : ''}
  </div></section>`;
}
function chefPage(id, q = {}) {
  const c = CHEFS.find(x => x.id === id); if (!c) return `<section><div class="wrap empty">Chef not found. <a href="#/chefs">See all chefs</a></div></section>`;
  const mediaMain = c.clip
    ? `<div class="video wide"><video class="reel" src="${c.clip}" poster="${c.clipPoster}" autoplay muted loop playsinline controls preload="metadata" aria-label="${esc(c.name)} cooking video"></video></div>
       <p class="small muted" style="margin:10px 2px 0"><b style="color:var(--ink)">Watch ${esc(c.name.replace('Chef ', ''))} cook:</b> ${esc(c.clipCaption)}. Tap the speaker for sound. AI-generated demo video.</p>`
    : `<div class="video"><video class="reel" src="${c.video}" poster="${c.poster}" autoplay muted loop playsinline controls preload="metadata" aria-label="${esc(c.name)} demo cooking reel"></video></div>
       <p class="small muted" style="margin:10px 2px 0">Demo reel made from AI-generated images. Real chef videos are filmed during onboarding.</p>`;
  const thumbs = [...(c.clip ? [{ u: c.poster, v: c.video, label: 'Demo reel' }] : []), { u: c.photo }, { u: c.cooking }, ...c.menus.map(m => ({ u: m.img }))].slice(0, 4);
  return `<div class="wrap profile"><div class="media">${mediaMain}
      <div class="thumbs">${thumbs.map((t, i) => `<button class="thumb" data-img="${t.u}" ${t.v ? `data-video="${t.v}"` : ''} aria-label="${t.label || 'View photo ' + (i + 1)}"><img src="${t.u}" alt="" loading="lazy">${t.v ? '<span class="tplay"></span>' : ''}</button>`).join('')}</div></div>
    <div><a class="back" href="#/chefs${guestQuery(q.guests)}">${ic('back')} All chefs</a><p class="eyebrow">${esc(c.cuisine.join(' and '))} · ${esc(c.area)}</p><h1 style="font-size:clamp(32px,4vw,48px)">${esc(c.name)}</h1>
      <div class="rate"><span class="s">★</span> <b>${c.rating.toFixed(1)}</b> <span class="muted">from ${c.reviews} reviews · demo profile</span></div>
      <div class="badges"><span class="badge">${ic('check')}ID verified</span><span class="badge">${ic('check')}Council registered</span><span class="badge">${ic('check')}Hygiene and allergen trained</span><span class="badge">${ic('check')}Insured</span></div>
      <p>${esc(c.bio)}</p><div class="tags">${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}<span class="tag">min ${c.min} guests</span></div>
      <div class="cm-profile-actions"><a class="btn btn-primary" href="#/messages/${c.id}">Message ${esc(c.name)}</a><a class="btn btn-outline" href="#/request?chef=${c.id}${guestParam(q.guests)}">Request a booking</a></div><p class="small muted">Messaging is a local interactive demo; no live chef receives messages.</p>
      <h2 style="font-size:26px;margin-top:30px">Set menus</h2>
      ${c.menus.map((m, k) => `<div class="menu">${m.img ? `<img class="mimg" src="${m.img}" alt="${esc(m.n)} (AI-generated demo photo)" loading="lazy">` : ''}<div class="mh"><h3>${esc(m.n)}</h3><span class="pp"><b>${money(m.p)}</b> / guest</span></div><ul>${m.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul><a class="btn btn-primary" href="#/request?chef=${c.id}&amp;menu=${k}${guestParam(q.guests)}">Request this menu</a></div>`).join('')}
      <p class="small muted">Price includes shopping, cooking, serving and clean-up. ChefMii booking fee of 15% is added at checkout.</p></div></div>`;
}
function conciergePage(q) {
  return `<section style="padding-top:44px"><div class="wrap concierge"><div><p class="eyebrow">AI concierge</p><h1 style="font-size:clamp(30px,4vw,46px)">Tell us about your celebration</h1>
    <p class="muted">The concierge is an agent with four tools: it searches verified chefs, reads their profiles, prices menus for your guests and suggests dishes for the occasion. A verifier then removes anything that is not a real ChefMii chef or breaks a chef's minimum guest count, and recalculates every price.</p>
    <p class="small muted">It never books or takes payment, and never promises a dish is allergen-safe: your chef confirms that.</p></div>${conciergeBox('cg')}</div></section>`;
}
function requestPage(q) {
  const d = new Date(); d.setDate(d.getDate() + 3); const minD = d.toISOString().slice(0, 10);
  return `<div class="wrap formgrid"><form id="rf" novalidate><h1 style="font-size:clamp(28px,3.6vw,42px)">Request a chef</h1><p class="muted">We reply within 24 hours with your chef and quote. Nothing to pay now.</p>
    <div class="r2"><div class="f"><label for="fChef">Chef</label><select id="fChef" name="chef"><option value="">Match me with a chef</option>${CHEFS.map(c => `<option value="${c.id}" ${q.chef === c.id ? 'selected' : ''}>${esc(c.name)} · ${esc(c.cuisine.join('/'))}</option>`).join('')}</select></div>
      <div class="f"><label for="fMenu">Menu</label><select id="fMenu" name="menu"></select></div></div>
    <div class="r2"><div class="f"><label for="fOcc">Occasion</label><select id="fOcc" name="occasion">${OCCASIONS.map(o => `<option>${o}</option>`).join('')}</select></div>
      <div class="f"><label for="fDate">Event date</label><input id="fDate" type="date" name="date" min="${minD}"></div></div>
    <div class="r2"><div class="f"><label for="fGuests">Number of guests</label><input id="fGuests" type="number" inputmode="numeric" name="guests" min="1" max="${MAX_GUESTS}" step="1" required placeholder="e.g. 17" value="${exactGuests(q.guests) ?? ''}" aria-describedby="guestHelp"><p id="guestHelp" class="small muted" style="margin:5px 0 0">Enter the exact number of guests. Chef minimums apply; large events need confirmation.</p></div>
      <div class="f"><label for="fPc">London postcode</label><input id="fPc" name="postcode" placeholder="e.g. E15 1AA" maxlength="9" autocomplete="postal-code"></div></div>
    <div class="f"><label for="fDiet">Dietary needs or allergies (optional)</label><textarea id="fDiet" name="dietary" placeholder="e.g. 2 vegetarians, 1 guest with a peanut allergy"></textarea></div>
    <div class="f check" id="consentBox" style="display:none"><input type="checkbox" id="fConsent"><label for="fConsent" style="font-weight:400;margin:0">I agree that ChefMii can use this allergy and dietary information to plan my menu and share it only with my booked chef. It is deleted 30 days after my event. I can withdraw this at any time.</label></div>
    <div class="r2"><div class="f"><label for="fName">Your name</label><input id="fName" name="name" maxlength="60" autocomplete="name"></div>
      <div class="f"><label for="fPhone">Phone number</label><input id="fPhone" name="phone" type="tel" placeholder="07..." maxlength="16" autocomplete="tel"></div></div>
    <div class="f"><label for="fNotes">Anything else?</label><textarea id="fNotes" name="notes" placeholder="Timing, kitchen size, serving style"></textarea></div>
    <p class="small muted">By sending, you agree to our <a href="#/privacy">privacy policy</a>.</p><p class="err" id="err" role="alert"></p>
    <button class="btn btn-primary" type="submit" style="width:100%;padding:15px">Send request</button></form>
    <aside><div class="sum"><h3 style="font-family:var(--sans);font-size:18px">Price estimate</h3><div id="sum"></div><p class="small muted" style="margin-top:12px">Estimate only. Your chef confirms the final quote. Payment is held until after your event.</p></div></aside></div>`;
}
function bindRequest(q) {
  const fc = $('#fChef'), fm = $('#fMenu'), fg = $('#fGuests'), fd = $('#fDiet');
  let wantMenu = q.menu;
  const calc = () => { const c = CHEFS.find(x => x.id === fc.value), g = exactGuests(fg.value); if(g===null){$('#sum').innerHTML='<p class="muted">Enter your guest count (1–'+MAX_GUESTS+') to see a price estimate.</p>';return;}
    if (!c) { $('#sum').innerHTML = `<div class="l"><span>Typical price</span><span>£29 to £42 / guest</span></div><div class="l"><span>Guests</span><span>${g}</span></div><div class="l t"><span>Estimate</span><span>${money(g * 29 * (1 + FEE))} to ${money(g * 42 * (1 + FEE))}</span></div>`; return; }
    const m = c.menus[+fm.value || 0], cp = g * m.p, fee = cp * FEE;
    $('#sum').innerHTML = `<div class="l"><b>${esc(m.n)}</b></div><div class="l"><span>${g} × ${money(m.p)}</span><span>${money(cp)}</span></div><div class="l"><span>Booking fee (15%)</span><span>${money(fee)}</span></div><div class="l t"><span>Total</span><span>${money(cp + fee)}</span></div>${g < c.min ? `<p class="err">${esc(c.name)} needs at least ${c.min} guests.</p>` : ''}`; };
  const fill = () => { const c = CHEFS.find(x => x.id === fc.value); fm.innerHTML = c ? c.menus.map((m, k) => `<option value="${k}">${esc(m.n)} · ${money(m.p)}/guest</option>`).join('') : '<option value="">Chef will suggest a menu</option>'; if (c && wantMenu != null && c.menus[wantMenu]) fm.value = wantMenu; wantMenu = null; calc(); };
  fc.onchange = fill; fm.onchange = calc; fg.oninput = calc; fd.oninput = () => { $('#consentBox').style.display = fd.value.trim() ? 'flex' : 'none'; }; fill();
  $('#rf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target).entries()); const err = [];
    if (!d.date) err.push('the event date'); if (!/^[A-Za-z]{1,2}\d/.test((d.postcode || '').trim())) err.push('a London postcode');
    if (!(d.name || '').trim()) err.push('your name'); if (!/^[+0-9 ]{10,16}$/.test((d.phone || '').trim())) err.push('a valid phone number');
    if ((d.dietary || '').trim() && !$('#fConsent').checked) err.push('your consent to use the allergy information');
    const c = CHEFS.find(x => x.id === d.chef); const guestCount=exactGuests(d.guests); if(guestCount===null)err.push('a whole guest count from 1 to '+MAX_GUESTS); if (c && guestCount!==null && guestCount < c.min) err.push(`at least ${c.min} guests for ${c.name}`);
    if (err.length) { $('#err').textContent = 'Please add ' + err.join(', ') + '.'; return; }
    const m = c ? c.menus[+d.menu || 0] : null, g = guestCount;
    const r = { id: 'CM-' + Date.now().toString(36).toUpperCase().slice(-6), created: new Date().toISOString(), status: 'New', chef: c ? c.name : 'Match me', menu: m ? m.n : '', guests: g, occasion: d.occasion, date: d.date, postcode: d.postcode.toUpperCase().trim(), dietary: d.dietary, consent: !!(d.dietary || '').trim(), name: d.name.trim(), phone: d.phone.trim(), notes: d.notes, estimate: m ? Math.round(g * m.p * (1 + FEE)) : null };
    const all = store.get(); all.unshift(r); store.set(all); location.hash = '#/done/' + r.id; };
}
function donePage(id) {
  const r = store.get().find(x => x.id === id) || mem.find(x => x.id === id);
  if (!r) return `<section><div class="wrap empty">Request not found. <a href="#/request">Start again</a></div></section>`;
  return `<div class="wrap done"><div class="tick">${ic('check')}</div><h1 style="font-size:40px">Request sent</h1><p>Thanks ${esc(r.name)}. Your reference is <b>${r.id}</b>. We will contact you within 24 hours with your chef and quote.</p>
    <p style="margin-top:20px"><a href="#/chefs">Browse more chefs</a></p></div>`;
}
function joinPage() {
  return `<section class="hero" style="background-position:center 40%"><div class="wrap" style="padding:70px 20px 60px"><p class="eyebrow" style="color:#F4B393">For chefs</p><h1>Get booked for London's best parties</h1>
    <p class="lead">Join ChefMii as a founding chef. Free verified profile, we film your cooking, and you keep 100% of your price.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-primary" href="#/signup">Create your chef account</a><a class="btn btn-light" target="_blank" rel="noopener" href="${CHEF_FORM}">Or fill in the 3-minute questionnaire</a></div></div></section>
  <section><div class="wrap"><div class="steps"><div class="step"><div class="n">100%</div><h3>Keep your price</h3><p>The host pays the ChefMii booking fee, not you.</p></div><div class="step"><div class="n">Free</div><h3>Filming and profile</h3><p>We film two short cooking clips and set up your menus and prices.</p></div><div class="step"><div class="n">48h</div><h3>Paid fast</h3><p>Payment is taken upfront and paid to you within 48 hours of the event.</p></div></div></div></section>
  <section class="bg-cream"><div class="wrap" style="max-width:900px"><p class="eyebrow">Verification</p><h2>How we verify chefs</h2><p class="muted">We check everything and keep as little as possible. We never keep copies of your ID.</p>
  <table class="tbl" style="background:#fff;border-radius:14px;overflow:hidden;margin-top:14px"><tr><th>Step</th><th>What happens</th><th>Time</th></tr>
  ${[['Apply', 'Fill in the short form', '3 min'], ['Call', '15-minute video call with ChefMii', '15 min'], ['ID check', 'Show photo ID on the call. We record that it was checked, not a copy', '5 min'], ['Food safety', 'Council food business registration, food hygiene training and allergen training (the free FSA course is fine)', '10 min'], ['Insurance', 'Public liability insurance', '5 min'], ['Taste and film', 'Cook two signature dishes; we film and agree menus', '2 to 3 hrs'], ['Go live', 'Sign the chef agreement and your profile goes live', '10 min']].map((r, i) => `<tr><td><b>${i + 1}. ${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table>
  <p class="small muted" style="margin-top:12px">Help: <a target="_blank" rel="noopener" href="https://www.food.gov.uk/business-guidance/how-to-register-a-food-business">Register a food business (FSA)</a> · <a target="_blank" rel="noopener" href="https://www.food.gov.uk/business-guidance/allergen-guidance-for-food-businesses">Allergen guidance (FSA)</a></p></div></section>`;
}
const UPDATED = '21 November 2026';
function privacyPage() {
  return `<div class="wrap legal"><p class="eyebrow">Legal</p><h1>Privacy policy</h1><p class="muted">Last updated ${UPDATED}. Draft for the ChefMii prototype; it will be reviewed before launch.</p>
  <h2>1. Who we are</h2><p>ChefMii ("we", "us") helps people in London book West African private chefs. ChefMii is run by Joseph Osei-Bonsu, East London, United Kingdom, and is not yet a registered company. We are the controller of your personal data. Contact: <a href="mailto:job.archteam4@gmail.com">job.archteam4@gmail.com</a>.</p>
  <h2>2. What we collect and why</h2>
  <table><tr><th>Data</th><th>Why</th><th>Lawful basis (UK GDPR)</th><th>How long we keep it</th></tr>
  <tr><td>Hosts: name, phone number, event date, postcode, guest count, occasion, notes</td><td>To arrange your booking and send you a quote</td><td>Contract, or steps before a contract at your request</td><td>Up to 6 years after your event for accounting and legal claims; enquiries that do not become bookings: 12 months</td></tr>
  <tr><td>Allergy and dietary information</td><td>To plan a safe menu with your chef</td><td>Your explicit consent (special category health data)</td><td>Deleted 30 days after your event</td></tr>
  <tr><td>What you type into the AI concierge</td><td>To recommend chefs and menus</td><td>Legitimate interests (helping you choose)</td><td>Not stored by us; processed only to answer you</td></tr>
  <tr><td>Chefs: name, contact details, social handle, area, cuisines, menus, prices, videos and photos</td><td>To verify chefs and show their profile</td><td>Contract; consent for using videos in marketing</td><td>While the chef is active, then up to 6 years</td></tr>
  <tr><td>Chef checks: that ID, council registration, food hygiene and allergen training and insurance were checked, with expiry dates</td><td>Safety of hosts and fraud prevention</td><td>Legitimate interests</td><td>While the chef is active, then up to 6 years. We never keep copies of ID documents</td></tr>
  <tr><td>Chef accounts: name, email, password (stored only as a secure hash), cuisine, area, profile text, prices, uploaded videos and photos</td><td>To run your chef account and show your profile and ChefMii TV videos after review</td><td>Contract</td><td>While your account is open; delete it any time from your dashboard</td></tr>
  <tr><td>VIP waitlist: email, optional first name, interest, optional feedback, consent and signup date</td><td>To register your interest, understand your suggestions and send early-access and launch updates</td><td>Consent; withdraw by contacting us</td><td>Until you withdraw or the waitlist programme ends; reviewed periodically</td></tr><tr><td>Demo conversations</td><td>Test the customer and chef messaging experience. Do not enter personal or sensitive information.</td><td>Local browser storage only; not sent to ChefMii or real chefs</td><td>Until you clear the conversation or browser data</td></tr><tr><td>Your cookie choice</td><td>To remember your choice</td><td>Legitimate interests; strictly necessary storage</td><td>12 months</td></tr></table>
  <h2>3. Who we share it with</h2><p>Your booked chef (only what they need for your event, including allergies if you consented). Service providers who host or run ChefMii for us: Vercel (website hosting), Google (forms and email), a payment provider when payments launch, and, if switched on, an AI model provider that processes concierge requests. We do not sell your data and we do not use advertising cookies.</p>
  <h2>4. International transfers</h2><p>Some providers process data outside the UK, for example in the United States. Where they do, we rely on UK adequacy regulations (including the UK-US data bridge where the provider is certified) or the UK International Data Transfer Agreement or Addendum.</p>
  <h2>5. Your rights</h2><p>You can ask to access, correct or delete your data, restrict or object to how we use it, move it to another service, and withdraw consent at any time (for example for allergy information or marketing). Contact us using the details above. We reply within one month.</p>
  <h2>6. Complaints</h2><p>Please tell us first. You can also complain to the Information Commissioner's Office: <a target="_blank" rel="noopener" href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</a>.</p>
  <h2>7. Security</h2><p>Accounts are protected with two-step sign-in, access is limited to the founder, and we collect only what we need.</p>
  <h2>8. Cookies</h2><p>See our <a href="#/cookies">cookie policy</a>.</p>
  <h2>9. This prototype</h2><p>In this prototype, booking requests are saved only in your own browser and are not sent to us. Chef profiles are demo data.</p>
  <h2>10. Changes</h2><p>We will update this page and the date above if anything changes.</p></div>`;
}
function cookiesPage() {
  return `<div class="wrap legal"><p class="eyebrow">Legal</p><h1>Cookie policy</h1><p class="muted">Last updated ${UPDATED}.</p>
  <p>Cookies and similar technologies (like your browser's local storage) store small pieces of information on your device. Under the Privacy and Electronic Communications Regulations we must tell you what we use and ask your consent for anything that is not strictly necessary (<a target="_blank" rel="noopener" href="https://ico.org.uk/for-organisations/guide-to-pecr/guidance-on-the-use-of-cookies-and-similar-technologies/">ICO guidance</a>).</p>
  <table><tr><th>Name</th><th>Type</th><th>Purpose</th><th>Category</th><th>Expires</th></tr>
  <tr><td>chefmii_consent_v1</td><td>Local storage, first party</td><td>Remembers your cookie choice</td><td>Strictly necessary</td><td>Until you change it (we ask again after 12 months)</td></tr>
  <tr><td>chefmii_requests</td><td>Local storage, first party</td><td>Keeps booking requests you send from this device so you can see your reference</td><td>Strictly necessary</td><td>Until you clear it</td></tr>
  <tr><td>chefmii_last_search</td><td>Local storage, first party</td><td>Remembers your last search (area, cuisine, guests)</td><td>Preferences (only with consent)</td><td>Until you clear it or withdraw consent</td></tr>
  <tr><td>chefmii_session</td><td>Local storage, first party</td><td>Keeps a chef logged in</td><td>Strictly necessary</td><td>Until you log out</td></tr>
  <tr><td>chefmii_chef_accounts</td><td>Local storage, first party</td><td>Prototype only: stores chef accounts in this browser (password hashed)</td><td>Strictly necessary</td><td>Until you delete your account</td></tr>
  <tr><td>chefmii_media</td><td>IndexedDB, first party</td><td>Prototype only: stores videos and photos a chef uploads</td><td>Strictly necessary</td><td>Until deleted</td></tr>
  <tr><td>None in use</td><td>-</td><td>Analytics: not active in this prototype</td><td>Analytics (only with consent)</td><td>-</td></tr></table>
  <p>We do not use advertising or tracking cookies. Fonts and images are served from our own site, so no third party sets cookies when you visit.</p>
  <p>Links to Google Forms and the ICO open other websites with their own cookie policies.</p>
  <p><button class="btn btn-primary" id="openCk">Change cookie settings</button></p></div>`;
}
function adminPage() {
  const all = store.get(), ST = ['New', 'Contacted', 'Quoted', 'Booked', 'Lost'];
  return `<section style="padding-top:40px"><div class="wrap"><h1 style="font-size:36px">Founder view</h1><p class="small muted">The Agent monitor (bottom right) is only shown on this page.</p><p class="muted">Requests sent from this device (prototype: stored in this browser only).</p>
  <div style="display:flex;gap:10px;margin:14px 0"><button class="btn btn-outline" id="csv">Export CSV</button><button class="btn btn-ghost" id="clr">Clear demo data</button></div>
  ${all.length ? `<div style="overflow-x:auto"><table class="tbl"><tr><th>Ref</th><th>Status</th><th>Event</th><th>Chef and menu</th><th>Host</th><th>Estimate</th></tr>${all.map((r, i) => `<tr><td><b>${r.id}</b><div class="muted small">${new Date(r.created).toLocaleString('en-GB')}</div></td>
   <td><select class="select" data-i="${i}">${ST.map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
   <td>${esc(r.occasion)}<div class="muted small">${esc(r.date)} · ${r.guests} guests · ${esc(r.postcode)}</div>${r.dietary ? `<div class="alert" style="margin-top:6px">ALLERGY CHECK: ${esc(r.dietary)}</div>` : ''}</td>
   <td>${esc(r.chef)}<div class="muted small">${esc(r.menu)}</div></td><td>${esc(r.name)}<div class="small"><a href="tel:${esc(r.phone.replace(/\s/g, ''))}">${esc(r.phone)}</a></div></td><td>${r.estimate ? money(r.estimate) : '-'}</td></tr>`).join('')}</table></div>` : '<div class="empty">No requests yet. Try the <a href="#/request">request form</a>.</div>'}</div></section>`;
}
function bindAdmin() {
  document.querySelectorAll('select[data-i]').forEach(s => s.onchange = () => { const a = store.get(); a[+s.dataset.i].status = s.value; store.set(a); });
  const c = $('#csv'); if (c) c.onclick = () => { const a = store.get(); if (!a.length) return; const k = Object.keys(a[0]);
    const csv = [k.join(',')].concat(a.map(r => k.map(x => '"' + String(r[x] ?? '').replace(/"/g, '""') + '"').join(','))).join('\n');
    const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); l.download = 'chefmii_requests.csv'; l.click(); };
  const x = $('#clr'); if (x) x.onclick = () => { if (confirm('Delete all demo requests on this device?')) { store.set([]); render(); } };
}

function bindChef() {
  document.querySelectorAll('.thumb').forEach(b => b.onclick = () => {
    const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.innerHTML = b.dataset.video ? `<video src="${b.dataset.video}" autoplay controls playsinline style="max-width:min(92vw,560px);max-height:86vh;border-radius:16px"></video>` : `<img src="${b.dataset.img}" alt="" style="max-width:min(92vw,1000px);max-height:86vh;border-radius:16px">`;
    bg.onclick = () => bg.remove(); document.body.appendChild(bg);
  });
}

/* ---------- progressive visual motion (never hides content) ---------- */
let stopReveal=()=>{};
function bindReveal(){
  if(!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const nodes=[...document.querySelectorAll('#app .sec-head,#app .occ a,#app .steps .step,#app .concierge .cbox,#app .band')];
  if(!nodes.length)return;
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      entry.target.classList.add('cm-revealed');observer.unobserve(entry.target);
    }
  },{threshold:.15});
  nodes.forEach(node=>observer.observe(node));
  stopReveal=()=>observer.disconnect();
}
/* ---------- router ---------- */
async function render() {
  stopWatch(); stopWatch = () => {}; stopReveal(); stopReveal=()=>{}; stopTv(); stopMessages();
  const h = location.hash.replace(/^#\/?/, ''); const [path, qs] = h.split('?'); const parts = path.split('/'); const q = Object.fromEntries(new URLSearchParams(qs || ''));
  let html, after;
  switch (parts[0]) {
    case 'waitlist': html = waitlistPage(); after = bindWaitlist; break;
    case 'messages': html = messagesPage(parts[1],q); after = () => bindMessages(render); break;
    case 'chefs': html = chefsPage(q); after = bindSearch; break;
    case 'chef': html = chefPage(parts[1],q); after = bindChef; break;
    case 'concierge': html = conciergePage(q); after = () => bindConcierge('cg', q.q || ''); break;
    case 'how': html = howBlock() + faq(); break;
    case 'request': html = requestPage(q); after = () => bindRequest(q); break;
    case 'done': html = donePage(parts[1]); break;
    case 'join': html = joinPage(); break;
    case 'privacy': html = privacyPage(); break;
    case 'cookies': html = cookiesPage(); after = () => { $('#openCk').onclick = cookieModal; }; break;
    case 'admin': html = adminPage(); after = bindAdmin; break;
    case 'tv': html = await tvPage(q); after = bindTv; break;
    case 'signup': if (auth.current()) return go('#/dashboard'); html = signupPage(); after = () => bindSignup(go); break;
    case 'login': if (auth.current()) return go('#/dashboard'); html = loginPage(); after = () => bindLogin(go); break;
    case 'dashboard': html = await dashboardPage(parts[1] || 'overview'); if (!html) return go('#/login'); after = () => bindDashboard(go, render); break;
    default: html = home(); after = () => { bindSearch(); bindConcierge('hm'); bindWatchLanding(); };
  }
  document.querySelectorAll('.modal-bg').forEach(m => m.remove());
  document.body.dataset.route = parts[0] || 'home';
  $('#app').innerHTML = html; if (after) { try { Promise.resolve(after()).catch(err=>console.error('ChefMii page controls:',err)); } catch(err) { console.error('ChefMii page controls:',err); } }
  try { bindReveal(); } catch(err) { console.warn('Optional motion unavailable',err); }
  document.querySelectorAll('.nav .links a').forEach(a => { const on = a.dataset.r === parts[0]; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c.classList.contains('on') ? 'true' : 'false'));
  if (window.__routed) $('#app').focus({ preventScroll: true }); window.__routed = true;
  const me = auth.current();
  $('#authBtns').innerHTML = me ? `<a class="btn btn-ghost" href="#/dashboard">Dashboard</a>` : `<a class="btn btn-ghost" href="#/login">Log in</a>`;
  $('#drawerAuth').innerHTML = me ? `<a href="#/dashboard">Chef dashboard</a>` : `<a href="#/login">Chef log in</a><a href="#/signup">Join as a chef</a>`;
  $('#drawer').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
  window.scrollTo({top:0,left:0,behavior:'instant'});
  document.title = ({ messages: 'Messages', waitlist: 'VIP waitlist', tv: 'ChefMii TV', signup: 'Chef sign up', login: 'Log in', dashboard: 'Chef dashboard', chefs: 'Find a chef', chef: 'Chef profile', concierge: 'AI concierge', request: 'Request a chef', join: 'For chefs', privacy: 'Privacy policy', cookies: 'Cookie policy', admin: 'Founder view', how: 'How it works' }[parts[0]] || 'Book a West African private chef in London') + ' · ChefMii';
}
$('#burger').onclick = () => { $('#drawer').style.top = Math.max(0, document.querySelector('.nav').getBoundingClientRect().bottom) + 'px'; const o = $('#drawer').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', String(o)); };
$('#cookieSettings').onclick = cookieModal;
function renderSafe(){render().catch(err=>{console.error('ChefMii route:',err); $('#app').innerHTML='<section><div class="wrap"><h1>Something went wrong</h1><p>Try opening the page again.</p><a class="btn btn-primary" href="#/">Return home</a> <a class="btn btn-outline" href="#/chefs">Browse chefs</a></div></section>';});}
function go(h) { if (location.hash === h) renderSafe(); else location.hash = h; }
window.addEventListener('hashchange', renderSafe);
renderSafe(); cookieBanner(); mountSupport(); mountMonitor();
document.querySelector('.skip').onclick = e => { e.preventDefault(); $('#app').focus(); };
