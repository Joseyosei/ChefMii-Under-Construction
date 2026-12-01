// ChefMii TV, chef accounts (sign up / log in) and chef dashboard.
// PROTOTYPE: accounts and uploads are stored only in this browser (localStorage + IndexedDB).
// Production plan: Supabase Auth + Storage with row-level security.
import { CHEFS, CUISINES, AREAS } from './data.js';
import { TV_EPISODES } from './tv-episodes.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);

/* ---------- auth (local, hashed with PBKDF2) ---------- */
const USERS = 'chefmii_chef_accounts', SESSION = 'chefmii_session';
const users = { all() { try { return JSON.parse(localStorage.getItem(USERS) || '[]'); } catch { return []; } }, save(a) { localStorage.setItem(USERS, JSON.stringify(a)); } };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function hash(pw, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, key, 256));
}
export const auth = {
  current() { try { const s = JSON.parse(localStorage.getItem(SESSION)); return s && users.all().find(u => u.email === s.email) || null; } catch { return null; } },
  async signup(d) {
    const email = d.email.trim().toLowerCase(); if (users.all().some(u => u.email === email)) throw new Error('An account with this email already exists. Log in instead.');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))); const u = { id: 'c' + Date.now().toString(36), name: d.name.trim(), email, salt, hash: await hash(d.password, salt), cuisine: d.cuisine, area: d.area, bio: '', price: 30, minGuests: 10, dishes: '', created: new Date().toISOString(), checks: { applied: true } };
    users.save([...users.all(), u]); localStorage.setItem(SESSION, JSON.stringify({ email, at: Date.now() })); return u;
  },
  async login(email, pw) {
    const u = users.all().find(x => x.email === email.trim().toLowerCase()); if (!u || await hash(pw, u.salt) !== u.hash) throw new Error('Email or password is not right. Demo accounts only exist in the browser where they were created.');
    localStorage.setItem(SESSION, JSON.stringify({ email: u.email, at: Date.now() })); return u;
  },
  logout() { localStorage.removeItem(SESSION); },
  update(patch) { const a = users.all(); const i = a.findIndex(u => u.email === auth.current()?.email); if (i < 0) return; a[i] = { ...a[i], ...patch }; users.save(a); return a[i]; },
  async remove() { const me = auth.current(); if (!me) return; await media.removeAll(me.email); users.save(users.all().filter(u => u.email !== me.email)); auth.logout(); }
};

/* ---------- media store (IndexedDB) ---------- */
const DB = 'chefmii_media';
function db() { return new Promise((res, rej) => {
  let settled=false; const r=indexedDB.open(DB,1);
  const fail=err=>{if(settled)return;settled=true;clearTimeout(timer);rej(err);};
  const timer=setTimeout(()=>fail(new Error('Local media storage unavailable')),3000);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('items'))r.result.createObjectStore('items',{keyPath:'id'});};
  r.onsuccess=()=>{if(settled){r.result.close();return;}settled=true;clearTimeout(timer);res(r.result);};
  r.onerror=()=>fail(r.error);r.onblocked=()=>fail(new Error('Local media storage blocked'));
}); }
export const media = {
  async all() { try { const d = await db(); return await new Promise(r => { const q = d.transaction('items').objectStore('items').getAll(); q.onsuccess = () => { d.close(); r(q.result || []); }; q.onerror = () => { d.close(); r([]); }; }); } catch { return []; } },
  async add(item) { const d = await db(); await new Promise((r, j) => { const t = d.transaction('items', 'readwrite'); t.objectStore('items').put(item); t.oncomplete = () => {d.close();r();}; t.onerror = () => {d.close();j(t.error);}; t.onabort = () => {d.close();j(t.error||new Error('Storage transaction aborted'));}; }); },
  async remove(id) { const d = await db(); await new Promise(r => { const t = d.transaction('items', 'readwrite'); t.objectStore('items').delete(id); t.oncomplete = () => {d.close();r();}; t.onerror = () => {d.close();r();}; t.onabort = () => {d.close();r();}; }); },
  async removeAll(email) { for (const m of await media.all()) if (m.owner === email) await media.remove(m.id); }
};

/* ---------- ChefMii TV ---------- */

const BUILT_IN = CHEFS.flatMap(c => [
  ...(c.clip ? [{ id: c.id + '-clip', chef: c.id, title: c.clipCaption, kind: 'Cooking video', src: c.clip, poster: c.clipPoster, shape: 'wide' }] : []),
  { id: c.id + '-reel', chef: c.id, title: 'Meet '+c.name+': '+c.dishes[0].toLowerCase()+' and set menus', kind: 'Chef reel', src: c.video, poster: c.poster, shape: 'tall' }
]);
const tvTime=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const tvChef=ep=>CHEFS.find(c=>c.id===ep.id);
const tvMenu=ep=>({aisha:0,james:1,fatmata:0,kofi:1,adaeze:1,tunde:1}[ep.id]||0);
const tvBook=ep=>'#/request?chef='+encodeURIComponent(ep.id)+'&amp;menu='+tvMenu(ep);
const tvPrice=ep=>Math.min(...tvChef(ep).menus.map(m=>m.p));
let cleanupTv=()=>{};
export function stopTv(){cleanupTv();cleanupTv=()=>{};}
function playerMarkup(ep){
 const c=tvChef(ep);
 return '<div class="tv-player-grid"><div class="tv-screen"><video id="tvEpisodeVideo" src="'+esc(ep.src)+'" poster="'+esc(c.clipPoster||c.poster)+'" controls playsinline preload="metadata" aria-label="'+esc(ep.title)+' — narrated demonstration"></video></div><div class="tv-player-copy"><span class="tv-pill">ORIGINALS · EPISODE '+String(TV_EPISODES.indexOf(ep)+1).padStart(2,'0')+' · 2 MIN</span><h2>'+esc(ep.title)+'</h2><p class="muted">'+esc(c.name)+' · '+esc(c.cuisine.join(' & '))+' · '+esc(c.area)+'</p><p>'+esc(ep.dish)+' — discover the flavours, explore the sample menus and request a chef.</p><p><b>From £'+tvPrice(ep)+' per guest</b> · minimum '+c.min+' guests · booking fee applies</p><p class="small muted">AI-narrated demo using existing cooking clips and illustrative imagery. No real chef endorsement, availability or bookings.</p><div class="tv-ctas"><a class="btn btn-primary" href="'+tvBook(ep)+'">Book this chef (demo)</a><a class="btn btn-outline" href="#/chef/'+esc(c.id)+'">View chef profile</a><a class="btn btn-outline" href="#/messages/'+esc(c.id)+'">Message chef</a></div><p id="tvVideoError" class="tv-error" role="status" hidden>Video unavailable. <a href="'+esc(c.clip||c.video)+'" style="color:inherit;text-decoration:underline">Watch the original short clip instead.</a></p><h3 style="font-size:17px;margin:16px 0 4px">Chapters</h3><div class="tv-chapters">'+ep.chapters.map((ch,i)=>'<button type="button" class="tv-chapter" data-tv-seek="'+ep.starts[i]+'"><span>'+esc(ch[0])+'</span><time>'+tvTime(ep.starts[i])+'</time></button>').join('')+'</div><details class="tv-transcript"><summary>Read the episode transcript</summary>'+ep.chapters.map(ch=>'<p><b>'+esc(ch[0])+'</b><br>'+esc(ch[1])+'</p>').join('')+'</details></div></div>';
}
export async function tvPage(q={}){
 const me=auth.current();
 const mine=(await media.all()).filter(m=>me&&m.owner===me.email);
 const selected=TV_EPISODES.find(e=>e.id===q.chef)||TV_EPISODES[0];
 const cards=TV_EPISODES.map(ep=>{
  const c=tvChef(ep);
  return '<article class="tv-episode-card'+(ep.id===selected.id?' is-selected':'')+'" data-episode-card="'+esc(ep.id)+'" data-cuisine="'+esc(c.cuisine.join('|'))+'"><button type="button" class="tv-episode-select" data-episode="'+esc(ep.id)+'" aria-pressed="'+(ep.id===selected.id)+'"><div class="tv-episode-art"><img src="'+esc(c.cooking||c.photo)+'" alt="" loading="lazy"><span class="tvplay" aria-hidden="true"></span><span class="tv-episode-time">2:00</span></div><div class="tv-episode-text"><b>'+esc(ep.title)+'</b><small>'+esc(c.name)+' · '+esc(c.cuisine.join(' & '))+'</small></div></button><div class="tv-episode-links"><a href="#/chef/'+esc(c.id)+'">View profile</a><a href="#/messages/'+esc(c.id)+'">Message</a><a class="tv-book" href="'+tvBook(ep)+'">Book chef</a></div></article>';
 }).join('');
 const shorts=[...BUILT_IN,...mine.map(m=>({...m,local:true}))].map(it=>{
  const c=CHEFS.find(x=>x.id===it.chef), cuisine=it.local?(it.cuisine||''):c.cuisine.join('|');
  return '<button type="button" class="tvcard" data-tv="'+esc(it.id)+'" data-cuisine="'+esc(cuisine)+'"><div class="tvthumb">'+(it.local?(it.type.startsWith('image')?'<img data-blob="'+esc(it.id)+'" alt="">':'<video data-blob="'+esc(it.id)+'" muted playsinline preload="metadata"></video>'):'<img src="'+esc(it.poster)+'" alt="" loading="lazy">')+'<span class="tvplay"></span><span class="vidtag">'+(it.local?'Private upload':esc(it.kind))+'</span></div><div class="tvmeta"><b>'+esc(it.title)+'</b><span class="muted small">'+(it.local?esc(me.name)+' · only you':esc(c.name)+' · '+esc(c.cuisine.join(' & ')))+'</span></div></button>';
 }).join('');
 return '<section class="tv-originals" aria-labelledby="tvTitle"><div class="wrap"><p class="eyebrow">ChefMii TV · Season 01</p><h1 id="tvTitle">Great food.<br>Extraordinary chefs.</h1><p class="tv-lead">Six two-minute culinary stories. Discover West African food through narrated episodes, explore the chefs and take the next step towards a private dining experience.</p><div id="tvPlayerHost" tabindex="-1" data-active-episode="'+esc(selected.id)+'">'+playerMarkup(selected)+'</div><div class="tv-series-head"><div><p class="eyebrow" style="margin-bottom:6px">WATCH · DISCOVER · BOOK</p><h2>ChefMii Originals</h2><p id="tvResultCount" class="small muted" aria-live="polite">6 episodes · 2 minutes each</p></div><div class="chips" role="group" aria-label="Filter by cuisine">'+['All',...CUISINES].map(x=>'<button type="button" class="chip '+(x==='All'?'on':'')+'" data-tvf="'+esc(x)+'" aria-pressed="'+(x==='All')+'">'+esc(x)+'</button>').join('')+'</div></div><div class="tv-episode-list">'+cards+'</div></div></section><section class="tv-shorts"><div class="wrap"><div class="toolbar"><div><h2>Quick cooking clips</h2><p class="muted small">Existing AI demo reels and your private uploads.</p></div>'+(me?'<a class="btn btn-primary" href="#/dashboard/media">Upload a video</a>':'<a class="btn btn-outline" href="#/signup">Chefs: join ChefMii</a>')+'</div><div class="tvgrid">'+shorts+'</div></div></section>';
}
export async function bindTv(){
 const host=$('#tvPlayerHost');if(!host)return;
 const root=host.closest('.tv-originals');
 const cards=[...root.querySelectorAll('[data-episode-card]')];
 const clips=[...document.querySelectorAll('.tv-shorts [data-tv]')];
 const filters=[...root.querySelectorAll('[data-tvf]')];
 let closed=false, modal=null, modalTrigger=null;
 const urls=new Map();
 function closeModal(restore=true){
  if(!modal)return;modal.querySelector('video')?.pause();modal.remove();modal=null;
  if(restore)modalTrigger?.focus();modalTrigger=null;
 }
 const onKey=e=>{if(e.key==='Escape'&&modal){e.preventDefault();closeModal();}};
 document.addEventListener('keydown',onKey);
 cleanupTv=()=>{closed=true;host.querySelector('video')?.pause();closeModal(false);document.removeEventListener('keydown',onKey);for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();};
 function bindPlayer(){
  const v=host.querySelector('video'),error=host.querySelector('#tvVideoError');
  v.addEventListener('error',()=>{error.hidden=false;});
  v.addEventListener('loadedmetadata',()=>{error.hidden=true;});
  host.querySelectorAll('[data-tv-seek]').forEach(b=>b.onclick=()=>{const jump=()=>{try{v.currentTime=Math.min(Number(b.dataset.tvSeek),v.duration||120);}catch{}v.play().catch(()=>{});};if(v.readyState>=1)jump();else {v.addEventListener('loadedmetadata',jump,{once:true});v.load();}});
  return v;
 }
 bindPlayer();
 function select(ep,play=false,scroll=false){
  if(closed||!ep)return;
  if(host.dataset.activeEpisode!==ep.id){
   host.querySelector('video')?.pause();host.innerHTML=playerMarkup(ep);host.dataset.activeEpisode=ep.id;bindPlayer();
  }
  cards.forEach(card=>{const selected=card.dataset.episodeCard===ep.id;card.classList.toggle('is-selected',selected);card.querySelector('button').setAttribute('aria-pressed',String(selected));});
  try{history.replaceState(history.state,'','#/tv?chef='+encodeURIComponent(ep.id));}catch{}
  if(scroll){host.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});host.focus({preventScroll:true});}
  if(play)host.querySelector('video').play().catch(()=>{});
 }
 cards.forEach(card=>card.querySelector('button').onclick=()=>select(TV_EPISODES.find(e=>e.id===card.dataset.episodeCard),true,true));
 filters.forEach(b=>b.onclick=()=>{
  const f=b.dataset.tvf;filters.forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b));});
  const matches=el=>f==='All'||el.dataset.cuisine.split('|').includes(f);
  cards.forEach(c=>c.hidden=!matches(c));clips.forEach(c=>c.hidden=!matches(c));
  const visible=cards.filter(c=>!c.hidden);
  $('#tvResultCount').textContent=visible.length+' episode'+(visible.length===1?'':'s')+' · 2 minutes each';
  if(visible.length&&!visible.some(c=>c.dataset.episodeCard===host.dataset.activeEpisode))select(TV_EPISODES.find(e=>e.id===visible[0].dataset.episodeCard));
 });
 const owner=auth.current()?.email;const all=(await media.all()).filter(m=>owner&&m.owner===owner);
 if(closed||!host.isConnected||auth.current()?.email!==owner)return;
 const localURL=m=>{if(!urls.has(m.id))urls.set(m.id,URL.createObjectURL(m.blob));return urls.get(m.id);};
 document.querySelectorAll('.tv-shorts [data-blob]').forEach(el=>{const m=all.find(x=>x.id===el.dataset.blob);if(m)el.src=localURL(m);});
 clips.forEach(b=>b.onclick=()=>{
  const it=BUILT_IN.find(x=>x.id===b.dataset.tv)||all.find(x=>x.id===b.dataset.tv);if(!it)return;
  const c=CHEFS.find(x=>x.id===it.chef),src=it.src||localURL(it);
  host.querySelector('video')?.pause();closeModal(false);modalTrigger=b;
  modal=document.createElement('div');modal.className='modal-bg';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',it.title);
  modal.innerHTML='<div class="tvmodal" style="position:relative"><button type="button" class="tv-close" aria-label="Close video">×</button>'+((it.type||'video').startsWith('image')?'<img src="'+esc(src)+'" alt="">':'<video src="'+esc(src)+'" autoplay controls playsinline></video>')+'<div class="tvinfo"><b>'+esc(it.title)+'</b><span class="muted small">'+(c?esc(c.name)+' · AI demo':'Your private upload')+'</span>'+(c?'<div class="tv-ctas"><a class="btn btn-primary" href="#/request?chef='+esc(c.id)+'&amp;menu=0">Request '+esc(c.name)+'</a><a class="btn btn-outline" href="#/chef/'+esc(c.id)+'">View profile</a></div>':'')+'</div></div>';
  modal.onclick=e=>{if(e.target===modal)closeModal();};modal.querySelector('.tv-close').onclick=()=>closeModal();document.body.appendChild(modal);modal.querySelector('.tv-close').focus();
 });
}


/* ---------- sign up / log in ---------- */
export function signupPage() {
  return `<div class="wrap authwrap"><div class="authcard"><p class="eyebrow">For chefs</p><h1 style="font-size:34px">Create your chef account</h1>
    <p class="muted">Join ChefMii as a founding chef. It takes 2 minutes.</p>
    <form id="suf" novalidate>
      <div class="f"><label for="suName">Full name</label><input id="suName" name="name" autocomplete="name" maxlength="60"></div>
      <div class="f"><label for="suEmail">Email</label><input id="suEmail" name="email" type="email" autocomplete="email" maxlength="120"></div>
      <div class="f"><label for="suPw">Password</label><input id="suPw" name="password" type="password" autocomplete="new-password" minlength="8"><p class="small muted" style="margin:4px 0 0">At least 8 characters, with a number.</p></div>
      <div class="r2"><div class="f"><label for="suCui">Main cuisine</label><select id="suCui" name="cuisine">${CUISINES.map(c => `<option>${c}</option>`).join('')}<option>Other West African</option></select></div>
        <div class="f"><label for="suArea">Area</label><select id="suArea" name="area">${Object.keys(AREAS).map(a => `<option>${a}</option>`).join('')}</select></div></div>
      <div class="f check"><input type="checkbox" id="suOk"><label for="suOk" style="font-weight:400;margin:0">I agree to the ChefMii chef terms and have read the <a href="#/privacy">privacy policy</a>.</label></div>
      <p class="err" id="suErr" role="alert"></p>
      <button class="btn btn-primary" style="width:100%;padding:14px">Create account</button>
      <p class="small muted" style="text-align:center;margin-top:14px">Already have an account? <a href="#/login">Log in</a></p>
      <p class="small muted proto-note">Prototype: your account is stored only in this browser, with the password hashed. Do not reuse a real password.</p>
    </form></div></div>`;
}
export function bindSignup(go) {
  $('#suf').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target).entries()); const err = [];
    if (d.name.trim().length < 2) err.push('your name'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim())) err.push('a valid email');
    if (d.password.length < 8 || !/\d/.test(d.password)) err.push('a password of 8+ characters with a number'); if (!$('#suOk').checked) err.push('agreement to the terms');
    if (err.length) { $('#suErr').textContent = 'Please add ' + err.join(', ') + '.'; return; }
    try { await auth.signup(d); go('#/dashboard'); } catch (x) { $('#suErr').textContent = x.message; } };
}
export function loginPage() {
  return `<div class="wrap authwrap"><div class="authcard"><p class="eyebrow">For chefs</p><h1 style="font-size:34px">Log in</h1><p class="muted">Welcome back. Manage your profile, menus and videos.</p>
    <form id="lif" novalidate>
      <div class="f"><label for="liEmail">Email</label><input id="liEmail" name="email" type="email" autocomplete="email"></div>
      <div class="f"><label for="liPw">Password</label><input id="liPw" name="password" type="password" autocomplete="current-password"></div>
      <p class="err" id="liErr" role="alert"></p>
      <button class="btn btn-primary" style="width:100%;padding:14px">Log in</button>
      <p class="small muted" style="text-align:center;margin-top:14px">New to ChefMii? <a href="#/signup">Create a chef account</a></p>
      <p class="small muted proto-note">Prototype: accounts only work in the browser where they were created. Password reset arrives with the real login system.</p>
      <button class="btn btn-outline" type="button" id="previewChef" style="width:100%;margin-top:12px">Explore chef dashboard demo</button><p class="small muted" style="margin-top:8px">Creates a separate, private sample workspace on this device. It does not sign you into another account.</p>
    </form></div></div>`;
}
export function bindLogin(go) {
  const preview=$('#previewChef');
  if(preview)preview.onclick=async()=>{
    preview.disabled=true;preview.textContent='Opening demo…';
    try {
      // Generate a separate sample account; never sign in as an existing account.
      const token=hex(crypto.getRandomValues(new Uint8Array(12)));
      await auth.signup({name:'Demo Chef',email:'preview-'+token+'@example.invalid',password:token+'1',cuisine:'Ghanaian',area:'East London'});
      go('#/dashboard');
    } catch(err) {$('#liErr').textContent='Unable to open the local demo. Please allow browser storage and try again.';preview.disabled=false;preview.textContent='Explore chef dashboard demo';}
  };
  $('#lif').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target).entries());
    try { await auth.login(d.email, d.password); go('#/dashboard'); } catch (x) { $('#liErr').textContent = x.message; } };
}

/* ---------- dashboard ---------- */
const STEPS = [['applied', 'Apply', 'Account created'], ['call', 'Screening call', '15-minute video call with ChefMii'], ['id', 'ID check', 'Show photo ID on the call. We never keep a copy'], ['food', 'Food safety', 'Council registration, food hygiene and allergen training'], ['insurance', 'Insurance', 'Public liability insurance'], ['film', 'Taste and film', 'Cook two dishes; we film your clips'], ['live', 'Go live', 'Sign the chef agreement']];
export async function dashboardPage(tab = 'overview') {
  const me = auth.current(); if (!me) return null;
  const mine = (await media.all()).filter(m => m.owner === me.email);
  const done = STEPS.filter(s => me.checks?.[s[0]]).length;
  const profileFields = ['bio', 'dishes'].filter(k => (me[k] || '').trim()).length + (mine.length ? 1 : 0);
  const tabs = [['overview', 'Overview'], ['bookings', 'Bookings'], ['messages', 'Messages'], ['profile', 'Profile & pricing'], ['media', 'Videos & photos'], ['verify', 'Verification'], ['settings', 'Settings']];
  if(!tabs.some(t=>t[0]===tab))tab='overview';
  let body = '';
  if (tab === 'overview') body = `<div class="kpis"><div class="kpi"><span>Verification</span><b>${done}/7</b><small>steps done</small></div><div class="kpi"><span>Profile</span><b>${Math.round(((profileFields + 2) / 5) * 100)}%</b><small>complete</small></div><div class="kpi"><span>Videos</span><b>${mine.length}</b><small>uploaded</small></div><div class="kpi"><span>Bookings</span><b>0</b><small>this month</small></div></div>
    <div class="panel"><h3>Next steps</h3><ol class="todo">${!(me.bio || '').trim() ? '<li><a href="#/dashboard/profile">Add your bio and signature dishes</a></li>' : ''}${!mine.length ? '<li><a href="#/dashboard/media">Upload your first cooking video</a></li>' : ''}<li><a href="#/dashboard/verify">Book your screening call</a></li></ol></div>`;
  if (tab === 'profile') body = `<form id="pf" class="panel"><h3>Your public profile</h3>
    <div class="r2"><div class="f"><label>Name shown to hosts</label><input name="name" value="${esc(me.name)}" maxlength="60"></div><div class="f"><label>Main cuisine</label><select name="cuisine">${[...CUISINES, 'Other West African'].map(c => `<option ${me.cuisine === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
    <div class="r2"><div class="f"><label>Area</label><select name="area">${Object.keys(AREAS).map(a => `<option ${me.area === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div><div class="f"><label>Signature dishes</label><input name="dishes" value="${esc(me.dishes)}" placeholder="e.g. Party jollof, Asun, Moi moi" maxlength="120"></div></div>
    <div class="f"><label>Bio</label><textarea name="bio" maxlength="400" placeholder="Where you learned to cook, what you cook best, which occasions you love">${esc(me.bio)}</textarea></div>
    <div class="r2"><div class="f"><label>Price from (per guest, £)</label><input name="price" type="number" min="15" max="200" value="${me.price}"></div><div class="f"><label>Minimum guests</label><input name="minGuests" type="number" min="2" max="100" value="${me.minGuests}"></div></div>
    <p class="err" id="pfMsg"></p><button class="btn btn-primary">Save profile</button></form>`;
  if (tab === 'media') body = `<form id="mf" class="panel"><h3>Upload to ChefMii TV</h3><p class="muted small">Upload cooking videos or food photos. In this prototype, uploads remain private to your browser and are not sent for review.</p>
    <div class="drop" id="drop"><input type="file" id="mFile" accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"><p><b>Choose a video or photo</b><br><span class="small muted">MP4, MOV, WebM, JPG or PNG · up to 50 MB</span></p></div>
    <div class="r2" style="margin-top:12px"><div class="f"><label for="mTitle">Title</label><input id="mTitle" maxlength="80" placeholder="e.g. Smoky party jollof for 30"></div><div class="f"><label for="mDish">Dish</label><input id="mDish" maxlength="60" placeholder="e.g. Jollof rice"></div></div>
    <div class="f check"><input type="checkbox" id="mOk"><label for="mOk" style="font-weight:400;margin:0">This is my own content, and everyone who appears in it agreed to be filmed and shown on ChefMii.</label></div>
    <p class="err" id="mErr"></p><button class="btn btn-primary">Upload</button></form>
    <div class="panel"><h3>My videos</h3>${mine.length ? `<div class="mgrid">${mine.map(m => `<div class="mitem">${m.type.startsWith('image') ? `<img data-blob="${m.id}" alt="">` : `<video data-blob="${m.id}" muted controls playsinline preload="metadata"></video>`}<b>${esc(m.title)}</b><span class="small muted">${esc(m.dish)} · ${esc(m.status)}</span><button class="btn btn-ghost small" data-del="${m.id}">Delete</button></div>`).join('')}</div>` : '<p class="muted">No uploads yet. Add a cooking video to build your profile.</p>'}</div>`;
  if (tab === 'bookings') body = `<div class="panel"><h3>Bookings</h3><p class="muted">No booking requests yet. This local prototype does not deliver host requests to chef accounts. Live booking delivery will be enabled separately.</p>
    <table class="tbl"><tr><th>Date</th><th>Occasion</th><th>Guests</th><th>Menu</th><th>Status</th></tr><tr><td colspan="5" class="muted">Nothing yet</td></tr></table></div>`;
  if (tab === 'verify') body = `<div class="panel"><h3>Verification (${done}/7)</h3><p class="muted small">We check everything and keep as little as possible. We record that a check was done and its expiry date, never copies of your ID.</p>
    <ol class="steps7">${STEPS.map(([k, t, d]) => `<li class="${me.checks?.[k] ? 'ok' : ''}"><b>${t}</b><span class="small muted">${d}</span><em>${me.checks?.[k] ? 'Done' : 'To do'}</em></li>`).join('')}</ol>
    <a class="btn btn-primary" target="_blank" rel="noopener" href="https://docs.google.com/forms/d/e/1FAIpQLSfwKH4BPHk4PS9OFk5tmeU3t1C-YFD4oieRsf6PxRnTDeTtQQ/viewform">Book your screening call</a></div>`;
  if(tab==='messages')body=`<div class="panel"><h3>Customer messages</h3><p class="muted">Try the interactive chef inbox with sample conversations stored in this browser. These are fictional chef threads, not live customer enquiries assigned to your account.</p><a class="btn btn-primary" href="#/messages?view=chef">Open demo inbox</a> <a class="btn btn-outline" href="#/messages">Customer view</a></div>`;
  if(tab==='settings')body=`<div class="panel"><h3>Account details</h3><p class="muted">Signed in as ${esc(me.email)}. Your account and uploads exist only on this device.</p><a class="btn btn-outline" href="#/dashboard/profile">Edit profile</a></div><div class="panel"><h3>Account management</h3><p class="muted">Deleting your account removes your local profile and uploads from this browser.</p><button class="linkdanger" id="delacc">Delete my account</button></div>`;
  const symbols={overview:'▦',bookings:'▤',messages:'✉',profile:'◎',media:'▷',verify:'✓',settings:'⚙'};
  const titles={overview:'Your chef workspace',bookings:'Booking requests',messages:'Chef messages',profile:'Profile & pricing',media:'Your content',verify:'Get verified',settings:'Account settings'};
  return `<div class="chef-workspace"><div class="wrap dash"><aside class="dside"><div class="dash-brand"><b>ChefMii</b><span>CHEF STUDIO</span></div><div class="who"><span class="avatar" style="background:#C93A26">${esc(me.name.slice(0,1).toUpperCase())}</span><div><b>${esc(me.name)}</b><span class="small muted">${esc(me.cuisine)} · ${esc(me.area)}</span></div></div>
    <nav aria-label="Chef workspace">${tabs.map(([k,l])=>`<a href="#/dashboard/${k}" class="${tab===k?'on':''}" ${tab===k?'aria-current="page"':''}><span aria-hidden="true">${symbols[k]}</span>${l}</a>`).join('')}<a href="#/tv"><span aria-hidden="true">↗</span>ChefMii TV</a></nav>
    <button class="btn btn-ghost" id="logout">Log out</button></aside>
    <section class="dmain"><div class="dash-head"><div><p class="eyebrow">CHEF STUDIO / ${esc(tabs.find(t=>t[0]===tab)[1])}</p><h1>${tab==='overview'?'Welcome, '+esc(me.name.split(' ')[0]):titles[tab]}</h1><p class="muted">${tab==='overview'?'Manage your chef profile, videos and booking readiness.':'Manage your ChefMii workspace.'}</p></div><a class="btn btn-primary" href="#/dashboard/media">+ Upload content</a></div>
    <p class="dash-demo-note small">Demo workspace · your data stays in this browser. No live bookings or payments.</p>
    ${body}
    ${tab==='overview'?'<div class="panel dash-quick"><h3>Quick actions</h3><div class="dash-action-grid"><a href="#/dashboard/profile"><b>Edit profile</b><small>Update your bio, cuisine and pricing</small></a><a href="#/dashboard/media"><b>Upload a video</b><small>Manage your cooking content</small></a><a href="#/dashboard/bookings"><b>View bookings</b><small>Check your booking workspace</small></a><a href="#/dashboard/verify"><b>Verification</b><small>Review your onboarding steps</small></a></div></div>':''}
    </section></div></div>`;
}
export async function bindDashboard(go, rerender) {
  const lo = $('#logout'); if (lo) lo.onclick = () => { auth.logout(); go('#/login'); };
  const da = $('#delacc'); if (da) da.onclick = async () => { if (confirm('Delete your ChefMii account and all your uploads from this browser? This cannot be undone.')) { try { await auth.remove(); go('#/'); } catch { alert('Could not delete your account. Please try again.'); } } };
  const pf = $('#pf'); if (pf) pf.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(pf).entries()); if(!d.name.trim()||!Number.isFinite(+d.price)||+d.price<15||+d.price>200||!Number.isInteger(+d.minGuests)||+d.minGuests<2||+d.minGuests>100){$('#pfMsg').textContent='Enter a name and valid pricing and guest limits.';return;} auth.update({ ...d, name:d.name.trim(), price: +d.price, minGuests: +d.minGuests }); $('#pfMsg').style.color = 'var(--ok)'; $('#pfMsg').textContent = 'Saved.'; };
  const owner=auth.current()?.email;
  const all = (await media.all()).filter(m=>m.owner===owner);
  if(!document.querySelector('.chef-workspace')||auth.current()?.email!==owner)return;
  document.querySelectorAll('[data-blob]').forEach(el => { const m = all.find(x => x.id === el.dataset.blob); if (m) el.src = URL.createObjectURL(m.blob); });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (confirm('Delete this upload?')) { if(all.some(m=>m.id===b.dataset.del&&m.owner===auth.current()?.email)){await media.remove(b.dataset.del); rerender();} } });
  const mf = $('#mf'); if (mf) mf.onsubmit = async e => { e.preventDefault(); const f = $('#mFile').files[0]; const err = [];
    if (!f) err.push('a video or photo'); else { if (f.size > 50 * 1024 * 1024) err.push('a file under 50 MB'); if (!/^(video|image)\//.test(f.type)) err.push('a video or photo file'); }
    if (!$('#mTitle').value.trim()) err.push('a title'); if (!$('#mOk').checked) err.push('your confirmation');
    if (err.length) { $('#mErr').textContent = 'Please add ' + err.join(', ') + '.'; return; }
    const me = auth.current();
    try { await media.add({ id: 'u' + Date.now().toString(36), owner: me.email, title: $('#mTitle').value.trim(), dish: $('#mDish').value.trim(), cuisine: me.cuisine, type: f.type, blob: f, created: new Date().toISOString(), status: 'Pending review' }); rerender(); }
    catch (x) { $('#mErr').textContent = 'Could not save the file in this browser (storage may be full).'; } };
}
