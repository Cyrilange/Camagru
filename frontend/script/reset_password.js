function getToken() {
  var match = window.location.search.match(/[?&]token=([a-f0-9]{64})(?:&|$)/);
  return match && match[1];
}

document.getElementById("reset-form").addEventListener("submit", withRequests(function* (e) {
  e.preventDefault();

  var password = e.target.password.value;
  var confirm = e.target.elements.confirm.value;
  var token = getToken();

  var msg = document.getElementById("msg");

  if (password !== confirm) {
    msg.style.color = "red";
    msg.textContent = tr("Passwords do not match");
    return;
  }

  var res = yield request("/api/auth/reset-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ token, password })
  });

  var data = yield res.json();

  if (res.ok) {
    msg.style.color = "lightgreen";
    msg.textContent = tr("Password updated");
    setTimeout(() => window.location.href = "/login.html", 1500);
  } else {
    msg.style.color = "red";
    msg.textContent = tr(data.error) || tr("Error");
  }
}));