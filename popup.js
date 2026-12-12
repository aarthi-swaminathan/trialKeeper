const $ = s => document.querySelector(s);
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dt = c => { const [y, m, d] = c.split('-').map(Number); return new Date(y, m - 1, d); };
const left = c => Math.round((dt(c) - new Date(new Date().setHours(0, 0, 0, 0))) / 864e5);
const fmt = c => dt(c).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const perMonth = i => i.price * ({ month: 1, year: 1 / 12, week: 52 / 12 }[i.period] || 1);
const totals = (list, f) => { const t = {}; list.forEach(i => t[i.currency] = (t[i.currency] || 0) + f(i)); return Object.entries(t).map(([c, v]) => c + Math.round(v).toLocaleString()).join(' + ') || '0'; };
let items = [];

async function load() { items = (await chrome.storage.local.get({ items: [] })).items; render(); }
async function save() { await chrome.storage.local.set({ items }); render(); }

function render() {
  const live = items.filter(i => i.status !== 'cancelled').sort((a, b) => dt(a.charge) - dt(b.charge));
  const week = live.filter(i => left(i.charge) <= 7);
  $('#sum').textContent = live.length
    ? `${week.length} charge${week.length === 1 ? '' : 's'} in the next 7 days (${totals(week, i => i.price)}). Tracking ${totals(live, perMonth)}/month in total.`
    : 'No trials tracked yet.';
  $('#list').innerHTML = live.length ? live.map(i => {
    const d = left(i.charge), tone = d <= 1 ? 'hot' : d <= 3 ? 'warn' : '';
    return `<article class="card ${tone}"><div class="stub"><b>${Math.max(d, 0)}</b><span>${d === 1 ? 'day' : 'days'}</span></div>
      <div class="body"><h2>${esc(i.service)}</h2>
      <p>${i.price ? i.currency + i.price + '/' + i.period : 'Price not set'}, ${i.status === 'trial' ? 'trial ends' : 'renews'} ${fmt(i.charge)}${i.source === 'email' ? ', found in your inbox' : ''}</p>
      <div class="row"><button data-a="cancel" data-id="${i.id}">Cancel page</button>
      ${i.status === 'trial' ? `<button class="ghost" data-a="keep" data-id="${i.id}">Keep</button>` : ''}
      <button class="ghost" data-a="done" data-id="${i.id}">I cancelled</button>
      <button class="ghost" data-a="del" data-id="${i.id}" aria-label="Delete">✕</button></div></div></article>`;
  }).join('') : '<div class="empty">Nothing yet. Open Gmail once (use Scan inbox) and Trialkeeper fills this list from your confirmation and receipt emails.</div>';
  const saved = items.filter(i => i.saved);
  $('#saved').textContent = saved.length ? `Saved ${totals(saved, i => i.price)} by cancelling in time` : '';
}

$('#list').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const i = items.find(x => x.id === b.dataset.id); if (!i) return;
  const a = b.dataset.a;
  if (a === 'cancel') return chrome.tabs.create({ url: i.cancelUrl || `https://www.google.com/search?q=${encodeURIComponent('how to cancel ' + i.service + ' subscription')}` });
  if (a === 'keep') i.status = 'active';
  if (a === 'done') { i.saved = i.status === 'trial' && left(i.charge) >= 0; i.status = 'cancelled'; }
  if (a === 'del') items = items.filter(x => x !== i);
  save();
};

$('#add').onclick = () => { $('#form').hidden = !$('#form').hidden; };
$('#days').oninput = e => { if (+e.target.value > 0) $('#date').value = ymd(new Date(Date.now() + e.target.value * 864e5)); };
$('#form').onsubmit = e => {
  e.preventDefault();
  items.push({ id: Date.now().toString(36), service: $('#name').value.trim(), host: '', cancelUrl: $('#cancel').value, price: +$('#price').value,
    currency: $('#cur').value, period: $('#per').value, status: $('#days').value ? 'trial' : 'active', charge: $('#date').value });
  e.target.reset(); e.target.hidden = true; save();
};

async function detect() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const r = await chrome.tabs.sendMessage(tab.id, { type: 'scan' });
    if (!r || !(r.trialDays || r.price)) return;
    if (items.some(i => i.status !== 'cancelled' && i.service.toLowerCase() === r.service.toLowerCase())) return;
    $('#found').hidden = false;
    $('#found').innerHTML = `<span>${r.trialDays ? r.trialDays + '-day trial' : 'Subscription'} found on ${esc(r.service)}</span><button id="use">Track</button>`;
    $('#use').onclick = () => {
      $('#form').hidden = false; $('#found').hidden = true;
      $('#name').value = r.service; $('#price').value = r.price || ''; $('#cur').value = r.currency; $('#per').value = r.period;
      $('#cancel').value = r.cancelUrl || '';
      if (r.trialDays) { $('#days').value = r.trialDays; $('#date').value = ymd(new Date(Date.now() + r.trialDays * 864e5)); }
    };
  } catch (_) { /* page not scannable (chrome:// etc.) */ }
}
load(); detect();

$('#scan').onclick = () => chrome.tabs.create({ url: 'https://mail.google.com/mail/u/0/#search/' + encodeURIComponent('(trial OR subscription OR renews OR "will be charged" OR receipt) newer_than:90d') });
chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.items) load(); });
