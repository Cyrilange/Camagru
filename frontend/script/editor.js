var logout = withRequests(function* () {
    var res = yield request('/api/auth/logout', { method: 'POST' });
    if (res.ok) {
        window.location.href = '/wall.html';
    }
});
window.logout = logout;

var photos = [];
var currentPage = 1;
var perPage = 5;

function renderPhotos() {
    var container = document.getElementById('previous-photos');
    container.innerHTML = '';
    if (!photos || photos.length === 0) {
        container.innerHTML = '<p>' + tr('No photo yet') + '</p>';
        return;
    }
    container.innerHTML = photos.map(photo => `
        <figure>
            <a href="${photoPath(photo.filename)}"><img src="${photoPath(photo.filename)}" alt="${tr('Published photo')}"></a>
            <figcaption>
                <a href="${photoPath(photo.filename)}" download>${tr('Download')}</a>
                <button type="button" aria-label="${tr('Delete photo')}" onclick="deletePhoto(${photo.id})">${tr('Delete')}</button>
            </figcaption>
        </figure>
    `).join('');
}


var deletePhoto = withRequests(function* (id) {
    if (!confirm(tr('Delete this photo?'))) return;

    var res = yield request(`/api/editor/${id}`, {
        method: 'DELETE',
        credentials: 'include'
    });

    if (res.ok) {
        loadPhotos(currentPage);
    } else {
        var err = yield res.json();
        alert('Error: ' + err.error);
    }
});
window.deletePhoto = deletePhoto;


var loadPhotos = withRequests(function* (page) {
    page = page || 1;
    var res = yield request(`/api/gallery/me?page=${page}&limit=${perPage}`, {
        credentials: 'include'
    });

    if (!res.ok) return;

    var data = yield res.json().catch(() => ({}));
    var total = data.total || 0;
    var lastPage = Math.max(1, Math.ceil(total / perPage));
    if (page > lastPage) return yield loadPhotos(lastPage);
    currentPage = page;
    photos = data.images || [];
    renderPhotos();

    var nextBtn = document.getElementById('nextPage');
    var prevBtn = document.getElementById('prevPage');
    var pageInfo = document.getElementById('pageInfo');

    if (nextBtn) nextBtn.disabled = (page * perPage >= total);
    if (prevBtn) prevBtn.disabled = (page === 1);
    if (pageInfo) {
        pageInfo.textContent = total > 0
            ? tr('Page {page} of {total}', { page: page, total: Math.ceil(total / perPage) })
            : tr('0 photos');
    }
});

document.getElementById('nextPage').addEventListener('click', () => {
    currentPage++;
    loadPhotos(currentPage);
});

document.getElementById('prevPage').addEventListener('click', () => {
    if (currentPage > 1) {
        currentPage--;
        loadPhotos(currentPage);
    }
});

var selectedOverlays = [];
var maxOverlays = 0;
var layerSummary = document.getElementById('layer-summary');
var clearLayers = document.getElementById('clear-overlays');
var layerPreview = document.getElementById('overlay-preview');
var uploadInput = document.getElementById('upload-image');
var sourceName = document.getElementById('source-name');
var stageEmpty = document.getElementById('stage-empty');
var selectedFilter = 'none';
var captureBtn = document.getElementById('capture');
var video = document.getElementById('video-webcam');
var previewImg = document.getElementById('preview-image');
var currentStream = null;
var uploadedFile = null;
var previewUrl = null;
var saving = false;
var editorStatus = document.getElementById('editor-status');

function updateCaptureButton() {
    var ready = uploadedFile ? previewImg.complete && previewImg.naturalWidth : !video.hidden && video.readyState >= 2 && video.videoWidth;
    var canPublish = uploadedFile || selectedOverlays.length > 0;
    captureBtn.disabled = saving || !ready || !canPublish;
    stageEmpty.hidden = Boolean(ready);
    captureBtn.textContent = saving ? tr('Publishing…') : tr('Publish photo');
    document.getElementById('publish-hint').textContent = !ready
        ? tr('Choose a photo or use the camera.')
        : canPublish ? tr('Your photo will appear in the public gallery.') : tr('Select at least one layer to capture a photo.');
}

function sizeCameraPreview() {
    if (!video.hidden && video.videoWidth) video.style.height = video.clientWidth + 'px';
}
video.addEventListener('loadeddata', () => {
    sizeCameraPreview();
    updateCaptureButton();
});
window.addEventListener('resize', sizeCameraPreview);
previewImg.addEventListener('load', updateCaptureButton);
previewImg.addEventListener('error', () => {
    editorStatus.textContent = tr('Choose a JPEG, PNG or WebP photo.');
    updateCaptureButton();
});

var loadOverlays = withRequests(function* () {
    var res = yield request('/api/editor/overlays');
    var data = yield res.json();
    var list = document.getElementById('overlays-list');
    if (!res.ok) {
        editorStatus.textContent = tr(data.error) || tr('Unable to load overlays.');
        return;
    }
    maxOverlays = data.maxOverlays || 1;
    var labels = {
        'smiley-joy.png': tr('Joy'), 'smiley-wink.png': tr('Wink'), 'smiley-hearts.png': tr('Heart eyes'),
        '580b585b2edbce24c47b2407.png': tr('Gold frame'), '612d03eafe2fdd00041d6f58.png': tr('Band logo'),
        'arrow.png': tr('Arrow'), 'ghost.png': tr('Ghost'), 'goldenDoor.png': tr('Parchment'), 'ornette.png': tr('Curtain'), 'red.png': tr('Flower frame')
    };
    var available = data.overlays.slice().sort((first, second) =>
        Number(second.indexOf('smiley-') === 0) - Number(first.indexOf('smiley-') === 0));
    available.forEach(name => {
        var label = labels[name] || name.replace(/\.png$/, '').replace(/[-_]/g, ' ');
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'overlay-thumb';
        button.setAttribute('data-name', name);
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-pressed', 'false');
        var art = document.createElement('span');
        art.className = 'overlay-art';
        var sample = document.createElement('img');
        sample.src = '/uploads/overlays/' + name;
        sample.alt = '';
        var text = document.createElement('span');
        text.textContent = label;
        art.appendChild(sample);
        button.appendChild(art);
        button.appendChild(text);
        button.addEventListener('click', () => toggleOverlay(name));
        list.appendChild(button);
    });
    renderLayers();
});

function renderLayers() {
    layerPreview.textContent = '';
    selectedOverlays.forEach(name => {
        var image = document.createElement('img');
        image.src = '/uploads/overlays/' + name;
        image.alt = '';
        layerPreview.appendChild(image);
    });

    eachElement('.overlay-thumb', button => {
        var order = selectedOverlays.indexOf(button.dataset.name) + 1;
        button.setAttribute('aria-pressed', String(Boolean(order)));
        if (order) button.setAttribute('data-order', order);
        else button.removeAttribute('data-order');
    });
    clearLayers.disabled = selectedOverlays.length === 0;
    layerSummary.textContent = selectedOverlays.length
        ? tr('{count} / {max} selected · last added is on top', { count: selectedOverlays.length, max: maxOverlays })
        : tr('Pick layers to stack from back to front.');
    updateCaptureButton();
}

function toggleOverlay(name) {
    var index = selectedOverlays.indexOf(name);
    if (index >= 0) selectedOverlays.splice(index, 1);
    else if (selectedOverlays.length < maxOverlays) selectedOverlays.push(name);
    else {
        editorStatus.textContent = tr('Remove a layer before adding another.');
        return;
    }
    editorStatus.textContent = '';
    renderLayers();
}

clearLayers.addEventListener('click', () => {
    selectedOverlays = [];
    editorStatus.textContent = '';
    renderLayers();
});

function cameraStream() {
    var constraints = { video: { width: 300, height: 300 } };
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
        return navigator.mediaDevices.getUserMedia(constraints);

    var legacy = navigator.getUserMedia || navigator.webkitGetUserMedia || navigator.mozGetUserMedia;
    if (!legacy) return Promise.reject(new Error('Camera unavailable'));
    // Older camera APIs use browser-specific constraints. The canvas handles cropping and sizing.
    return new Promise((resolve, reject) => legacy.call(navigator, { video: true }, resolve, reject));
}

var cameraPending = false;
var startCamera = withRequests(function* () {
    if (cameraPending) return;
    cameraPending = true;
    try {
        if (!currentStream) {
            currentStream = yield cameraStream();
            if ('srcObject' in video) video.srcObject = currentStream;
            else if ('mozSrcObject' in video) video.mozSrcObject = currentStream;
            else video.src = URL.createObjectURL(currentStream);
        }
        if (!uploadedFile) {
            video.hidden = false;
            sizeCameraPreview();
            sourceName.textContent = tr('Camera');
        }
    } catch (error) {
        video.hidden = true;
        if (!uploadedFile) editorStatus.textContent = tr('Camera unavailable. You can upload a photo.');
    } finally {
        cameraPending = false;
    }
    updateCaptureButton();
});

document.getElementById('use-camera').addEventListener('click', () => {
    uploadInput.value = '';
    uploadedFile = null;
    previewImg.hidden = true;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    editorStatus.textContent = '';
    startCamera();
});

uploadInput.addEventListener('change', () => {
    var file = uploadInput.files[0];
    if (!file) return;
    if (file.size >= 5 * 1024 * 1024) {
        uploadInput.value = '';
        editorStatus.textContent = tr('Choose a photo smaller than 5 MB.');
        return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    uploadedFile = file;
    previewUrl = URL.createObjectURL(file);
    previewImg.src = previewUrl;
    previewImg.hidden = false;
    video.hidden = true;
    sourceName.textContent = file.name;
    editorStatus.textContent = '';
    updateCaptureButton();
});

eachElement('.filter-btn', btn => {
    btn.disabled = !('filter' in previewImg.style);
    btn.addEventListener('click', () => {
        eachElement('.filter-btn', b => b.setAttribute('aria-pressed', 'false'));
        btn.setAttribute('aria-pressed', 'true');
        selectedFilter = btn.dataset.filter;
        video.style.filter = selectedFilter;
        previewImg.style.filter = selectedFilter;
    });
});

function encodeCanvas(canvas) {
    if (canvas.toBlob) return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg'));
    var data = atob(canvas.toDataURL('image/jpeg').split(',')[1]);
    var bytes = new Uint8Array(data.length);
    for (var index = 0; index < data.length; index++) bytes[index] = data.charCodeAt(index);
    return Promise.resolve(new Blob([bytes], { type: 'image/jpeg' }));
}

captureBtn.addEventListener('click', withRequests(function* () {
    if (captureBtn.disabled) return;
    var layers = selectedOverlays.slice();
    var endpoint = uploadedFile ? '/api/editor/upload' : '/api/editor/capture';
    saving = true;
    updateCaptureButton();
    editorStatus.textContent = '';
    try {
        var image = uploadedFile;
        if (!image) {
            var canvas = document.createElement('canvas');
            var width = video.videoWidth;
            var height = video.videoHeight;
            var crop = Math.min(width, height);
            canvas.width = canvas.height = 300;
            canvas.getContext('2d').drawImage(video, (width - crop) / 2, (height - crop) / 2, crop, crop, 0, 0, 300, 300);
            image = yield encodeCanvas(canvas);
            if (!image) throw new Error('Empty image');
        }

        var form = new FormData();
        form.append('image', image, 'capture');
        form.append('overlays', JSON.stringify(layers));
        form.append('filter', selectedFilter);
        var res = yield request(endpoint, { method: 'POST', body: form });
        if (res.ok) {
            editorStatus.textContent = tr('Photo published.');
            yield loadPhotos(1);
        } else {
            var error = yield res.json().catch(() => ({}));
            editorStatus.textContent = tr(error.error) || tr('Unable to save this photo.');
        }
    } finally {
        saving = false;
        updateCaptureButton();
    }
}));

updateCaptureButton();
loadOverlays();
startCamera();
loadPhotos(1);
