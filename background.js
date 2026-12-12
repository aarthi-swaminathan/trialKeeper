const parse = (s, h = 9) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, h); };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysLeft = c => Math.round((parse(c, 0) - new Date(new Date().setHours(0, 0, 0, 0))) / 864e5);
const next = (c, per) => { const d = parse(c, 0); per === 'year' ? d.setFullYear(d.getFullYear() + 1) : per === 'week' ? d.setDate(d.getDate() + 7) : d.setMonth(d.getMonth() + 1); return ymd(d); };

async function refresh() {
  const { items = [] } = await chrome.storage.local.get('items');
  let changed = false;
  for (const i of items) {
    if (i.status === 'cancelled') continue;
    while (daysLeft(i.charge) < 0) { i.charge = next(i.charge, i.period); i.status = 'active'; changed = true; } // trial passed = now paying
  }
  if (changed) await chrome.storage.local.set({ items });

  await chrome.alarms.clearAll();
  chrome.alarms.create('daily', { delayInMinutes: 60, periodInMinutes: 720 });
  const live = items.filter(i => i.status !== 'cancelled');
  for (const i of live) for (const off of [3, 1, 0]) {
    const when = parse(i.charge).getTime() - off * 864e5;
    if (when > Date.now()) chrome.alarms.create(`r|${i.id}|${off}`, { when });
  }
  const soon = live.filter(i => daysLeft(i.charge) <= 3).length;
  chrome.action.setBadgeText({ text: soon ? String(soon) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#d92d3f' });
}

chrome.alarms.onAlarm.addListener(async a => {
  if (a.name === 'daily') return refresh();
  const [, id, off] = a.name.split('|');
  const { items = [] } = await chrome.storage.local.get('items');
  const i = items.find(x => x.id === id);
  if (!i || i.status === 'cancelled') return;
  const amt = i.price ? `${i.currency}${i.price}` : 'a payment';
  const msg = off === '0' ? `${amt} is being charged today.` : `${amt} will be charged in ${off} day${off === '1' ? '' : 's'}.`;
  chrome.notifications.create('n|' + id, { type: 'basic', iconUrl: 'icon128.png', title: `${i.service}: ${i.status === 'trial' ? 'trial ending' : 'renewing'}`,
    message: msg, priority: 2, buttons: [{ title: 'Open cancel page' }] });
});

async function openCancel(nid) {
  const { items = [] } = await chrome.storage.local.get('items');
  const i = items.find(x => 'n|' + x.id === nid);
  if (i) chrome.tabs.create({ url: i.cancelUrl || `https://www.google.com/search?q=${encodeURIComponent('how to cancel ' + i.service + ' subscription')}` });
}
chrome.notifications.onButtonClicked.addListener(openCancel);
chrome.notifications.onClicked.addListener(openCancel);
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.items) refresh(); });
chrome.runtime.onInstalled.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);
