# Camagru

Camagru is a photo-editing web application for the 42 Camagru subject (v4.1). Capture a photo with your webcam or upload one, apply transparent PNG overlays, and publish the server-rendered result to a public gallery.

## Run locally

Create `backend/.env` with the following settings. Fill `DB_PASSWORD` and `MARIADB_PASSWORD` with the same strong password, and use a different strong password for `MARIADB_ROOT_PASSWORD`. You can generate each password with `openssl rand -hex 24`. Run `chmod 600 backend/.env` to restrict access to the file.

```dotenv
DB_HOST=db
DB_PORT=3306
DB_USER=camagru
DB_NAME=camagru
DB_PASSWORD=
MARIADB_USER=camagru
MARIADB_DATABASE=camagru
MARIADB_PASSWORD=
MARIADB_ROOT_PASSWORD=
```

Run `make check` from the repository root to verify Docker and Compose are available to your user account. Then start Camagru with `make`. Both commands run without `sudo`. Make accepts both `docker compose` and standalone `docker-compose`. With versions that lack `--wait`, use `make ps` to follow startup.

```sh
make
```

Open the URLs printed by `make`. Nginx listens on port 8080 inside the container. The published ports default to 8080 for Camagru and 8025 for Mailpit.

- **Camagru** · [http://localhost:8080](http://localhost:8080)
- **Mailpit inbox** · [http://localhost:8025](http://localhost:8025)

On the first run, Docker Compose builds the backend and initializes MariaDB before serving the site. This can take several minutes on a slow disk. Mailpit captures verification links, password reset links and comment notifications locally. No external email account is required. You can register with an address such as `alice@example.test` and open its confirmation email in Mailpit.

### Troubleshooting on a school workstation

- If `make check` reports a Docker connection or permission error, read the Docker error it prints. If your Docker client supports contexts, use `docker context ls` to check the selected context. Ask the school which workstation or Docker context to use if your account has no Docker access.
- If a port is already in use, choose a free port above 1024. Set the ports and matching application URL in the root `.env` or pass them on the command line as shown below. `APP_URL` is the address used for email links and requests that change data.
- If `make` completes and the site is unavailable at the printed URL, run `make ps` and `make logs` to check the container status and logs. Press Ctrl+C to exit the log view. `make down` stops the services and keeps the database and photos.

```sh
WEB_PORT=8081 MAIL_PORT=8026 APP_URL=http://localhost:8081 make
```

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

Run `./eval.sh` with Python 3, Git, Make, Docker and either Compose command available. The runner tests the tracked working files in a temporary Compose project with its own ports, accounts, inbox and database. Run `./eval.sh --manual` to keep that instance open for browser and webcam checks after the automatic checks. Both modes clean up their temporary services and data on exit. See [the correction report](corrige.md) for the itemized results in French.

1. Register two users, activate both accounts in Mailpit, and sign in with a username.
2. Open **Studio**. Check that the webcam capture button activates when the preview is ready and at least one overlay is selected. Import a photo and publish it with zero, one and several overlays. Verify the results in the studio and public gallery.
3. Switch accounts, like the photo and post a comment. Check that the author receives a notification in Mailpit, then disable notifications and repeat.
4. Sign in as the owner and delete the photo. Request a password reset from the login page and follow the link in Mailpit.

### Testing on an iPhone

The mobile layout and editing flow passed Chromium and WebKit tests with iPhone-sized touch viewports at 320 and 390 CSS pixels. These tests used browser emulation. A physical iPhone test is still pending.

On a physical iPhone, join the same network as the Docker machine. Set `APP_URL=http://HOST_LAN_IP:8080` in the root `.env`, using the machine's LAN address and the configured web port. Run `make`, then open that address in Safari and open Mailpit on the Docker machine. If Safari restricts webcam access over plain HTTP, use the photo import to demonstrate editing and publishing.
