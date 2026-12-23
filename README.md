# Hello Kalyani

An event invitation platform for Kerala, by Besyd. It is built one functionality at a time, following `FUNCTIONAL_SPEC.md`.

| Part | Where | Stack |
| --- | --- | --- |
| API | `apps/api` | NestJS 12, Drizzle ORM, PostgreSQL |
| Web | `apps/web` | React 19, Vite, React Router |
| Local database | `apps/api/scripts/dev-db.ts` | Embedded PostgreSQL 17, no install needed |

## Put it online

See [docs/DEPLOY.md](docs/DEPLOY.md): a step-by-step guide to hosting on free tiers (Cloudflare Pages, Render, Neon, R2, Resend), with what the free tiers can and cannot do.

## Run it locally

You need Node 24 or later. Nothing else needs installing.

```bash
npm run setup        # once: installs all dependencies
cp apps/api/.env.example apps/api/.env   # once, if apps/api/.env is missing
npm run dev          # database (5433) + API (3000) + web (5173)
```

Open http://localhost:5173.

## Tests

```bash
npm test             # API unit + API end-to-end + web
```

The API end-to-end tests run on an in-memory PostgreSQL (PGlite), so they need no running database.

**After a database change** (a new folder in `apps/api/drizzle/`), restart `npm run dev`: migrations are applied when the API starts.

The database must use UTF-8, so it can store Malayalam. The local database script creates it that way, and the API refuses to start on any other encoding.

## Progress

| ID | Functionality | Status |
| --- | --- | --- |
| A1 | Sign up and sign in with email verification code (changed from phone OTP) | Done (approved 2026-12-16) |
| C1 | Event type: Wedding, Housewarming or Others | Built, awaiting review |
| C2 | Several functions on one page, each with its own date, time and venue | Built, awaiting review |
| C3 | Details: names (English and optional Malayalam), welcome line, message, reply-by date, contact number | Built, awaiting review |
| C5 | Venue: paste a Google Maps link | Built, awaiting review |
| C7 | Photos: one main photo and a gallery of up to 30 | Built, awaiting review |
| C8 | Main photo focus point, with phone and computer crop previews | Built, awaiting review |
| C9 | Theme previews using the host's own names, date and photo (6 themes; Olive is the default) | Built, awaiting review |
| C10 | Theme options: accent colour, language, show/hide countdown, gallery, wishes, stream | Built, awaiting review |
| C11/C15 | Preview & publish: checklist, preview, publish and take offline, live link with Copy and WhatsApp | Built, awaiting review |
| C12 | Private preview link for family | Not built (the host can preview; family cannot yet) |
| C13 | Page address: made automatically, no choosing or availability check | Replaced by the automatic link |
| C16 | Autosave at every step | Built, awaiting review |
| New | One readable link per event, made automatically from the title and first function date (e.g. revanth-weds-athira-24-01-27); no links to create | Built, awaiting review |
| F1-F5 | Register book: name, group, phone, number of people, notes; invited tick with date and how; counts overall and per group | Built, awaiting review |
| F6 | Filters: not yet invited / invited ("replied" comes with replies, D4) | Partly built |
| D1-D8 | Guest page in Besyd's editorial layout: opening loader with the names; hero photo, date, countdown, "Confirm your presence"; a panel per function; reply form (name, attending, Veg/Non-veg) with thank-you; floating reply button on phones; add to calendar; map and directions; gallery carousel with full-screen viewer | Built, awaiting review |
| G1-G3 | Wishes: guests leave a name and message on the invitation; every wish waits for the host or co-host to approve it; the invitation has an **Enter the Wishes Wall** button (on the first screen and in its own section, with a count) that opens the wall's own page at <site>/<address>/wishes: the approved wishes (newest first, up to 100) and the form to leave one, with a button back to the invitation, and can be taken off or deleted. Hidden with the Theme step's Wishes switch | Built, awaiting review |
| G4 | Spam protection: 5 wishes a minute per address, hidden bot field, no web links, 500 characters, at most 200 waiting at once (a word filter is not built) | Partly built |
| A6/M1/M8 | Admin: people named in ADMIN_EMAILS (apps/api/.env) see an **Admin** link: totals (people, events, photographers) and the photographers to check, each with Approve (goes live in the directory) and Hide | Built, awaiting review (users, payments and moderation pages come later) |
| I1/I4 | Photographer page: anyone signed in can create one at **My photographer page** (studio, owner, phone/WhatsApp, district, areas, services, about, up to 6 packages, up to 6 YouTube videos, Instagram, website, a cover photo and up to 40 portfolio photos). Hidden until an admin approves it; the public page is at /p/<studio-name> | Built, awaiting review (payment comes later) |
| I6/I7 | Enquiries: every photographer page has a **Send an enquiry** form (name, phone, optional event date, message; 5 a minute per address, hidden bot field, at most 300 unread). Only the photographer sees them, in **Enquiries and requests**, where they can reply on WhatsApp, call, mark read and delete | Built, awaiting review (no email or WhatsApp alert yet: they check the page) |
| D14 | Photographer credit: a host names a photographer on the event's **Photographer** page (listed photographers only). The photographer accepts or declines under **Events that credit you**. Once accepted, the invitation footer says "Photography by …", linking to their page | Built, awaiting review |
| C9+ | Page templates: the Theme step now starts with a **Template** choice, then the colours of that template. Three layouts: **Editorial** (the existing one: full-photo opening, a colour panel per function; six colour themes), **Arch** (airy and minimal: a tall "Save the date" headline, every function as an arched photo with its number, date and name; colours Ivory, Blush, Ink) and **Monogram** (cinematic: initials over the photo, an invitation with a framed photo, a countdown band, the programme as a timeline; colours Black & white, Sage, Ink). Each fills in from the same details (names, functions, photos, replies, wishes, stream, album); Arch uses the main photo and the gallery, one arch per function, and Monogram looks best with three photos. All work for any kind of event, in English and Malayalam, on phone and desktop | Built, awaiting review |
| D1 | Opening screen on every public page: the couple's names (or the event's name) appear first while the page loads, then fade away. Each template has its own: Editorial "MARK weds ASHLEY" in the theme's colours, Arch in thin tall capitals, Monogram with the initials in script on dark. The Wishes Wall page has it too. It is not shown in the builder's previews | Built, awaiting review |
| D11 | WhatsApp link preview: pasting an invitation link in WhatsApp, Telegram and similar apps shows a card with the title ("Revanth weds Athira · You are invited"), the date and venue with the start of the message, and a 1200×630 picture: the main photo cropped around its focus point, or a green-and-gold card with the names when there is no photo. Only published invitations get one: a draft or unknown address shows the plain site card. How: the API gives the details at /api/invites/<address>/share and the picture at /share-image.jpg; the web server puts them into the page's HTML. In development this is built in; for the built app, run `npm --prefix apps/web run serve` after `npm run build` (or do the same in your own web server) | Built, awaiting review (needs a public web address to try in WhatsApp itself) |
| E18 | Budget: on each event's **Budget** page the host sets a total, then adds each cost (venue, catering, photography, decor, clothes and jewellery, invitations, travel and stay, gifts, music, other) with what is planned, what is paid, who it is paid to, a balance due date and notes. Totals for planned, paid and still to pay; what is left, or a warning when planned costs pass the budget; a table by category; filter, edit, delete. Amounts are whole rupees, shown the Indian way (₹1,25,000). A co-host can see and change it too | Built, awaiting review |
| E18 | To-do list: the **To-do list** page has tasks with a due date and an optional reminder time (India time), done tick, edit and delete, and a starting checklist for a wedding, housewarming or other event. Tasks that are overdue, due today or whose reminder time has come are shown first on the page, as **Reminders** on the event's home page, and as "N tasks need you" on the event's card. A device notification can be switched on while the app is open in a browser tab | Built, awaiting review (reminders are shown in the app only: no email or WhatsApp message yet, which needs the email provider) |
| D9/E7 | Live stream and photo album: the host (event page, **Album & live stream**) or the accepted photographer (their **Enquiries and requests** page) sets a Google Drive / Google Photos album link and a YouTube or Facebook stream link with a start time (India time). The invitation shows **Watch Live**: before the start it says when, then plays the video (YouTube plays on the page, others open in a new tab), and after 12 hours it offers the recording; and an **Album** button from the day of the first function. The host can hide each; the Theme step's stream switch is the same switch. Only these two links are the photographer's to change | Built, awaiting review |
| I8 | Reviews: after a photographer accepted, the invitation is published and the event date has passed, the host (or co-host) gives 1 to 5 stars and a comment, one per event, editable. They show on the photographer's page with the average, and as stars in the directory. A review stays if the event is deleted; the admin can hide or show any review | Built, awaiting review |
| UI | One look across the app: the same black, white and grey as the front page (Inter Tight type, a floating white top bar, one big white panel on a soft grey backdrop, pill buttons, blue and mint only for status). It applies to every screen except the guest's invitation page and its Wishes Wall, which keep their own six themes | Built, awaiting review |
| B1 | Public front page (shown at / to anyone not signed in): a grey backdrop and one white panel, a big headline, five invitation cards fanned out (Housewarming, Birthday, Wedding, Baptism, Anniversary), two chat-bubble touches, and black and light pill buttons for **Create your invitation** and **Find a photographer**. Below it: how it works in three steps, the first photographers, and a call for photographers. It has its own black, white and grey look, apart from the app's emerald and gold | Built, awaiting review |
| I9/B6 | Directory at /photographers (district, service and name search) and a Photographers section on the new public front page, which visitors see at / (signed-in hosts still see My events) | Built, awaiting review |
| E10 | Co-host: the owner adds one person by email (e.g. Gmail); to change them, remove the current one first. A co-host sees the event under My events and can edit it, manage guests and replies, and publish; they cannot delete it or add co-hosts, and can leave | Built, awaiting review (viewer-only role and an invitation email come later; the owner tells them to sign in) |
| E1 | Dashboard: My events shows only the event cards (each with a line of how it is going). Opening a card shows that event's home: Edit invitation page, Guest register, Replies, Guest wishes, Preview & publish, Co-host, each with a count | Built, awaiting review (adults/children and per-function counts not yet: replies do not record them) |
| D4b | How many are coming: when a guest says Yes they enter adults (at least 1, the person replying) and children (0 or more), up to 20 each. The host sees People coming on Replies, "2 adults, 3 children" on each reply, and the same two columns in the spreadsheet. Veg and Non-veg now count people: the food choice applies to the whole party | Built, awaiting review |
| E2 | Replies page: counts, filter, search by name, edit a reply, add one by hand (for guests who answered by phone), delete | Built, awaiting review |
| E3 | A name that replied twice (ignoring case and spaces) is marked, with a note above the list | Built, awaiting review |
| E4 | Download replies as a spreadsheet (CSV: name, coming, food, date; opens in Excel with Malayalam names intact) | Built, awaiting review |
| D18 | Personal link greeting the guest by name | Dropped: guests are sent the event link with a written WhatsApp message instead (see Register book) |

### C, first slice: creating an invitation

- **My events** lists your events, drafts included, most recently edited first.
- **Create your invitation** offers three choices: **Wedding**, **Housewarming** and **Others**. Wedding opens checkboxes for its functions: Engagement, Haldi, Wedding and Reception (Wedding is ticked to start with). Every function ticked goes on the same invitation, in the order they happen, each with its own date, time and venue. Housewarming and Others create the draft in one click. Others covers birthdays, baptism, anniversaries and anything else; its title is the event name as typed (for example "Anu's 1st Birthday"). Older drafts of removed types became Wedding (reception, betrothal, haldi) or Other.
- The builder has 5 steps, listed on the left: Details (including the event type), Functions & venues, Photos, Theme, and Preview & publish. All five work. Preview & publish shows a checklist (names and a function date are needed; venues, a main photo and a reply-by date are suggested), a preview of the page as guests will see it, and the Publish button. Once live it shows the link with Copy and Share on WhatsApp, and Take offline.
- **Details:** a wedding has two names, and the others one, labelled for the type ("Family name" for a housewarming, "Event name" for Others). The invitation's title updates as you type, for example "Revanth weds Athira" or "Thomas family".
- **Event date and time** are on the Details step, next to the event type. They are the first function's date and start time, so they also appear in Functions & venues. The reply field is labelled "Last date for guests to reply", explains that it isn't the event date, and warns if it falls after the event.
- **Photos:** add the main photo (click or drop), then click on the faces (or use the arrow keys) to set the focus point; previews show the crop on phones (tall) and computers (wide). The gallery takes up to 30 photos, uploaded one at a time, which can be moved earlier or later and removed. JPG, PNG or WebP up to 15 MB. Photos are resized to WebP (480, 1200 and 2048 px) and stripped of location and camera details. In development they are stored in apps/api/.data/uploads.
- **Functions & venues:** each function has a name, date, start and end time, venue, address and Google Maps link. Only Google Maps links are accepted, and an event always keeps at least one function.
- **Theme:** six themes (Olive: the editorial default; Kasavu: ivory and gold; Temple: maroon and gold; Monsoon: greens; Classic: clean white; Night: dark with soft gold), each previewed as a small copy of the real guest page with the host's names, date and photo. Options: an accent colour from four that read well on the theme (a new theme starts from its own); language (English; English with the Malayalam names; or Malayalam words with the Malayalam names first); and show or hide the countdown, gallery, wishes and live stream (wishes and stream appear once those are built). A phone-sized live preview updates at once; every change saves straight away. The guest page (/i/...) uses the chosen theme, with a countdown to the first function (Kerala time) and the gallery.
- **The guest page** (/<title>-dd-mm-yy) follows Besyd's editorial wedding layout (Bodoni Moda, Cormorant Garamond, Montserrat): an opening screen with the names; the hero photo (with its focus point) with the names, date, countdown and a frosted "Confirm your presence" button; "Will You Join Us?" with the key details beside the reply card; "Together with our families" with the message and a large countdown; a numbered panel per function with Add to calendar and View map; a sideways gallery carousel with a full-screen viewer; "Finding us" with a Google map and Get directions; the footer with "Made by Besyd". The theme sets the colours; text on the accent panels switches between light and dark to stay readable. The page adapts to its own width, so the builder's phone preview shows the phone layout. In Malayalam every label is translated.
- **Replies:** guests answer with their name, Yes/No and, when attending, Veg or Non-veg (a hidden field catches bots; 10 replies a minute per address). Every guest answers on the same page. The host sees counts and the list under **Replies**.
- **Invite guests** (in the builder's sidebar, usable any time, not a step):
  - **Register book:** shows the event's one link (copy, preview). Everyone the host decides to invite has an editable WhatsApp message (default: "Dear Thomas family, ...you're warmly invited to ..."). **Share on WhatsApp** opens their chat with the message and the link, and ticks them as invited; **Copy message** copies the same text. Guests have no link or page of their own. Tick **Invited** to record the date, and choose how (in person, phone call, WhatsApp, printed card). Counts (decided, people, invited, still to invite) overall and per group; filters by invited, group and name. 10-digit numbers are taken as +91.
  - **The guest page** needs no sign-in, at <site>/<title>-dd-mm-yy-style address (name and first function date, numbered if two events clash; follows changes while a draft, then frozen once published). Until the event is published (step 5) guests see "This invitation is not available"; the signed-in host sees a preview with a note. Everyone sees every function. The address is readable, so anyone who knows the names and date could guess it; the invitation is not secret once published.
- **Autosave:** changes are saved after a short pause in typing, and at once when you leave a field. The header shows "Saving…", "✓ Saved" or what went wrong, and errors appear under the field concerned.
- **Privacy:** an event can only be seen or changed by its owner. Anyone else gets "not found".

### A1: how it works

- The user enters an email address and receives a 6-digit code by email. Letter case and spaces are ignored, so `Anu@Gmail.com` and `anu@gmail.com` are the same account.
- The code is valid for 10 minutes and allows 5 tries. Resend is possible after 30 seconds, with at most 5 codes per email per hour and 10 code requests per minute per IP address.
- Only a keyed hash of the code is stored. A new code cancels the previous one, and each code works once.
- The first successful sign-in creates the account, so sign-up and sign-in are the same step.
- The session is an HttpOnly cookie stored in PostgreSQL. It lasts 30 days, and ends after 7 days without use.
- **Email in development:** no email is sent. The code is printed in the API console, and with `OTP_DEV_ECHO=true` it is also shown on the sign-in screen. A real email provider is plugged in before launch, by replacing `ConsoleMailSender` in `apps/api/src/auth/mail.sender.ts`.
