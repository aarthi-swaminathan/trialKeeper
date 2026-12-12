// Shared by the page scanner (content.js) and the Gmail scanner (mail.js). Everything stays on this computer.
const UNIT = { day: 1, week: 7, month: 30 };
const CUR = { '₹': '₹', rs: '₹', 'rs.': '₹', inr: '₹', $: '$', usd: '$', '€': '€', eur: '€', '£': '£', gbp: '£' };
const PER = { month: 'month', mo: 'month', monthly: 'month', year: 'year', yr: 'year', annually: 'year', week: 'week', wk: 'week' };
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATE_SRC = `(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})\\b\\.?,?\\s*(\\d{4})?|\\b(${MONTHS})\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b,?\\s*(\\d{4})?)`;
const KW_SRC = '(?:trial\\s+(?:will\\s+)?(?:end|expire)s?|trial\\s+period\\s+ends?|charged|billed|billing\\s+date|renews?|renewal(?:\\s+date)?|next\\s+(?:billing|payment|charge)(?:\\s+date)?|first\\s+(?:payment|charge|bill))';
const DATE_AFTER_KW = new RegExp(KW_SRC + '[^\\n]{0,80}?' + DATE_SRC, 'i');
// Transactional wording: confirmations, receipts, reminders. Filters out marketing mail like "Start your free trial!".
const TX_RE = /(?:you(?:'|’)ve|you have|your)\s+(?:free\s+)?(?:trial|subscription|membership)\s+(?:has\s+)?(?:started|begun|is\s+active|is\s+confirmed|ends|will\s+end|renews|is\s+ending)|(?:you(?:'|’)ve|you have)\s+(?:started|activated|subscribed|signed up|joined)|welcome to|will\s+(?:be\s+)?(?:charged|billed)|receipt|invoice|payment\s+(?:confirmation|received|successful)|subscription\s+(?:confirmation|confirmed|renewal)|order\s+confirm/i;
const START_RE = /start.{0,20}trial|try.{0,20}free|free trial|get started free|subscribe|start .{0,15}membership/i;
const PAGE_CONFIRM_RE = /(?:your|you(?:'|’)ve)\s+(?:free\s+)?(?:trial|subscription|membership)\s+(?:has\s+)?(?:started|begun|is\s+active|is\s+confirmed)|thank you for (?:subscribing|your subscription)|subscription confirmed|welcome to .{0,30}(?:premium|plus|pro|prime)/i;

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const addPeriod = (d, per) => { const x = new Date(d); per === 'year' ? x.setFullYear(x.getFullYear() + 1) : per === 'week' ? x.setDate(x.getDate() + 7) : x.setMonth(x.getMonth() + 1); return x; };
const daysFromToday = s => { const [y, m, d] = s.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - new Date(new Date().setHours(0, 0, 0, 0))) / 864e5); };

function matchToDate(m, ref) {
  const mi = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf((m[2] || m[4]).slice(0, 3).toLowerCase());
  const day = +(m[1] || m[5]), yr = +(m[3] || m[6] || 0);
  let d = new Date(yr || ref.getFullYear(), mi, day);
  if (!yr && d < addDays(ref, -1)) d = new Date(ref.getFullYear() + 1, mi, day);
  return d;
}

function analyze(t, ref = new Date()) {
  let m = t.match(/(\d{1,3})[-\s]?(day|week|month)s?\s+(?:free\s+)?trial/i) ||
          t.match(/free\s+(?:for\s+)?(?:the\s+first\s+)?(\d{1,3})[-\s]?(day|week|month)/i) ||
          t.match(/(\d{1,3})[-\s]?(day|week|month)s?\s+free/i);
  const trialDays = m ? +m[1] * UNIT[m[2].toLowerCase()] : null;
  const p = t.match(/(₹|Rs\.?|INR|\$|USD|€|EUR|£|GBP)\s?(\d[\d,]*(?:\.\d{1,2})?)\s*(?:\/|per|a|every)?\s*(month|mo|year|yr|week|wk|annually|monthly)\b/i) ||
            t.match(/(₹|Rs\.?|INR|\$|USD|€|EUR|£|GBP)\s?(\d[\d,]*(?:\.\d{1,2})?)/i);
  let charge = null;
  const dm = t.match(DATE_AFTER_KW);
  if (dm) charge = ymd(matchToDate(dm.slice(0), ref));
  else {
    const rel = t.match(/(?:ends?|expires?|charged|billed|renews?)\s+in\s+(\d{1,3})\s+(day|week)s?/i);
    if (rel) charge = ymd(addDays(ref, +rel[1] * UNIT[rel[2].toLowerCase()]));
  }
  return {
    trialDays, charge,
    price: p ? parseFloat(p[2].replace(/,/g, '')) : 0,
    currency: p ? CUR[p[1].toLowerCase()] || '$' : '$',
    period: p && p[3] ? PER[p[3].toLowerCase()] : 'month',
    hasSub: /subscription|renew|auto-?renew|recurring|membership|billed|billing/i.test(t),
    isTx: TX_RE.test(t),
    cancelled: /subscription|membership|trial|plan/i.test(t) && /(?:has been|was|successfully|is now|have been|we(?:'|’)ve)\s+cancel+ed/i.test(t)
  };
}

async function upsert(it) {
  const { items = [] } = await chrome.storage.local.get('items');
  const key = it.service.toLowerCase();
  const ex = items.find(x => x.status !== 'cancelled' && x.service.toLowerCase() === key);
  if (ex) {
    if (!ex.price && it.price) { ex.price = it.price; ex.currency = it.currency; ex.period = it.period; }
    if (!ex.cancelUrl && it.cancelUrl) ex.cancelUrl = it.cancelUrl;
    await chrome.storage.local.set({ items });
    return null;
  }
  it.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  items.push(it);
  await chrome.storage.local.set({ items });
  return it;
}
async function removeItem(id) {
  const { items = [] } = await chrome.storage.local.get('items');
  await chrome.storage.local.set({ items: items.filter(x => x.id !== id) });
}
async function markCancelled(service) {
  const { items = [] } = await chrome.storage.local.get('items');
  const it = items.find(x => x.status !== 'cancelled' && x.service.toLowerCase() === service.toLowerCase());
  if (!it) return;
  it.saved = it.status === 'trial' && daysFromToday(it.charge) >= 0;
  it.status = 'cancelled';
  await chrome.storage.local.set({ items });
}

let toastSlots = 0;
function toast(msg, undo) {
  const slot = toastSlots++;
  const box = document.createElement('div');
  const s = box.attachShadow({ mode: 'closed' });
  s.innerHTML = `<style>.p{position:fixed;right:16px;bottom:${16 + slot * 64}px;z-index:2147483647;display:flex;gap:10px;align-items:center;font:14px/1.3 system-ui,sans-serif;background:#0f1724;color:#fff;padding:10px 14px;border-radius:12px;box-shadow:0 6px 24px #0005;max-width:340px}
  button{font:inherit;border:0;border-radius:8px;padding:5px 10px;cursor:pointer;background:#7c9bff;color:#0f1724;font-weight:600}</style><div class="p"><span></span></div>`;
  let gone = false;
  const done = () => { if (gone) return; gone = true; box.remove(); toastSlots = Math.max(0, toastSlots - 1); };
  s.querySelector('span').textContent = msg;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = async () => { await undo(); done(); }; s.querySelector('.p').append(b); }
  document.documentElement.append(box);
  setTimeout(done, 7000);
}
