function request(url, options) {
    options = options || {};
    options.credentials = 'same-origin';
    if (options.method && options.method !== 'GET' && options.method !== 'HEAD') {
        options.headers = options.headers || {};
        options.headers['X-Camagru-Request'] = '1';
    }
    return fetch(url, options).catch(function () {
        return {
            ok: false,
            status: 0,
            json: function () {
                return Promise.resolve({ error: tr('Could not reach Camagru. Please try again.') });
            }
        };
    });
}

var accountLogout = document.getElementById('account-logout');
if (accountLogout) {
    request('/api/auth/status').then(function (res) {
        return res.ok ? res.json() : {};
    }).then(function (data) {
        accountLogout.hidden = !data.user;
    }).catch(function () {
        accountLogout.hidden = true;
    });
    accountLogout.addEventListener('click', withRequests(function* () {
        var res = yield request('/api/auth/logout', { method: 'POST' });
        if (res.ok || res.status === 401) window.location.href = '/wall.html';
    }));
}

// Runs a generator that yields promises so older browsers can follow the same request flow.
function withRequests(action) {
    return function () {
        var steps = action.apply(this, arguments);
        function advance(method, value) {
            var step;
            try {
                step = steps[method](value);
            } catch (error) {
                return Promise.reject(error);
            }
            if (step.done) return Promise.resolve(step.value);
            return Promise.resolve(step.value).then(
                function (result) { return advance('next', result); },
                function (error) { return advance('throw', error); }
            );
        }
        return advance('next').catch(function () {
            window.alert(tr('Camagru could not complete this action.'));
        });
    };
}

function eachElement(selector, action) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), action);
}

function photoPath(filename) {
    var match = /^(?:\.\/|\/)uploads\/([a-zA-Z0-9_-]+\.(?:png|jpe?g|webp))$/.exec(filename);
    return match ? '/uploads/' + match[1] : '';
}
