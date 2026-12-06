document.getElementById('register-form').addEventListener('submit', withRequests(function* (e) {
  e.preventDefault();

  var form = e.target.elements;
  var data = {
    username: form.username.value,
    email: form.email.value,
    password: form.password.value
  };

  var res = yield request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });

  var goodDiv = document.getElementById('good-message');
  var errorDiv = document.getElementById('error-message');

  if (res.ok) {
    if (goodDiv) {
      goodDiv.textContent = tr('If registration is available, check your email to activate the account.');
    }
    if (errorDiv) {
      errorDiv.textContent = '';
    }
    return;
  }

  var message = tr('Error during registration. Please verify your information.');
  try {
    var err = yield res.json();
    if (err && err.error) message = tr(err.error);
  } catch (error) {}

  if (goodDiv) goodDiv.textContent = '';
  if (errorDiv) {
    errorDiv.textContent = message;
  }
}));