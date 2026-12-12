// Web pages: tracks a trial automatically when you start one (click) or land on a confirmation page.
const pageName = () => document.querySelector('meta[property="og:site_name"]')?.content || location.hostname.replace(/^www\./, '');
const cancelLink = () => { const a = [...document.querySelectorAll('a[href]')].find(a => /cancel|unsubscribe|manage (my )?(subscription|plan|billing)/i.test(a.textContent + ' ' + a.href)); return a ? a.href : ''; };
const pageText = () => (document.body?.innerText || '').slice(0, 60000);

function scan() { // used by the popup's "found on this page" strip
  const r = analyze(pageText());
  return { ...r, service: pageName(), host: location.hostname, cancelUrl: cancelLink() };
}
chrome.runtime.onMessage.addListener((msg, _s, reply) => { if (msg.type === 'scan') reply(scan()); });

let last = 0;
async function track() {
  if (Date.now() - last < 60000) return;
  const r = analyze(pageText());
  if (!(r.trialDays || (r.price && r.hasSub))) return;
  last = Date.now();
  const it = await upsert({
    service: pageName(), host: location.hostname, url: location.href, cancelUrl: cancelLink(), price: r.price, currency: r.currency, period: r.period,
    status: r.trialDays ? 'trial' : 'active', source: 'page',
    charge: r.charge || ymd(r.trialDays ? addDays(new Date(), r.trialDays) : addPeriod(new Date(), r.period))
  });
  if (it) toast(`Tracking ${it.service}. You will be reminded before you are charged.`, () => removeItem(it.id));
}

document.addEventListener('click', e => {
  const el = e.target.closest('a,button,input[type=submit],[role=button]');
  if (el && START_RE.test((el.innerText || el.value || '').trim())) track();
}, true);
if (PAGE_CONFIRM_RE.test(pageText())) track();
