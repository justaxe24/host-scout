# Host Scout

A Chrome extension for landing remote Airbnb co-hosting clients. It follows the same Find, Recruit, Convert loop as PC Part Finder, in a grey and red theme.

1. **Find** underperforming listings in Big Bear Lake, Joshua Tree and Lake Arrowhead (or any market you type), and rank each host by how much a co-host could help them.
2. **Recruit** hosts through a pipeline with stages, auto-filled message templates, follow-up reminders and CSV export.
3. **Convert** with a one-page Listing Audit for any listing: what is wrong, what to fix first, and a rough monthly revenue opportunity.

## Install (2 minutes)

1. Unzip `Host Scout.zip` and put the `host-scout` folder somewhere you will keep it, like Documents.
2. In Chrome, go to `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `host-scout` folder.
4. Pin it: click the puzzle icon, then the pin next to Host Scout.
5. Stay signed in to Airbnb in this Chrome profile.

Open it by clicking the icon, or type `host` in the address bar and press Enter.

## 1. Find

* Pick markets (all three are on by default) and click **Scan markets**. A helper window opens, reads the search pages, then opens the most promising listings one at a time. Leave it alone; it closes itself.
* Default pace: 2 search pages and 15 full listings per market, plus host profiles for Warm and Hot prospects, with a 6 to 12 second pause between pages. All three markets take roughly 15 to 25 minutes.
* If Airbnb ever shows a check page, the scan stops on its own.

| Column | Meaning |
|---|---|
| Score | 0 to 100 Opportunity Score. Hot is 60+, Warm is 35+ |
| Night | Nightly price for the dates priced (next Friday, 2 nights by default) |
| Open 30d | Open nights in the next 30 days, read from the listing calendar |
| Why they need you | The top problems found |

**Opportunity Score** adds points for: lots of open nights (up to 25), rating under 4.85 or no reviews (up to 15), response rate under 95% (12) or slow responses (8), few photos (up to 10), not Superhost or Guest favorite (8), short description (6), priced well above the area median while mostly open (6), few reviews (5), weak title (4), few amenities (3), and a bigger nightly price (up to 10, since bigger listings pay you more).
It subtracts 30 if the listing already lists a co-host and 40 if the host looks like a professional manager (company name). Those are hidden by default.

## Lead categories

Every prospect is sorted by *why* it needs you, so you know what to pitch first. Filter by category with the buttons above the Find table, and work one category at a time.

| Category | Triggered when | What you sell them |
|---|---|---|
| 🔴 Slow replies | Response rate under 95%, or replies take hours or days | Full guest messaging |
| 🔴 Empty calendar | Half or more of the next 30 nights open | Pricing and listing tune-up |
| 🟠 Guest experience | Rating under 4.85, or recent reviews mention problems | Messaging, cleaning standards, check-in |
| 🟠 Weak listing | Under 20 photos, a short description, or a weak title plus few amenities | Listing rebuild into management |
| ⚪ Mispriced | Far above the area median while mostly open, or far below it while full | Pricing management |
| ⚪ Brand new | New listing or under 10 reviews | Launch package |

* **Top lead:** two red categories, or one red plus two others. These hosts are losing bookings and overwhelmed.
* **Out of town owner:** the host profile says they live somewhere other than the listing's town (+10 points).
* **Host check:** for Warm and Hot prospects, the scan also opens the host profile to read where they live, how many listings they have and years hosting. Hosts with 5+ listings are treated as pro managers. Results are cached for 14 days.
* **Review scan:** the reviews shown on the listing page are scanned for complaints about communication, cleanliness, check-in, maintenance and accuracy. Matches feed the Guest experience category and appear as quotes on the audit.
* Hosts that look like pro managers are capped at a score of 25, and hosts with a co-host at 40, so they never outrank real prospects.

## 2. Recruit

* **+ Pipeline** from Find or an Audit, or paste a listing link on the Pipeline page.
* Stages: To contact, Messaged, Replied, Call booked, Signed, Not a fit. Moving to Messaged sets a follow-up 3 days out; due follow-ups float to the top.
* Each category has its own template, and the one for the host's lead category is starred and picked for you. **Copy message** fills in the host's first name, listing, city, the problem from that category, the fix and the estimated monthly opportunity.
* **Which categories convert** shows hosts, messages, reply rate and signings by lead category, so you can see which pitch works and do more of it.
* **Find host online** searches Google for the host's Instagram or website.
* Reach hosts outside Airbnb messaging. Airbnb's rules generally prohibit using its messages to solicit business. Nothing is ever sent automatically.
* Edit templates at the bottom of the Pipeline page. Variables: `{first} {name} {listing} {city} {top_issue} {fix} {lift} {price} {rating}`.

## 3. Convert: Listing Audit

* Click **Audit** on any prospect, paste a listing link on the Audits page, or right click an Airbnb listing page and choose **Host Scout: audit this listing**.
* Shows the host's categories, where they live, quotes from guest complaints, booked share for the next 30 days, estimated revenue now vs at 65% booked, the monthly opportunity, your estimated fee at 20%, and every problem ranked by impact with the fix.
* **Copy audit as text** to paste into a DM or email, or **Print or save as PDF** to send a clean one-pager.

## Notes and limits

* Airbnb's terms prohibit automated scraping. The tool only reads pages in your own browser at a human pace, never runs in the background, and stops at any check page. Heavy use still carries some risk to your Airbnb account, so do not crank the numbers up.
* Calendar "open" nights include nights an owner blocked, so booked share is a rough signal. Revenue numbers are estimates.
* Los Angeles listings get an "LA rules" flag: the city only allows short-term rentals in a host's primary residence.
* Airbnb changes its pages. If a column starts showing n/a everywhere, the reader patterns in `readSearchPage` and `readListingPage` in `background.js` need an update.
* Everything stays in your browser (chrome.storage). Export CSV to back up the pipeline.

## Files

| File | Role |
|---|---|
| `manifest.json` | Extension config (Manifest V3) |
| `background.js` | Page readers, helper window, scan pacing, right click menu |
| `lib.js` | Markets, scoring, revenue estimate, templates, storage |
| `app.html/.js` | Find page |
| `pipeline.html/.js` | Recruit pipeline and templates |
| `audit.html/.js` | Listing Audit |
| `styles.css` | Grey and red theme |
