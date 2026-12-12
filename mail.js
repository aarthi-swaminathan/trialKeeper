// Gmail: reads the email list and any email you open, entirely inside your browser. Nothing is sent anywhere.
const refDate = s => { const d = s ? new Date(s) : new Date(); return isNaN(d) ? new Date() : d; };
function svcName(name, email) {
  let n = (name || '').replace(/[<>"]/g, '').replace(/\b(no-?reply|team|billing|support|payments?|notifications?|accounts?|via .*)\s*$/gi, '').trim();
  if (n.length < 2) { const d = (email || '').split('@')[1] || ''; n = d.split('.').slice(-2, -1)[0] || d; n = n.charAt(0).toUpperCase() + n.slice(1); }
  return n;
}

async function handle(text, name, email, ref) {
  const service = svcName(name, email);
  if (!service) return;
  const r = analyze(text, ref);
  if (r.cancelled) return markCancelled(service);
  if (!r.isTx) return;
  const isTrial = !!r.trialDays || /trial/i.test(text);
  if (!isTrial && !r.hasSub) return;
  const charge = r.charge || (r.trialDays ? ymd(addDays(ref, r.trialDays)) : null);
  if (!charge || daysFromToday(charge) < 0) return;
  const it = await upsert({ service, host: (email || '').split('@')[1] || '', cancelUrl: '', price: r.price, currency: r.currency, period: r.period,
    status: isTrial ? 'trial' : 'active', charge, source: 'email' });
  if (it) toast(`Found ${it.service} in your inbox. Charge on ${it.charge}.`, () => removeItem(it.id));
}

async function scanRows() {
  for (const tr of document.querySelectorAll('tr.zA:not([data-tk])')) {
    tr.setAttribute('data-tk', '1');
    const who = tr.querySelector('.yX [email], .yW [email]');
    await handle((tr.querySelector('.bog')?.innerText || '') + '\n' + (tr.querySelector('.y2')?.innerText || ''),
      who?.getAttribute('name') || who?.innerText, who?.getAttribute('email'), refDate(tr.querySelector('.xW span')?.getAttribute('title')));
  }
}
async function scanOpen() {
  const subject = document.querySelector('h2.hP')?.innerText || '';
  for (const b of document.querySelectorAll('.a3s.aiL:not([data-tk])')) {
    b.setAttribute('data-tk', '1');
    const msg = b.closest('.adn') || document, g = msg.querySelector('.gD');
    await handle(subject + '\n' + b.innerText, g?.getAttribute('name') || g?.innerText, g?.getAttribute('email'), refDate(msg.querySelector('.g3')?.getAttribute('title')));
  }
}

let busy = false, timer;
const run = async () => { if (busy) return; busy = true; try { await scanRows(); await scanOpen(); } finally { busy = false; } };
new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(run, 1500); }).observe(document.body, { childList: true, subtree: true });
setTimeout(run, 2000);
