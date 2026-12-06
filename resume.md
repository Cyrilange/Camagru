# Camagru handoff

The user paused work after checking the link styling. Read [AGENTS.md](AGENTS.md), the [README](README.md) and the [evaluation checklist](CHECKLIST.md) before resuming. The project is for a 42 Málaga evaluation against Camagru v4.1. The user speaks French and wants project files and code in English. French and Spanish interface translations are intentional.

## Current state

- The app retains the Node.js backend. Backend functions and routes document equivalent PHP operations in English. The frontend uses native browser JavaScript and the existing CSS.
- Run `make` from the repository root. The default application is [localhost](http://localhost) and the local [Mailpit inbox](http://localhost:8025) receives account verification, password reset and comment notification messages. `backend/.env` is local and ignored by Git.
- The gallery shows five photos per page, with controls above and below the photos. Below 450 CSS pixels the controls display small white arrows with 44 px tap targets. At 450 px and above they display text. The white Gallery / Studio menu and the pagination are centered on mobile.
- The language selector persists French, English or Spanish across pages. French is the current default. Facebook and WhatsApp share the photo URL. Instagram uses native file sharing when supported, with photo download and an Instagram link as a fallback.
- The studio can stack up to six PNG overlays, with three original smileys. The last selected layer is on top in both the preview and the server-rendered photo.
- The most recent edit applied themed link colors and removed default underlines. Keyboard focus remains visible.
- `/profile.html` is the current profile URL. Nginx redirects the older `/profil.html` path to it.

## Local gallery data

The user authorized removing 51 byte-identical black-overlay duplicates. They were removed from the main `localhost` gallery. At the user's request, each of the 23 photos present at the time received one random overlay. Existing post IDs, likes and comments were preserved, along with original image files. The last read-only gallery check saw 24 posts and confirmed that all 23 decorated renders were still available. These edits are local MariaDB and uploads data, so a fresh clone will have its own gallery.

The original-to-render mapping is in `/tmp/camagru-overlay-originals.json` in the current environment. If it is unavailable after a restart, inspect the local files and database before changing gallery data. Do not remove any other photos without explicit authorization. Use a separate Compose project and database for tests that create posts. Previous write tests used `http://localhost:18081` and Mailpit at `http://localhost:18026`.

## Verified and pending

- Verified clean Docker startup, the two-account evaluation walkthrough, email delivery via Mailpit, gallery permissions, pagination, likes and comments, and rejection of invalid uploads.
- Verified overlay selection and order, the published PNG pixels, gallery sharing controls, and the language selector in browser tests. Tests passed at 320 and 390 CSS pixels in Chromium and WebKit. The centered menu, arrows and pagination were also checked at 449 and 450 px in both engines.
- Verified themed navigation, share and account links and visible keyboard focus on `localhost` in Chromium.
- Still to verify on the evaluation machine: the physical iPhone, the physical webcam and the exact legacy Firefox 41 and Chrome 46 versions. For an iPhone using the Docker host's LAN address, follow the README's `APP_URL` instructions. If Safari restricts live camera access over plain HTTP, demonstrate photo import.
- Inspect `git status --short` before submission. The working tree includes source and asset changes, including the three smiley PNGs. The subject PDF and `AGENTS.md` were supplied by the user. Confirm what belongs in the submission before committing or pushing.
