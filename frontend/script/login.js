function showError(message) {
  var box = document.getElementById('login-error');
  if (!box) return;
  box.textContent = message;
}

function showRegisterPrompt() {
  var box = document.getElementById('login-error');
  if (!box) return;

  box.innerHTML = `
    ${tr('Invalid credentials.')}<br>
    <button id="go-register" style="margin-top:10px;">
      ${tr('Do you want to register?')}
    </button>
  `;

  var goRegister = document.getElementById('go-register');
  if (goRegister) {
    goRegister.addEventListener('click', () => {
      window.location.href = '/register.html';
    });
  }
}

document.getElementById('login-form').addEventListener('submit', withRequests(function* (e) {
  e.preventDefault();

  var form = e.target.elements;
  var data = {
    username: form.username.value.trim(),
    password: form.password.value
  };

  var res = yield request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Camagru-Form': '1' },
    credentials: 'include',
    body: JSON.stringify(data)
  });

  var result = yield res.json().catch(function () { return {}; });
  if (res.ok && result.success) {
    window.location.href = '/wall.html';
    return;
  }

  if (result.status === 401 || res.status === 401) showRegisterPrompt();
  else showError(tr(result.error) || tr('Unable to login.'));
}));

document.getElementById('forgot-form').addEventListener('submit', withRequests(function* (e) {
  e.preventDefault();

  var form = e.target.elements;
  var res = yield request('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: form.email.value })
  });

  var msg = document.getElementById('msg');
  if (!msg) return;

  if (res.ok) {
    msg.textContent = tr('Reset link sent to your email.');
  } else {
    try {
      var err = yield res.json();
      msg.textContent = err && tr(err.error) || tr('Email not found.');
    } catch (error) {
      msg.textContent = tr('Email not found.');
    }
  }
}));
