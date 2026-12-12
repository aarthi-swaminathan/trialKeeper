# Trialkeeper

**Never pay for a forgotten free trial.**

Trialkeeper is a Chrome extension that finds free trials and subscriptions in your Gmail inbox and on web pages, works out when you will be charged, and reminds you before it happens. You do not type anything in: it reads the emails and pages you already see.

**Demo video:** _add link here_

## The problem

You sign up for a free trial, forget about it, and a week later a charge appears. Cancelling in time is easy. Remembering to is not.

## What it does

- **Reads your inbox.** While Gmail is open, it looks at confirmation, receipt and renewal emails, picks out the service, price and charge date, and adds each one. Marketing emails ("Start your free trial today!") and personal mail are ignored.
- **Reads trial pages.** When you click "Start free trial" or "Subscribe" on a site, or land on a "your trial has started" page, it tracks the trial on the spot. A toast with an Undo button appears each time.
- **Shows a countdown ticket for each trial.** Red means charged tomorrow, amber means within 3 days, blue means more than 3 days away. Each ticket has a "Cancel page" button that opens the cancel link it found on the site, or a search for how to cancel.
- **Reminds you.** Notifications arrive 3 days before, 1 day before and on the day of the charge (at 9:00 am local time), with a button that opens the cancel page. The toolbar badge shows how many charges are due within 3 days.
- **Keeps score.** Mark a trial as cancelled in time and the popup shows how much you saved.
- **Notices cancellations.** A "your subscription has been cancelled" email moves that trial to cancelled.

## Install

1. Download or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose this folder.
4. Open Gmail. Trialkeeper starts scanning, or click **Scan inbox** in the popup to open Gmail pre-searched for trial and subscription emails from the last 90 days.

## How it works

No AI runs inside the extension. Detection is plain text matching:

- `detect.js` holds the shared logic: patterns for trial length ("7-day free trial"), prices (`₹`, `$`, `€`, `£` with a period), dates after phrases such as "trial ends" or "will be charged", and wording that marks a real confirmation or receipt rather than a promotion.
- `mail.js` runs on Gmail. It scans the email list and any email you open.
- `content.js` runs on other pages and tracks trials when you start one.
- `background.js` sets the reminder alarms, shows notifications and keeps the badge up to date.
- `popup.html`, `popup.css` and `popup.js` make up the ticket list.

## Privacy

Everything stays in your browser. There is no server, no account and nothing is sent anywhere. Data is kept in `chrome.storage.local`.

Permissions used: `storage` (save your trials), `alarms` (schedule reminders), `notifications` (show them), `activeTab` (let the popup read the current page).

## Known limitations

- The Gmail scanner depends on how Gmail's page is built, which Google can change. It has been tested on a stand-in inbox page that uses the same markup, not on every Gmail layout.
- In the email list it can only see the preview snippet, so an email whose key details are further down may need to be opened to be picked up.
- Detection is keyword-based, so unusual wording can be missed or misread. Check the price and date on each ticket.
- Dates without a year are assumed to be the next occurrence of that date.

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | Extension setup (Manifest V3) |
| `detect.js` | Shared text matching and storage helpers |
| `mail.js` | Gmail scanner |
| `content.js` | Web page scanner |
| `background.js` | Alarms, notifications, badge |
| `popup.html`, `popup.css`, `popup.js` | The ticket list |

## How it was built

_Add a few lines here about how you built it, what AI helped with, and what you decided yourself._
