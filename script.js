const DEFAULT_SERVER_URL = 'http://130.61.102.57:31200';
const BACKEND_URL = 'https://hint-flooring-suggestion-instructional.trycloudflare.com';

const isSameOrigin = window.location.origin && window.location.origin.startsWith('http') && !window.location.hostname.includes('github.io');
const API_BASE_URL = isSameOrigin
  ? ''
  : (BACKEND_URL ? BACKEND_URL.replace(/\/+$/, '') : DEFAULT_SERVER_URL);

const fileInput = document.getElementById('fileInput');
const uploadBtn = document.getElementById('uploadBtn');
const submitBtn = document.getElementById('submitBtn');
const submitBtnText = document.getElementById('submitBtnText');
const preview = document.getElementById('preview');
const previewImage = document.getElementById('previewImage');
const previewPlaceholder = document.getElementById('previewPlaceholder');
const instaHandle = document.getElementById('instaHandle');
const statusBox = document.getElementById('statusBox');
const statusTitle = document.getElementById('statusTitle');
const statusDesc = document.getElementById('statusDesc');
const resetBtn = document.getElementById('resetBtn');

const infoBtn = document.getElementById('infoBtn');
const infoModal = document.getElementById('infoModal');
const closeInfoBtn = document.getElementById('closeInfoBtn');
const infoModalBackdrop = document.getElementById('infoModalBackdrop');

let selectedFile = null;

function showStatus(type, title, desc) {
  statusBox.className = `status-box ${type}`;
  statusTitle.textContent = title;
  statusDesc.textContent = desc;
  statusBox.style.display = type === 'loading' ? 'flex' : 'block';
}

function hideStatus() {
  statusBox.style.display = 'none';
  statusBox.className = 'status-box';
}

function resetForm() {
  selectedFile = null;
  fileInput.value = '';
  previewImage.src = '';
  previewImage.hidden = true;
  previewPlaceholder.hidden = false;
  preview.classList.remove('has-image');
  submitBtn.disabled = true;
  submitBtn.classList.remove('is-loading');
  submitBtnText.textContent = 'Melden';
  uploadBtn.disabled = false;
  instaHandle.disabled = false;
  resetBtn.hidden = true;
  hideStatus();
}

function handleFileSelection(file) {
  if (!file) return;

  // Max 15 MB limit
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    showStatus('error', 'Datei zu groß', 'Das Bild darf maximal 15 MB groß sein.');
    fileInput.value = '';
    return;
  }

  // Validate MIME type
  const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    showStatus('error', 'Ungültiges Dateiformat', 'Bitte lade ein JPG-, PNG- oder WebP-Bild hoch.');
    fileInput.value = '';
    return;
  }

  selectedFile = file;
  const reader = new FileReader();
  reader.onload = (e) => {
    previewImage.src = e.target.result;
    previewImage.hidden = false;
    previewPlaceholder.hidden = true;
    preview.classList.add('has-image');
    submitBtn.disabled = false;
    hideStatus();
    resetBtn.hidden = true;
  };
  reader.readAsDataURL(file);
}

uploadBtn.addEventListener('click', () => fileInput.click());

preview.addEventListener('click', () => {
  if (!selectedFile) fileInput.click();
});

preview.addEventListener('dragover', (e) => {
  e.preventDefault();
  if (!selectedFile) preview.classList.add('dragover');
});

preview.addEventListener('dragleave', () => preview.classList.remove('dragover'));

preview.addEventListener('drop', (e) => {
  e.preventDefault();
  preview.classList.remove('dragover');
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    handleFileSelection(e.dataTransfer.files[0]);
  }
});

fileInput.addEventListener('change', () => {
  if (fileInput.files && fileInput.files[0]) {
    handleFileSelection(fileInput.files[0]);
  }
});

// Modal handlers
if (infoBtn && infoModal) {
  infoBtn.addEventListener('click', () => { infoModal.hidden = false; });
  const closeModal = () => { infoModal.hidden = true; };
  if (closeInfoBtn) closeInfoBtn.addEventListener('click', closeModal);
  if (infoModalBackdrop) infoModalBackdrop.addEventListener('click', closeModal);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !infoModal.hidden) closeModal();
  });
}

async function compressImageForUpload(file, maxDimension = 2048, quality = 0.85) {
  if (file.size <= 600 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;

      if (width <= maxDimension && height <= maxDimension && file.size < 1.2 * 1024 * 1024) {
        return resolve(file);
      }

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
          } else {
            const cleanName = (file.name || 'report.jpg').replace(/\.[^.]+$/, '.jpg');
            resolve(new File([blob], cleanName, { type: 'image/jpeg', lastModified: Date.now() }));
          }
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

submitBtn.addEventListener('click', async () => {
  if (!selectedFile) return;

  const handle = instaHandle.value.trim();

  if (handle) {
    const rawUser = handle.startsWith('@') ? handle.slice(1) : handle;
    const valid = /^[a-zA-Z0-9._]{1,30}$/.test(rawUser);
    if (!valid) {
      showStatus('error', 'Ungültiger Instagram-Name', 'Erlaubt sind 1–30 Zeichen (Buchstaben, Zahlen, Punkte, Unterstriche).');
      return;
    }
  }

  submitBtn.disabled = true;
  submitBtn.classList.add('is-loading');
  uploadBtn.disabled = true;
  instaHandle.disabled = true;
  submitBtnText.textContent = 'Analysiere...';

  showStatus(
    'loading',
    'KI analysiert Bild...',
    'Die KI prüft, ob es sich um ein Kraftfahrzeug und eine Parksituation handelt...'
  );

  const fileToUpload = await compressImageForUpload(selectedFile);
  const formData = new FormData();
  formData.append('file', fileToUpload);
  if (handle) {
    formData.append('instaHandle', handle);
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/upload`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (response.ok && data.success) {
      const reason = data.analysis?.reason || 'Fahrzeug erfolgreich verifiziert.';
      const handleNote = data.instagram_handle ? ` (Instagram: ${data.instagram_handle})` : '';
      const channelInfo = data.discord_channels_count > 1 ? ` in ${data.discord_channels_count} Kanälen` : '';
      showStatus(
        'success',
        'Falschparker verifiziert und auf Discord gepostet',
        `${reason} Erfolgreich per Bot${channelInfo} geteilt.${handleNote}`
      );
      resetBtn.hidden = false;
    } else if (response.status === 409) {
      const errorMsg = data.detail || 'Dieses Foto wurde bereits gemeldet. Duplikate sind nicht erlaubt.';
      showStatus('error', 'Bereits gemeldet', errorMsg);
      submitBtn.disabled = false;
      uploadBtn.disabled = false;
      instaHandle.disabled = false;
    } else if (response.status === 422) {
      const reason = data.analysis?.reason || data.message || 'Kein Kraftfahrzeug auf dem Bild erkennbar.';
      showStatus(
        'error',
        'Kein Falschparker erkannt',
        `Die KI meldet: "${reason}". Bitte lade nur Fotos von Fahrzeugen bzw. Falschparkern hoch.`
      );
      submitBtn.disabled = false;
      uploadBtn.disabled = false;
      instaHandle.disabled = false;
    } else {
      const errorMsg = data.detail || data.message || `Serverfehler (${response.status})`;
      showStatus('error', 'Fehler beim Upload', errorMsg);
      submitBtn.disabled = false;
      uploadBtn.disabled = false;
      instaHandle.disabled = false;
    }
  } catch (err) {
    showStatus(
      'error',
      'Verbindungsfehler',
      `Backend nicht erreichbar (${API_BASE_URL}). Stelle sicher, dass der Server läuft.`
    );
    submitBtn.disabled = false;
    uploadBtn.disabled = false;
    instaHandle.disabled = false;
  } finally {
    submitBtn.classList.remove('is-loading');
    submitBtnText.textContent = 'Melden';
  }
});

resetBtn.addEventListener('click', resetForm);
