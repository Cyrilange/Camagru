var currentPage = 1;
var perPage = 5;

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function showPostMessage(imageId, message) {
    var msg = document.getElementById(`auth-msg-${imageId}`);
    if (!msg) return;
    msg.textContent = message;
    msg.hidden = false;
    setTimeout(() => { msg.hidden = true; }, 3000);
}

var galleryStatus = document.getElementById('gallery-status');
var loading = false;
var pageCount = 1;
eachElement('.page-label', label => { label.textContent = tr('Page {page} of {total}', { page: 1, total: 1 }); });

function showShare(imageId, button) {
    var panel = document.getElementById('share-' + imageId);
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) prepareInstagram(panel);
}

function prepareInstagram(panel) {
    var nativeButton = panel.querySelector('.instagram-native');
    if (!navigator.share || !navigator.canShare || typeof File !== 'function' ||
        nativeButton.getAttribute('data-preparing')) return;

    var download = panel.querySelector('.share-download');
    nativeButton.setAttribute('data-preparing', 'true');
    fetch(download.href, { credentials: 'same-origin' }).then(response => {
        if (!response.ok) throw new Error('Photo unavailable');
        return response.blob();
    }).then(blob => {
        var file = new File([blob], 'camagru-' + download.href.split('/').pop(), { type: blob.type });
        var shareData = { files: [file] };
        if (!navigator.canShare(shareData)) return;

        var fallback = panel.querySelector('.instagram-link');
        nativeButton.hidden = false;
        fallback.hidden = true;
        nativeButton.addEventListener('click', () => {
            navigator.share(shareData).catch(error => {
                if (error.name !== 'AbortError') {
                    nativeButton.hidden = true;
                    fallback.hidden = false;
                    fallback.focus();
                }
            });
        });
    }).catch(() => {
        nativeButton.removeAttribute('data-preparing');
    });
}

function copyPhotoLink(imageId, button) {
    var input = document.getElementById('link-' + imageId);
    var copied = () => {
        button.textContent = tr('Link copied');
        setTimeout(() => { button.textContent = tr('Copy link'); }, 1800);
    };
    var select = () => {
        input.focus();
        input.select();
        if (document.execCommand('copy')) copied();
    };
    if (navigator.clipboard) navigator.clipboard.writeText(input.value).then(copied, select);
    else select();
}

var loadPosts = withRequests(function* (page) {
    if (loading || page < 1 || page > pageCount) return;
    loading = true;
    eachElement('.gallery-pagination button', button => { button.disabled = true; });
    galleryStatus.textContent = tr('Loading photos…');
    try {
        var res = yield request(`/api/gallery?page=${page}&limit=${perPage}`);
        if (!res.ok) {
            galleryStatus.textContent = tr('Unable to load photos. Try again.');
            return;
        }

        var data = yield res.json();
        var images = data.images;
        var feed = document.querySelector('.feed');
        feed.innerHTML = images.map(post => {
            var photo = photoPath(post.filename);
            var share = window.location.origin + photo;
            var encodedShare = encodeURIComponent(share);
            return `
            <article class="post">
                <div class="post-header">
                    <div class="avatar" aria-hidden="true">${escapeHtml((post.username || '').charAt(0).toUpperCase() || '?')}</div>
                    <div class="post-author">
                        <p class="username">${escapeHtml(post.username)}</p>
                        <p class="date">${new Date(post.created_at).toLocaleDateString(appLanguage)}</p>
                    </div>
                </div>
                <a href="${photo}" class="post-photo" target="_blank" rel="noopener">
                    <img src="${photo}" alt="${escapeHtml(tr('Photo by {author}', { author: post.username }))}">
                </a>
                <div class="actions">
                    <button type="button" class="likes${post.liked_by_me ? ' liked' : ''}" aria-label="${tr('Like photo')}" aria-pressed="${Boolean(post.liked_by_me)}" onclick="toggleLike(${post.id}, this)">${post.liked_by_me ? '♥' : '♡'} <span>${post.likes}</span></button>
                    <button type="button" class="com" aria-label="${tr('Show comments')}" aria-expanded="false" onclick="toggleComments(${post.id}, this)">${tr('Comments')} <span>${post.comments}</span></button>
                    <button type="button" class="share-button" aria-expanded="false" onclick="showShare(${post.id}, this)">${tr('Share')}</button>
                </div>
                <div id="share-${post.id}" class="share-panel" hidden>
                    <div class="share-link">
                        <input id="link-${post.id}" aria-label="${tr('Photo link')}" value="${escapeHtml(share)}" readonly>
                        <button type="button" onclick="copyPhotoLink(${post.id}, this)">${tr('Copy link')}</button>
                    </div>
                    <div class="share-destinations">
                        <a target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodedShare}">Facebook</a>
                        <a target="_blank" rel="noopener" href="https://wa.me/?text=${encodedShare}">WhatsApp</a>
                        <a class="instagram-link" target="_blank" rel="noopener" href="https://www.instagram.com/">Instagram</a>
                        <button class="instagram-native" type="button" hidden>Instagram</button>
                        <a class="share-download" href="${photo}" download>${tr('Download photo')}</a>
                    </div>
                    <p class="share-note muted">${tr('Choose Instagram if offered, or download the photo and post it in Instagram.')}</p>
                </div>
                <p id="auth-msg-${post.id}" class="post-message" role="status" hidden></p>
                <div id="comments-${post.id}" class="comments-section" hidden>
                    <div id="comments-list-${post.id}"></div>
                    <form class="comment-form" onsubmit="submitComment(${post.id}); return false;">
                        <input type="text" id="comment-input-${post.id}" placeholder="${tr('Add a comment…')}" aria-label="${tr('Comment')}" maxlength="2000" required>
                        <button type="submit">${tr('Post')}</button>
                    </form>
                </div>
            </article>`;
        }).join('');

        if (page !== currentPage) window.scrollTo(0, 0);
        currentPage = page;
        pageCount = Math.max(1, Math.ceil(data.total / perPage));
        document.getElementById('gallery-count').textContent = data.total + (data.total === 1 ? ' photo' : ' photos');
        galleryStatus.textContent = images.length ? '' : tr('No photos yet. Open the studio to create one.');
        eachElement('.page-label', label => { label.textContent = tr('Page {page} of {total}', { page: currentPage, total: pageCount }); });
    } finally {
        loading = false;
        eachElement('.page-previous', button => { button.disabled = currentPage <= 1; });
        eachElement('.page-next', button => { button.disabled = currentPage >= pageCount; });
    }
});

eachElement('.page-next', button => button.addEventListener('click', () => loadPosts(currentPage + 1)));
eachElement('.page-previous', button => button.addEventListener('click', () => loadPosts(currentPage - 1)));

var logout = withRequests(function* () {
    var res = yield request('/api/auth/logout', { method: 'POST' });
    if (res.ok) window.location.href = '/wall.html';
});

var updateAuthUI = withRequests(function* () {
    var loginBtn = document.getElementById('login-btn');
    var logoutBtn = document.getElementById('logout');
    var profile = document.getElementById('profile-link');

    var res = yield request('/api/auth/status', { credentials: 'include' });
    var data = res.ok ? yield res.json() : {};
    loginBtn.hidden = Boolean(data.user);
    logoutBtn.hidden = !data.user;
    profile.hidden = !data.user;
});

var toggleLike = withRequests(function* (imageId, el) {
    if (document.getElementById('logout').hidden) {
        showPostMessage(imageId, tr('Log in to like the photo.'));
        return;
    }
    if (el.disabled) return;
    el.disabled = true;
    try {
        var res = yield request(`/api/gallery/${imageId}/like`, { method: 'POST' });
        if (!res.ok) {
            showPostMessage(imageId, res.status === 401 ? tr('Please log in again.') : tr('Unable to update this photo.'));
            return;
        }
        var data = yield res.json();
        var counter = el.querySelector('span');
        var count = parseInt(counter.textContent, 10) || 0;
        var liked = data.message === 'like added';
        el.firstChild.nodeValue = liked ? '♥ ' : '♡ ';
        counter.textContent = Math.max(0, count + (liked ? 1 : -1));
        el.classList.toggle('liked', liked);
        el.setAttribute('aria-pressed', String(liked));
    } finally {
        el.disabled = false;
    }
});
window.toggleLike = toggleLike;

var toggleComments = withRequests(function* (imageId, button) {
    var section = document.getElementById(`comments-${imageId}`);
    section.hidden = !section.hidden;
    button.setAttribute('aria-expanded', String(!section.hidden));
    if (!section.hidden) yield loadComments(imageId);
});
window.toggleComments = toggleComments;

var loadComments = withRequests(function* (imageId) {
    var res = yield request(`/api/gallery/${imageId}/comments`, {
        credentials: 'include'
    });
    if (!res.ok) return;

    var comments = yield res.json().catch(() => []);
    var list = document.getElementById(`comments-list-${imageId}`);
    if (!list) return;

    list.innerHTML = comments.map(c => `
        <div class="comment">
            <strong>${escapeHtml(c.username)}</strong> ${escapeHtml(c.content)}
        </div>
    `).join('');
});

var submitComment = withRequests(function* (imageId) {
    var input = document.getElementById(`comment-input-${imageId}`);
    if (!input) return;

    if (document.getElementById('logout').hidden) {
        showPostMessage(imageId, tr('Log in to comment.'));
        return;
    }
    var content = input.value.trim();
    if (!content) return;

    var res = yield request(`/api/gallery/${imageId}/comment`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content })
    });

    if (!res.ok) {
        showPostMessage(imageId, res.status === 401 ? tr('Please log in again.') : tr('Unable to update this photo.'));
        return;
    }

    if (res.ok) {
        input.value = '';
        yield loadComments(imageId);
        var section = document.getElementById(`comments-${imageId}`);
        if (!section) return;
        var comEl = section.parentNode.querySelector('.com span');
        if (comEl) {
            var count = parseInt(comEl.textContent, 10) || 0;
            comEl.textContent = count + 1;
        }
    }
});
window.submitComment = submitComment;

function init() {
    updateAuthUI();
    loadPosts(1);
    var logoutBtn = document.getElementById('logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }
}

init();