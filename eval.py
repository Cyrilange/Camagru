"""Peer evaluation against an isolated copy of the tracked Camagru application."""
import argparse
import http.cookiejar
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zlib


ROOT = Path(__file__).resolve().parent
RUNTIME_FILES = ('Makefile', 'docker-compose.yml', 'schema.sql', 'backend', 'frontend', 'nginx')


def check(condition, message):
    if not condition:
        raise ValueError(message)


def passed(message):
    print(f'[OK] {message}', flush=True)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True)


def copy_submission(target):
    check(Path(git('rev-parse', '--show-toplevel').strip()) == ROOT, 'Unexpected Git repository root.')
    tracked = git('ls-files', '-z').split('\0')[:-1]
    check(not any(Path(name).name == '.env' for name in tracked), 'Git tracks an .env file.')
    if 'test.http' in tracked:
        examples = (ROOT / 'test.http').read_text()
        check(not re.search(r'"password"\s*:\s*"[^"]+"', examples), 'Found a literal password in test.http.')
    files = git('ls-files', '-z', '--', *RUNTIME_FILES).split('\0')[:-1]
    for name in files:
        source = ROOT / name
        check(source.resolve() == source and source.is_file(), f'Missing file or symbolic link: {name}')
        dest = target / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, dest)
    print(f'Repository {ROOT}, local commit {git("rev-parse", "--short", "HEAD").strip()}')
    if git('status', '--porcelain', '--untracked-files=no').strip():
        print('[INFO] Local changes detected. Testing the working copies of tracked files.')
    deps = json.loads((target / 'backend/package.json').read_text())['dependencies']
    check(set(deps) == {'busboy', 'mysql2', 'nodemailer', 'sharp'}, 'Review the changed dependencies against CHECKLIST.md.')
    passed('Preflight passed. Copied tracked files, excluded .env files and checked server dependencies.')
    print('[REVIEW] Confirm the assigned repository on the school intranet. Review scripts, PHP equivalents and Git history for secrets.')


def two_ports():
    with socket.socket() as web, socket.socket() as mail:
        web.bind(('127.0.0.1', 0))
        mail.bind(('127.0.0.1', 0))
        return web.getsockname()[1], mail.getsockname()[1]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Browser:
    def __init__(self, base):
        self.base = base
        self.client = urllib.request.build_opener(
            urllib.request.ProxyHandler({}), NoRedirect(),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
        )

    def request(self, path, body=None, *, status=200, method=None, content_type='application/json'):
        headers = {}
        if body is not None:
            headers['Content-Type'] = content_type
            if not isinstance(body, bytes):
                body = json.dumps(body).encode()
        if body is not None or method == 'DELETE':
            headers['X-Camagru-Request'] = '1'
        req = urllib.request.Request(self.base + path, body, headers, method=method)
        try:
            response = self.client.open(req, timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            check(response.status == status,
                  f'{req.get_method()} {path.split("?")[0]} returned HTTP {response.status}, expected {status}.')
            data = response.read()
            if response.status == 302:
                return response.headers.get('Location')
            return json.loads(data) if response.headers.get_content_type() == 'application/json' else data


def messages(mail, address, subject):
    entries = mail.request('/api/v1/messages?limit=100')['messages']
    return [m for m in entries if m['Subject'] == subject and any(t['Address'] == address for t in m['To'])]


def wait_for_mail(mail, address, subject):
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        matches = messages(mail, address, subject)
        if matches:
            return mail.request('/api/v1/message/' + matches[0]['ID'])['Text']
        time.sleep(0.2)
    raise ValueError(f'Mailpit did not receive the expected email: {subject}')


def mail_token(mail, address, subject, expected_link):
    body = wait_for_mail(mail, address, subject)
    match = re.search(re.escape(expected_link) + r'\?token=([a-f0-9]{64})\b', body)
    check(match, 'The email does not contain the expected local link.')
    return match.group(1)


def new_password():
    return secrets.token_hex(10) + 'A1!'


def register(browser, mail, username):
    password = new_password()
    email = username + '@example.test'
    fields = dict(username=username, password=password, email=email)
    browser.request('/api/auth/register', fields)
    browser.request('/api/auth/login', fields, status=403)
    token = mail_token(mail, email, 'Confirm your Camagru account', browser.base + '/api/auth/verify')
    path = '/api/auth/verify?token=' + token
    check(browser.request(path, status=302) == '/login.html', 'Activation did not redirect to the login page.')
    browser.request(path, status=404)
    browser.request('/api/auth/login', fields)
    return fields


def png_sample():
    def chunk(kind, data):
        return struct.pack('!I', len(data)) + kind + data + struct.pack('!I', zlib.crc32(kind + data))
    header = struct.pack('!2I5B', 32, 32, 8, 2, 0, 0, 0)
    pixels = (b'\0' + bytes((31, 78, 162)) * 32) * 32
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(pixels)) + chunk(b'IEND', b'')


def publish(browser, layers, *, camera=False, status=200, image=None):
    boundary = secrets.token_hex(12)
    start = ('--' + boundary + '\r\n').encode()
    file_part = b'Content-Disposition: form-data; name="image"; filename="sample.png"\r\nContent-Type: image/png\r\n\r\n'
    fields = b'Content-Disposition: form-data; name="overlays"\r\n\r\n' + json.dumps(layers).encode()
    body = start + file_part + (png_sample() if image is None else image) + b'\r\n' + start + fields
    body += ('\r\n--' + boundary + '--\r\n').encode()
    return browser.request('/api/editor/' + ('capture' if camera else 'upload'), body,
                           content_type='multipart/form-data; boundary=' + boundary, status=status)


def check_features(base, mailbox, compose, directory, env):
    guest, owner, reader = (Browser(base) for _ in range(3))
    mail = Browser(mailbox)
    check(guest.request('/editor.html', status=302) == '/login.html', 'Anonymous editor request did not redirect to the login page.')
    check(b'<main' in guest.request('/'), 'The public gallery page is unavailable.')
    passed('Startup, public gallery and anonymous editor redirect.')
    owner.request('/api/auth/register', dict(username='invalid', email='bad@example.test', password='simple'), status=400)
    first = register(owner, mail, 'owner')
    register(reader, mail, 'reader')
    passed('Registration, weak password rejection, sign-in blocked before activation and single-use links.')

    reset = '/api/auth/reset-password'
    owner.request('/api/auth/forgot-password', {'email': first['email']})
    token = mail_token(mail, first['email'], 'Reset your Camagru password', base + '/forgot-password.html')
    first['password'] = new_password()
    owner.request(reset, dict(token=token, password=first['password']))
    owner.request(reset, dict(token=token, password=first['password']), status=400)
    check(owner.request('/api/auth/status')['user'] is None, 'The previous session remained active after password recovery.')
    owner.request('/api/auth/login', first)
    passed('Authentication, email recovery and previous session revocation.')

    for path in ('/editor.html', '/profile.html'):
        with owner.client.open(base + path, timeout=15) as page:
            check(page.status == 200 and page.headers.get('Cache-Control') == 'no-store',
                  f'{path} must request that browsers discard the authenticated page.')
            check(page.headers.get('X-Content-Type-Options') == 'nosniff', f'{path} lost its content-type protection.')

    layers = owner.request('/api/editor/overlays')['overlays']
    check(len(layers) >= 2, 'The composition check needs at least two stickers.')
    publish(owner, [], camera=True, status=400)
    publish(owner, [], image=b'', status=400)
    publish(owner, [], image=b'not an image', status=400)
    results = []
    for selection in ([], layers[:1], layers[:2], [], layers[:1], layers[:2]):
        results.append(publish(owner, selection)['filename'])
    results.append(publish(owner, layers[:1], camera=True)['filename'])
    pngs = [guest.request(path) for path in results[:3]]
    check(all(data.startswith(b'\x89PNG\r\n\x1a\n') for data in pngs) and len(set(pngs)) == 3,
          'Expected three distinct PNG composites.')
    own = owner.request('/api/gallery/me')
    check(own['total'] == 7, 'The studio does not list all published photos.')
    passed('ft_snapchat: required image, uploads with 0/1/2 stickers, capture endpoint and PNG composition.')

    first_page = guest.request('/api/gallery?page=1')['images']
    second_page = guest.request('/api/gallery?page=2')['images']
    check(len(first_page) == 5 and len(second_page) == 2, 'Unexpected number of photos per page.')
    check([item['filename'] for item in first_page + second_page] == results[::-1], 'Photos are not ordered newest first.')
    item = first_page[0]['id']
    photo = f'/api/gallery/{item}'
    reader.request(photo + '/like', {})
    check(reader.request('/api/gallery')['images'][0]['likes'] == 1, 'The like count did not increase.')
    reader.request(photo + '/like', {})
    check(reader.request('/api/gallery')['images'][0]['likes'] == 0, 'The like count did not decrease after removing the like.')
    prefs = owner.request('/api/user/load')
    check(prefs['notify_comments'] == 1, 'Comment notifications should be enabled by default.')
    comment = 'A postcard <from Malaga> & a greeting'
    reader.request(photo + '/comment', {'content': comment})
    subject = 'New comment on your Camagru photo'
    wait_for_mail(mail, first['email'], subject)
    check(guest.request(photo + '/comments')[0]['content'] == comment, 'The retrieved comment differs from the submitted text.')
    passed('ft_instagram: public gallery, pagination, ordering, likes, comments and email delivery.')

    updated = dict(username='newowner', email='newowner@example.test', password=new_password())
    owner.request('/api/user/me', dict(**updated, notify_comments=False), method='PATCH')
    prefs = owner.request('/api/user/load')
    check(all(prefs[key] == updated[key] for key in ('username', 'email')) and prefs['notify_comments'] == 0,
          'The profile changes were not saved.')
    reader.request(photo + '/comment', {'content': 'Second comment'})
    time.sleep(1)
    check(len(messages(mail, first['email'], subject)) == 1 and not messages(mail, updated['email'], subject),
          'A notification was delivered after notifications were disabled.')
    owner.request('/api/auth/logout', {})
    check(owner.request('/api/auth/status')['user'] is None, 'The session remained active after logout.')
    for path in ('/editor.html', '/profile.html'):
        check(owner.request(path, status=302) == '/login.html', f'{path} did not redirect after logout.')
    owner.request('/api/auth/login', dict(username=updated['username'], password=first['password']), status=401)
    owner.request('/api/auth/login', updated)
    passed('Profile changes, disabled notifications, logout and sign-in with updated credentials.')

    guest.request(photo + '/like', {}, status=401)
    guest.request(photo + '/comment', {'content': 'Hello'}, status=401)
    deletion = f'/api/editor/{item}'
    reader.request(deletion, method='DELETE', status=403)
    owner.request(deletion, method='DELETE')
    guest.request(results[-1], status=404)
    passed('CanCanCan: guest restrictions, non-owner deletion denied and owner deletion confirmed.')

    sql = "SELECT COUNT(*), SUM(password_hash REGEXP '^[0-9a-f]{32}:[0-9a-f]{128}$') FROM users;"
    command = compose + ['exec', '-T', 'db', 'sh', '-c',
                         'MYSQL_PWD="$DB_PASSWORD" exec mariadb -N -u "$DB_USER" "$DB_NAME"']
    hashes = subprocess.check_output(command, input=sql, cwd=directory, env=env, text=True)
    check(hashes.split() == ['2', '2'], 'Unexpected password hash format in MariaDB.')
    passed('Security: both MariaDB accounts have the expected salt and scrypt hash format.')
    return updated


def manual_checks(base, mailbox, account, directory):
    # This file lives only inside the private temporary evaluation directory.
    account_file = directory / 'manual' / '.env'
    account_file.parent.mkdir()
    with open(account_file, 'x', opener=lambda path, flags: os.open(path, flags, 0o600)) as out:
        for key in ('username', 'password', 'email'):
            out.write(f'{key.upper()}={account[key]}\n')
    print(f'\nWebsite {base}, Mailpit {mailbox}\nDemo account credentials are in {account_file}')
    print(f'Watch the logs in a second terminal: make -C {directory} logs')
    print('Open browser developer tools and keep the console visible during the checks.')
    items = [
        'Forms: register, activate by email, sign in, reset the password and log out in one click.',
        'Studio: test a real webcam, denied camera access, uploads, previews, stickers, publishing and thumbnails.',
        'Gallery and profile: check pagination, likes, comments, credential changes and notifications.',
        'Security: reload and check that the comment renders as text. Inspect SQL parameter binding.',
        'Compatibility: check the workflows and browser console in Firefox 41+ and Chrome 46+.',
        'Mobile: check all six pages at 320 and 390 px for overlapping elements and usable touch controls.',
    ]
    failed = []
    for item in items:
        print(item)
        if input('Did this check pass? [y/N] ').strip().lower() not in ('y', 'yes'):
            failed.append(item.split(':')[0])
    check(not failed, 'Manual checks still pending: ' + ', '.join(failed))


def find_compose():
    for command in (['docker', 'compose'], ['docker-compose']):
        if shutil.which(command[0]) and subprocess.run(
            command + ['version'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        ).returncode == 0:
            return command
    raise ValueError('Docker Compose was not found. Expected docker compose or docker-compose.')


def check_application_logs(compose, directory, env):
    containers = subprocess.check_output(
        compose + ['ps', '-q', 'backend', 'nginx'], cwd=directory, env=env, text=True
    ).split()
    check(len(containers) == 2, 'Expected a backend container and an Nginx container.')
    # Read the container logs directly to avoid status output from standalone Compose.
    logs = b'\n'.join(
        subprocess.check_output(['docker', 'logs', container], stderr=subprocess.STDOUT, env=env)
        for container in containers
    )
    if logs.strip():
        # Verification and reset links can appear in diagnostics. Redact their query strings.
        diagnostic = re.sub(r'\?[^\s"]+', '?[redacted]', logs.decode(errors='replace'))
        print(diagnostic, file=sys.stderr)
        raise ValueError('The backend or Nginx emitted log output during the checks.')
    passed('The backend and Nginx logs were empty throughout the checks.')


def main():
    parser = argparse.ArgumentParser(description='Evaluate Camagru in an isolated temporary Docker Compose project.')
    parser.add_argument('--manual', action='store_true', help='keep the site running for interactive browser checks')
    args = parser.parse_args()
    check(not args.manual or sys.stdin.isatty(), 'The --manual option requires an interactive terminal.')
    for tool in ('git', 'make', 'docker'):
        check(shutil.which(tool), f'Required tool not found: {tool}')
    compose = find_compose()
    project = 'camagru-eval-' + secrets.token_hex(6)
    directory = Path(tempfile.mkdtemp(prefix=project + '-'))
    compose += ['-p', project, '-f', str(directory / 'docker-compose.yml')]
    started = False
    try:
        copy_submission(directory)
        password = secrets.token_hex(24)
        backend_env = directory / 'backend' / '.env'
        with open(backend_env, 'x', opener=lambda path, flags: os.open(path, flags, 0o600)) as out:
            out.write('DB_HOST=db\nDB_PORT=3306\nDB_USER=camagru\nDB_NAME=camagru\n'
                      'MARIADB_DATABASE=camagru\nMARIADB_USER=camagru\n'
                      f'DB_PASSWORD={password}\nMARIADB_PASSWORD={password}\n'
                      f'MARIADB_ROOT_PASSWORD={secrets.token_hex(24)}\n')
        web_port, mail_port = two_ports()
        base = f'http://127.0.0.1:{web_port}'
        mailbox = f'http://127.0.0.1:{mail_port}'
        # Keep the web and mail interfaces on loopback for the evaluation.
        (directory / '.env').write_text(f'COMPOSE_PROJECT_NAME={project}\nWEB_PORT=127.0.0.1:{web_port}\n'
                                        f'MAIL_PORT={mail_port}\nAPP_URL={base}\n')
        env = {k: v for k, v in os.environ.items() if not k.startswith('COMPOSE_') and k not in
               ('WEB_PORT', 'MAIL_PORT', 'APP_URL', 'MAKEFLAGS', 'GNUMAKEFLAGS', 'MAKEFILES', 'MFLAGS')}
        env['COMPOSE_PROJECT_NAME'] = project
        print(f'Starting {project} with make. The first build may take a few minutes.', flush=True)
        started = True
        subprocess.run(['make', 'up'], cwd=directory, env=env, check=True)
        account = check_features(base, mailbox, compose, directory, env)
        if args.manual:
            manual_checks(base, mailbox, account, directory)
        else:
            print('[MANUAL] Run ./eval.sh --manual for UI, webcam, HTML rendering, compatibility, mobile and console checks.')
        check_application_logs(compose, directory, env)
        if args.manual:
            print('[BONUS] Once all mandatory checks pass, demonstrate asynchronous requests,')
            print('        live preview and sharing. The evaluator assigns a score from 0 to 5.')
        print('Checks complete. The peer evaluator gives the final mandatory and bonus marks.')
    finally:
        if started:
            # This project has a random name, a private directory and its own database volume.
            subprocess.run(compose + ['down', '--volumes', '--rmi', 'local'], cwd=directory, env=env, check=True)
        shutil.rmtree(directory)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError, subprocess.SubprocessError, EOFError, KeyboardInterrupt) as error:
        print(f'[FAIL] {error}', file=sys.stderr)
        sys.exit(1)
