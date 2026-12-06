# Camagru

Camagru is a photo-editing web application for the 42 Camagru subject (v4.1). Capture a photo with your webcam or upload one, apply transparent PNG overlays, and publish the server-rendered result to a public gallery.

## Run locally

Install GNU Make and Docker with the Compose plugin, then run this command from the repository root.

```sh
make
```

- **Camagru** · [http://localhost](http://localhost)
- **Mailpit inbox** · [http://localhost:8025](http://localhost:8025)

On the first run, Make creates the ignored `backend/.env` file with randomly generated MariaDB passwords. Docker Compose builds the backend and starts Nginx, MariaDB and Mailpit. Mailpit captures verification links, password reset links and comment notifications locally. No external email account is required. You can register with an address such as `alice@example.test` and open its confirmation email in Mailpit.

If port 80 is in use, set `WEB_PORT=8080` and `APP_URL=http://localhost:8080` in a local `.env` at the repository root, run `make`, and open [http://localhost:8080](http://localhost:8080). Set `MAIL_PORT` in the same file to change the Mailpit port. `make logs` shows container logs. `make down` stops the services and keeps the database and photos.

## Mandatory features

| Subject requirement | Camagru |
| --- | --- |
| Accounts | Register with a username, valid email and strong password. Confirm the account by email before signing in with the username. Reset a forgotten password, sign out, or update your username, email and password. |
| Public gallery | View published photos newest first, five per page. Signed-in users can like and comment. |
| Comment notifications | The author receives an email when a photo is commented on. Notifications are enabled by default and can be disabled from the profile. |
| Private editor | Select at least one transparent overlay to capture a webcam photo. An imported JPEG, PNG or WebP can be published with zero to six overlays. The backend renders the published PNG. |
| Ownership | The studio lists the user's previous publications. Only the owner can delete a photo. |
| Technical constraints | One-command Docker setup, responsive HTML and CSS, native browser JavaScript, and a Node.js HTTP backend with PHP equivalents documented next to its functions and routes. |

Passwords are salted and hashed with scrypt. Verification and reset links expire and can be used once. The server validates images, uses prepared SQL statements and checks session and ownership permissions. The subject targets Firefox 41 and Chrome 46 or later. The full workflow passed on current Chromium and Firefox. Firefox 41 and Chromium 46 passed compatibility smoke tests. See the [evaluation checklist](CHECKLIST.md) for test results and PHP function references.

## Bonuses

- Live preview of up to six stacked overlays, including three original smileys. The last selected layer is on top in the preview and in the published image.
- Photo filters and asynchronous publication, likes and comments.
- Downloads from the studio, a copy-link action, and sharing options for Facebook, WhatsApp and Instagram.
- A language selector for French, English and Spanish. The browser remembers the choice across pages.

Facebook and WhatsApp receive an image link. Recipients need a reachable URL, so links to `localhost` are useful for a local demonstration only. For Instagram, use the [device share menu](https://www.w3.org/TR/web-share/) when it offers Instagram for image files. The panel also lets you download the image and open Instagram to post it manually.

## Evaluation walkthrough

Run `./eval.sh` with Python 3, Git, Make, Docker and its Compose plugin installed. The runner tests the tracked working files in a temporary Compose project with its own ports, accounts, inbox and database. Run `./eval.sh --manual` to keep that instance open for browser and webcam checks after the automatic checks. Both modes clean up their temporary services and data on exit. See [the correction report](corrige.md) for the itemized results in French.

1. Register two users, activate both accounts in Mailpit, and sign in with a username.
2. Open **Studio**. Check that the webcam capture button activates when the preview is ready and at least one overlay is selected. Import a photo and publish it with zero, one and several overlays. Verify the results in the studio and public gallery.
3. Switch accounts, like the photo and post a comment. Check that the author receives a notification in Mailpit, then disable notifications and repeat.
4. Sign in as the owner and delete the photo. Request a password reset from the login page and follow the link in Mailpit.

### Testing on an iPhone

The mobile layout and editing flow passed Chromium and WebKit tests with iPhone-sized touch viewports at 320 and 390 CSS pixels. These tests used browser emulation. A physical iPhone test is still pending.

On a physical iPhone, join the same network as the Docker machine. Set `APP_URL=http://HOST_LAN_IP` in the root `.env`, using the machine's LAN address. Run `make`, then open that address in Safari and open Mailpit on the Docker machine. If Safari restricts webcam access over plain HTTP, use the photo import to demonstrate editing and publishing.
