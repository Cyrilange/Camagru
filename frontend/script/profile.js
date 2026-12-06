var logout = withRequests(function* () {
    var res = yield request('/api/auth/logout', { method: 'POST' });
    if (res.ok || res.status === 401) window.location.href = '/wall.html';
});

var loadProfile = withRequests(function* () {
    var res = yield request('/api/user/load', { credentials: 'include' });
    if (!res.ok) return window.location.href = '/login.html';

    var user = yield res.json().catch(() => null);
    if (!user) return;

    var usernameInput = document.getElementById('username');
    var emailInput = document.getElementById('email');
    var notifyInput = document.getElementById('notify_comments');

    if (usernameInput) usernameInput.placeholder = user.username || '';
    if (emailInput) emailInput.placeholder = user.email || '';
    if (notifyInput) notifyInput.checked = !!user.notify_comments;
    document.getElementById('save-btn').disabled = false;
});

document.getElementById('profile-form').addEventListener('submit', withRequests(function* (event) {
    event.preventDefault();
    var body = {};
    var username = document.getElementById('username').value.trim();
    var email = document.getElementById('email').value.trim();
    var password = document.getElementById('password').value;
    var notify_comments = document.getElementById('notify_comments').checked;
    var msg = document.getElementById('msg');

    if (username) body.username = username;
    if (email) body.email = email;
    if (password) body.password = password;
    body.notify_comments = !!notify_comments;

    var res = yield request('/api/user/me', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });

    if (!msg) return;

    if (res.ok) {
        loadProfile();
        msg.textContent = tr('Saved!');
        msg.style.color = 'green';
        var passwordInput = document.getElementById('password');
        if (passwordInput) passwordInput.value = '';
    } else {
        try {
            var err = yield res.json();
            msg.textContent = 'Error: ' + (tr(err.error) || tr('Unable to save changes.'));
        } catch (error) {
            msg.textContent = 'Error: Unable to save changes.';
        }
        msg.style.color = 'red';
    }
}));

loadProfile();