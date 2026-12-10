# Camagru evaluation checklist

This checklist follows chapters IV–VII of the Camagru v4.1 subject supplied with the project. The subject PDF is available in the repository history.

## December 2026 compliance review

| Check | Result |
| --- | --- |
| Current working copy | Restored the tracked authentication middleware. The isolated evaluation build used the restored file and passed the account and authorization checks. |
| Clean checkout of `efda749` | `make` brought all four services up with a fresh database. `./eval.sh` passed registration and confirmation, password recovery, account updates, notifications, public gallery pagination and ordering, authenticated interactions, PNG composition, and deletion by the owner. The Node and Nginx logs were empty during this run. |
| Manual environment setup | Verified that `make` stops with a clear error when only a root `.env` is present. The updated evaluation runner supplied a temporary `backend/.env` and passed the full automated suite using the new Makefile. |
| Browser checks | Chromium 159 displayed all six pages at 320 and 390 CSS pixels without horizontal overflow. A simulated webcam capture published a new thumbnail after an overlay was selected. One-click logout revoked the session. The Firefox 41 and Chrome 46 results below are from earlier checks. |
| Cached editor after logout | Nginx sends `Cache-Control: no-store` on the editor and profile pages. Automated checks verified the header and the redirect for both pages. After logout, Chromium redirected a direct editor visit to login with browser caching enabled. The browser console was empty. |
| Docker console | Current Compose warns that the `version` field is obsolete. MariaDB reports a host cgroup memory-pressure warning at startup. |
| Credentials and Git history | Both `.env` files are ignored. The existing local `backend/.env` has mode `0644`. The evaluation runner uses mode `0600` for its temporary backend configuration. Neither historical test password matched any of the six local accounts. The cleaned branch excludes all historical versions of `test.http`. Earlier copies may persist in other clones, forks, or caches. |
| Evaluation scope | This review used the subject PDF and the repository's evaluation script. The official peer evaluation sheet was unavailable. The school submission target was not independently verified. |

## Preflight and startup

| Evaluation item | Result |
| --- | --- |
| Local configuration and credentials | `make` requires an existing `backend/.env` and prints its expected location if the file is absent. Both `.env` locations are ignored by Git. Docker excludes the backend file from its build context. See the compliance review for the Git history and the mode of the existing local file. |
| Server libraries and PHP equivalence | The backend uses native Node HTTP and four direct dependencies with PHP equivalents listed below. Docker installs dependencies from the lockfile. Installed packages and generated photos are excluded from the submission. |
| One-command container startup | `make` started a clean copy with a new MariaDB volume and new local credentials. Nginx, Node, MariaDB and Mailpit reached healthy status. The evaluator supplies no external SMTP account. |
| School workstation startup | Tested the current Compose plugin and standalone Compose 1.29.2. `make check` reports Docker connection errors from the active context. Nginx listens on port 8080 inside the container. `make` prints the configured application URL and published Mailpit port, which default to ports 8080 and 8025. MariaDB has a five-minute health-check grace period for first startup on a slow disk. |
| Application logs | The successful test workflows produced no browser console errors, warnings or log messages. Node emitted no application output. Nginx emitted no warnings or errors during ordinary use. Repeated scripted login runs triggered the Nginx rate limit and its corresponding security diagnostic. The MariaDB image reported that the host cgroup memory-pressure file was read-only during container initialization. |

## Mandatory features

| Subject requirement | Verification |
| --- | --- |
| Registration and activation | Used client validation and registered two accounts in each current browser. Mailpit received unique links. The sign-in form refused an unconfirmed account and an invalid password. The API rejected reuse of an activation link. |
| Authentication, logout and password reset | Signed in by username and used the logout control. Followed a Mailpit reset link, signed in with the updated password and verified that the link could only be used once. Reset invalidated the previous session. |
| Profile changes and notifications | Updated the username, email, password and notification preference, then signed out and used the new credentials. A comment sent a notification when enabled and none after disabling the preference. |
| Private editor and camera | An anonymous visitor was redirected to the login page. Capture stayed disabled until the webcam preview was ready and an overlay was selected. Captured a photo with a simulated webcam. |
| Import and backend composition | Published photos imported with zero, one and several overlays. The backend returned PNG files and the studio loaded their thumbnails. All ten included PNG stickers support transparency. The capture endpoint requires an overlay. A missing image and an invalid PNG upload were rejected. |
| Public gallery, sorting and pagination | Opened the gallery anonymously and while signed in. Pages contained five photos where available, in descending date and ID order. |
| Likes, comments and ownership | An anonymous request could neither like nor comment. A second user liked, unliked and commented. Only the owner could delete the image. Its file became unavailable after deletion. |
| Password storage | Checked the database without printing stored values. All sampled password records used the salted scrypt format. |
| Request and output handling | Comments containing HTML markup displayed as literal text. SQL uses prepared statements and bound parameters. Cross-origin writes and writes without the application request header were rejected. |
| HTML, CSS, native JavaScript and mobile | Verified the editor and public gallery at 320 and 390 CSS pixels in Chromium and Firefox. The layouts stayed within the viewport. |
| Browser compatibility | End-to-end workflows passed Chromium 159 and Firefox 159. Firefox 41.0 and Chromium 46.0.2487.0 passed a compatibility smoke test for sign-in, gallery and pagination, likes, comments, simulated webcam capture, preferences and logout. The Chromium 46 test also exercised photo import. The legacy Chromium executable produced host diagnostics when run with software rendering on this machine. |

The earlier npm audit reported zero vulnerabilities in the locked production dependencies.

## Earlier evaluation checks

- Built an isolated Compose deployment from the working copies of tracked files. Confirmed all four services were healthy and the backend did not receive the database administrator password.
- Replayed registration, activation, sign-in, recovery, publishing, social interactions, notification preferences, profile changes and deletion with two accounts in current Chromium and Firefox. Compared public responses for new and duplicate registration attempts.
- Checked guest and non-owner permissions with independent sessions. Verified PNG filter output on a known RGBA input, including preservation of alpha across all six modes.
- Checked the mobile navigation for intersecting controls at nine widths in French, English and Spanish. The editor places personal thumbnails beside the workspace on desktop and below it on mobile.
- Replayed sign-in, liking, pagination, webcam capture, thumbnail display, preference saving and logout in Firefox 41 and Chromium 46. These were targeted compatibility tests.

## PHP equivalents for backend operations

Backend functions and routes include PHP equivalents for the operations they use. The table identifies the relevant PHP APIs and extensions.

| Node.js operation | PHP equivalent |
| --- | --- |
| HTTP requests, routing and JSON | PHP's built-in server (`php -S`), `$_SERVER`, `parse_url()`, `preg_match()`, `php://input`, `header()`, `http_response_code()`, and `json_encode()`. [PHP built-in web server](https://www.php.net/manual/en/features.commandline.webserver.php) |
| MariaDB through mysql2 | PDO MySQL connections, prepared statements, result fetching, and transactions. The mysql2 promise API rejects connection and query errors. The equivalent PDO configuration uses `PDO::ATTR_ERRMODE` set to `PDO::ERRMODE_EXCEPTION`. [PDO::prepare](https://www.php.net/PDO.prepare), [PDO error handling](https://www.php.net/manual/en/pdo.error-handling.php) |
| Sessions, tokens and passwords | `session_start()`, `session_regenerate_id()`, `session_destroy()`, `setcookie()`, `random_bytes()`, scrypt through Sodium, and `hash_equals()`. [PHP sessions](https://www.php.net/manual/en/book.session.php), [Sodium](https://www.php.net/sodium) |
| Multipart uploads through Busboy | Native upload handling through `$_FILES`, `$_POST`, `is_uploaded_file()`, and PHP's upload limits. [PHP file uploads](https://www.php.net/manual/en/features.file-upload.php) |
| Compositing through Sharp | EXIF orientation with `exif_read_data()`, `imageflip()` and `imagerotate()`. GD decoding with `imagecreatefromstring()`, resizing with `imagecopyresampled()`, compositing with `imagecopy()`, and PNG output with `imagepng()`. [GD image decoding](https://www.php.net/function.imagecreatefromstring), [GD image compositing](https://www.php.net/manual/en/function.imagecopy.php) |
| Email through Nodemailer and local SMTP | `mail()` with a configured local mail transport. [PHP mail](https://www.php.net/manual/en/function.mail.php) |

## Bonus features

- Asynchronous publication, likes, comments, and preference updates.
- Live previews and stacking of up to six overlays, including three original smileys. The preview and server render use the same order. The browser previews the filter with CSS. The server validates the original file, applies the selected filter, and composites the overlays.
- Downloading a published composite from the studio.
- A browser-persisted language preference for French, English and Spanish.
- Copying gallery links and opening share links for Facebook and WhatsApp. Instagram can receive an image file through the device share menu when supported. The fallback downloads the image and opens Instagram for manual posting. Link recipients need a reachable URL.
