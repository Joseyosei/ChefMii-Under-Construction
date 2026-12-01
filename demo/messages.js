// Local interactive messaging prototype. No real chef delivery or shared account access.
import { CHEFS } from './data.js';
const KEY='chefmii_demo_conversations_v1';
const LIMIT=1000, THREAD_LIMIT=100;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const known=id=>CHEFS.some(c=>c.id===id);
const validText=s=>typeof s==='string'&&s.trim().length>0&&s.length<=LIMIT&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s);
export function readThreads(storage=localStorage){
 const raw=storage.getItem(KEY);
 if(!raw)return {};
 const parsed=JSON.parse(raw);
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Conversation storage is invalid.');
 const out={};
 for(const c of CHEFS){
  if(!Array.isArray(parsed[c.id]))continue;
  out[c.id]=parsed[c.id].filter(m=>m&&['customer','chef'].includes(m.role)&&validText(m.text)&&typeof m.id==='string'&&Number.isFinite(Date.parse(m.at))).slice(-THREAD_LIMIT);
 }
 return out;
}
export function appendMessage(id,role,text,storage=localStorage){
 if(!known(id)||!['customer','chef'].includes(role)||!validText(text))throw Error('Enter a message of 1 to 1,000 characters.');
 const threads=readThreads(storage), thread=threads[id]||[];
 if(role==='chef'&&!thread.some(m=>m.role==='customer'))throw Error('Start a customer conversation first.');
 if(thread.length>=THREAD_LIMIT)throw Error('This demo conversation is full. Clear it to start again.');
 const item={id:crypto.randomUUID(),role,text:text.trim(),at:new Date().toISOString()};
 threads[id]=[...thread,item];storage.setItem(KEY,JSON.stringify(threads));return item;
}
const getThreads=()=>{try{return {threads:readThreads(),error:''}}catch{return {threads:{},error:'Browser conversation storage is unavailable. Try allowing local storage.'}}};
const route=(id,chef)=>'#/messages'+(id?'/'+encodeURIComponent(id):'')+(chef?'?view=chef':'');
const stamp=at=>{try{return new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'}).format(new Date(at));}catch{return ''}};
const prompts=['Are you available for my event?','Can you customise the menu?','How much would it cost for my guests?'];
function threadList(threads,selected,chef){
 return CHEFS.filter(c=>!chef||threads[c.id]?.length).map(c=>{
  const msgs=threads[c.id]||[], last=msgs.at(-1);
  return '<a class="cm-chat-thread'+(selected===c.id?' active':'')+'" href="'+route(c.id,chef)+'" '+(selected===c.id?'aria-current="page"':'')+'><img src="'+esc(c.photo)+'" alt=""><span><b>'+esc(chef?'Customer for '+c.name:c.name)+'</b><small>'+esc(last?last.text.slice(0,72):c.cuisine.join(' · '))+'</small></span>'+(last&&last.role===(chef?'customer':'chef')?'<span class="cm-chat-dot" aria-label="Latest message from other participant"></span>':'')+'</a>';
 }).join('')||'<p class="cm-chat-empty">No conversations yet. Start one from the customer view.</p>';
}
function messagesMarkup(msgs,chef){
 if(!msgs.length)return '<div class="cm-chat-empty"><b>Start a conversation</b><p>Ask about menus, availability or event pricing using a fictional example.</p></div>';
 return msgs.map(m=>'<div class="cm-chat-message '+(m.role===(chef?'chef':'customer')?'own':'other')+'"><span>'+esc(m.role==='chef'?'Demo chef':'Customer')+'</span><p>'+esc(m.text)+'</p><time>'+esc(stamp(m.at))+' · Demo</time></div>').join('');
}
export function messagesPage(id,q={}){
 const chef=q.view==='chef', {threads,error}=getThreads();
 const active=known(id)?id:(chef?CHEFS.find(c=>threads[c.id]?.length)?.id:CHEFS.find(c=>threads[c.id]?.length)?.id);
 const c=CHEFS.find(x=>x.id===active),msgs=threads[active]||[];
 const canSend=!!c&&(!chef||msgs.some(m=>m.role==='customer'));
 return '<section class="cm-chat-page"><div class="wrap"><div class="cm-chat-title"><div><p class="eyebrow">ChefMii · Messages</p><h1>'+ (chef?'Chef inbox preview':'Message your chef')+'</h1><p class="muted">Discuss menus, dates and special occasions before requesting a booking.</p></div><a class="btn btn-outline" href="#/chefs">Browse chefs</a></div><div class="cm-chat-notice"><b>Interactive demo — no live delivery</b><p>All chef profiles are fictional. Messages are saved only in this browser; the chef inbox is a separate preview of the same demo. Do not share personal details, addresses, payment or health information.</p><a href="'+route(active,!chef)+'">'+(chef?'Switch to customer view':'Open chef inbox preview')+' →</a></div><div class="cm-chat-layout" data-chat-root data-mode="'+(chef?'chef':'customer')+'" data-active="'+esc(active||'')+'"><aside class="cm-chat-sidebar"><h2>'+ (chef?'Demo inbox':'Your conversations')+'</h2><div id="cmChatList">'+threadList(threads,active,chef)+'</div></aside><section class="cm-chat-main" aria-label="Conversation panel">'+(c?'<header class="cm-chat-header"><img src="'+esc(c.photo)+'" alt=""><div><b>'+esc(chef?'Customer · '+c.name:c.name)+'</b><small>'+esc(c.cuisine.join(' · '))+' · Demo profile</small></div><a href="#/chef/'+esc(c.id)+'">Profile</a></header><div class="cm-chat-log" id="cmChatLog" role="log" aria-label="Conversation" aria-live="polite">'+messagesMarkup(msgs,chef)+'</div><div class="cm-chat-bottom">'+(!chef?'<div class="cm-chat-prompts">'+prompts.map(p=>'<button type="button" data-chat-prompt="'+esc(p)+'">'+esc(p)+'</button>').join('')+'</div>':'')+(canSend?'<form id="cmChatForm"><label for="cmChatText">'+(chef?'Write a demo chef reply':'Write a message')+'</label><textarea id="cmChatText" name="message" maxlength="1000" rows="3" required placeholder="'+(chef?'Type a sample reply…':'Ask about your celebration…')+'"></textarea><div class="cm-chat-actions"><small id="cmChatCount">0 / 1,000</small><button class="btn btn-primary" type="submit">'+(chef?'Save demo reply':'Send demo message')+'</button></div></form>':'<p class="muted small">A customer needs to start this conversation before a demo chef can reply.</p>')+'<p id="cmChatStatus" role="status" class="small muted">'+esc(error)+'</p><div class="cm-chat-footer"><a href="#/request?chef='+esc(c.id)+'">Request a booking →</a><button type="button" id="cmChatClear" class="linkdanger" '+(!msgs.length?'disabled':'')+'>Clear conversation</button></div></div>':'<div class="cm-chat-placeholder"><h2>'+ (chef?'Your demo inbox is empty':'Choose a chef to start')+'</h2><p class="muted">'+(chef?'Use the customer view to create a message, then come back here to reply.':'Select one of the chefs on the left and start a conversation.')+'</p><a class="btn btn-primary" href="'+(chef?route('',false):'#/chefs')+'">'+(chef?'Customer view':'Explore chefs')+'</a></div>')+'</section></div></div></section>';
}
let clean=()=>{};
export function stopMessages(){clean();clean=()=>{};}
export function bindMessages(rerender){
 const root=$('[data-chat-root]');if(!root)return;
 const id=root.dataset.active,chef=root.dataset.mode==='chef',form=$('#cmChatForm'),field=$('#cmChatText'),status=$('#cmChatStatus');
 const refresh=()=>{if(!root.isConnected)return;const {threads,error}=getThreads();$('#cmChatList').innerHTML=threadList(threads,id,chef);const log=$('#cmChatLog');if(log){log.innerHTML=messagesMarkup(threads[id]||[],chef);log.scrollTop=log.scrollHeight;}const clear=$('#cmChatClear');if(clear)clear.disabled=!threads[id]?.length;if(error&&status)status.textContent=error;};
 const onStorage=e=>{if(e.key===KEY||e.key===null){if(chef&&!form&&id&&getThreads().threads[id]?.length)rerender();else refresh();}};
 window.addEventListener('storage',onStorage);clean=()=>window.removeEventListener('storage',onStorage);
 if(field){field.oninput=()=>$('#cmChatCount').textContent=field.value.length.toLocaleString('en-GB')+' / 1,000';root.querySelectorAll('[data-chat-prompt]').forEach(b=>b.onclick=()=>{field.value=b.dataset.chatPrompt;field.oninput();field.focus();});}
 if(form)form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;try{appendMessage(id,chef?'chef':'customer',field.value);field.value='';field.oninput();refresh();status.textContent='Saved on this device. No real message was delivered.';field.focus();}catch(x){status.textContent=x.message||'Unable to save message.';}};
 const clear=$('#cmChatClear');if(clear)clear.onclick=()=>{if(!confirm('Clear this demo conversation from this browser?'))return;try{const threads=readThreads();delete threads[id];localStorage.setItem(KEY,JSON.stringify(threads));rerender();}catch{status.textContent='Unable to clear this conversation.';}};
 refresh();
}

