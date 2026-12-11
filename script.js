const uploadUrl = location.hostname.endsWith('.github.io')
  ? 'https://censor-plate.javon-web.de/scheissparker-api/upload'
  : '/api/upload';

const report = document.getElementById('report');
const fileInput = document.getElementById('fileInput');
const pick = document.getElementById('pick');
const preview = document.getElementById('preview');
const dropPrompt = document.getElementById('dropPrompt');
const fileRow = document.getElementById('fileRow');
const fileName = document.getElementById('fileName');
const remove = document.getElementById('remove');
const submit = document.getElementById('submit');
const submitLabel = document.getElementById('submitLabel');
const reset = document.getElementById('reset');
const status = document.getElementById('status');

let selectedFile = null;
let previewUrl = '';
let uploading = false;
let submitted = false;


const progressBox = document.getElementById('uploadProgress');
const progressBar = document.getElementById('progressBar');
const progressFill = document.getElementById('progressFill');
const detectorStep = document.getElementById('detectorStep');
const fallbackStep = document.getElementById('fallbackStep');
const confidenceFormat = new Intl.NumberFormat('de-DE', { style: 'percent' });
const shortPause = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350;

function setProgress(value) {
  progressBar.setAttribute('aria-valuenow', String(value));
  progressFill.style.width = `${value}%`;
}

function setStep(step, state, text) {
  step.dataset.state = state;
  step.querySelector('.step-icon').textContent = { pending: '…', yes: '✓', no: '✕', skipped: '–' }[state];
  step.querySelector('.step-detail').textContent = text;
}

function showVerdict(step, analysis, includeConfidence) {
  const title = analysis.is_car ? 'Fahrzeug erkannt' : 'Kein Fahrzeug erkannt';
  const score = includeConfidence && Number.isFinite(analysis.confidence)
    ? ` (${confidenceFormat.format(analysis.confidence)} Konfidenz)`
    : '';
  setStep(step, analysis.is_car ? 'yes' : 'no', `${title}${step === fallbackStep ? ` · ${analysis.model_used}` : ""}${score}`);
}

function startProgress() {
  setProgress(0);
  progressBar.classList.remove('failed');
  setStep(detectorStep, 'pending', 'Prüfung läuft …');
  setStep(fallbackStep, 'skipped', 'Wartet auf das lokale Ergebnis');
  progressBox.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (uploading && progressBar.getAttribute('aria-valuenow') === '0') setProgress(48);
  }));
}

async function readUpload(response) {
  if (!response.headers.get('content-type')?.includes('application/x-ndjson')) {
    return { status: response.status, data: await response.json().catch(() => ({})) };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result;
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line);
        switch (event.type) {
          case 'detector_result':
            setProgress(50);
            showVerdict(detectorStep, event.analysis, event.analysis.is_car);
            if (event.analysis.is_car) setStep(fallbackStep, 'skipped', 'Nicht nötig');
            await new Promise(resolve => setTimeout(resolve, shortPause));
            if (event.analysis.is_car) setProgress(88);
            break;
          case 'fallback_started':
            setStep(fallbackStep, 'pending', 'OpenRouter prüft das Foto …');
            setProgress(84);
            break;
          case 'fallback_result':
            showVerdict(fallbackStep, event.analysis, true);
            setProgress(92);
            await new Promise(resolve => setTimeout(resolve, shortPause));
            break;
          case 'result':
            setProgress(100);
            result = event;
            break;
          case 'error':
            result = { status: event.status, data: { detail: event.message } };
            break;
        }
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
  if (!result) throw new Error('Unvollständige Upload-Antwort');
  return result;
}

function showUploadError() {
  progressBar.classList.add('failed');
  for (const step of [detectorStep, fallbackStep]) {
    if (step.dataset.state === 'pending') setStep(step, 'no', 'Prüfung fehlgeschlagen');
  }
  if (fallbackStep.querySelector('.step-detail').textContent === 'Wartet auf das lokale Ergebnis') {
    setStep(fallbackStep, 'skipped', 'Nicht ausgeführt');
  }
}

function message(text, type = '') {
  status.textContent = text;
  status.className = type ? `status ${type}` : 'status';
}

function showSelection(file) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  selectedFile = file;
  previewUrl = file ? URL.createObjectURL(file) : '';
  if (file) preview.src = previewUrl;
  else preview.removeAttribute('src');

  preview.hidden = !file;
  dropPrompt.hidden = Boolean(file);
  fileRow.hidden = !file;
  fileName.textContent = file?.name ?? '';
  pick.setAttribute('aria-label', file ? 'Anderes Foto auswählen' : 'Foto auswählen');
  submit.disabled = !file;
  progressBox.hidden = true;
  message('');
}

function select(file) {
  fileInput.value = '';
  if (!file || uploading || submitted) return;

  if (file.size > 15 * 1024 * 1024) {
    message('Das Foto darf maximal 15 MB groß sein.', 'error');
    return;
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    message('Bitte wähle ein JPG-, PNG- oder WebP-Foto.', 'error');
    return;
  }
  showSelection(file);
}

function setUploading(active) {
  uploading = active;
  pick.disabled = active || submitted;
  remove.disabled = active || submitted;
  submit.disabled = active || submitted || !selectedFile;
  submitLabel.textContent = active ? 'Foto wird geprüft …' : 'Scheissparker melden';
  submit.setAttribute('aria-busy', String(active));
}

pick.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => select(fileInput.files[0]));
pick.addEventListener('dragover', (event) => {
  event.preventDefault();
  if (!uploading && !submitted) pick.classList.add('dragging');
});
pick.addEventListener('dragleave', () => pick.classList.remove('dragging'));
pick.addEventListener('drop', (event) => {
  event.preventDefault();
  pick.classList.remove('dragging');
  select(event.dataTransfer.files[0]);
});
remove.addEventListener('click', () => {
  showSelection(null);
  pick.focus();
});
reset.addEventListener('click', () => {
  submitted = false;
  showSelection(null);
  setUploading(false);
  remove.hidden = false;
  reset.hidden = true;
  submit.hidden = false;
  pick.focus();
});

async function compress(file) {
  if (file.size <= 600 * 1024) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob && (blob.size < file.size || scale < 1)
      ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
      : file;
  } finally {
    bitmap.close();
  }
}

report.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!selectedFile || uploading || submitted) return;

  setUploading(true);
  message('');
  startProgress();
  try {
    const formData = new FormData();
    const file = await compress(selectedFile).catch(() => selectedFile);
    formData.append('file', file);

    const response = await fetch(uploadUrl, {
      method: 'POST',
      headers: { Accept: 'application/x-ndjson' },
      body: formData,
    });
    const { status: code, data } = await readUpload(response);
    if (!data.success) {
      const fallback = code === 429
        ? 'Zu viele Meldungen in kurzer Zeit. Warte kurz und versuche es erneut.'
        : 'Das Foto konnte nicht gemeldet werden. Bitte versuche es erneut.';
      const detail = typeof data.detail === 'string' ? data.detail : data.message;
      if (code !== 422 || data.success !== false) showUploadError();
      message(detail || fallback, 'error');
      return;
    }

    submitted = true;
    setProgress(100);
    message('Auf Discord geteilt.', 'success');
    remove.hidden = true;
    submit.hidden = true;
    reset.hidden = false;
    reset.focus();
  } catch {
    showUploadError();
    message('Der Server ist gerade nicht erreichbar. Bitte versuche es erneut.', 'error');
  } finally {
    setUploading(false);
  }
});

const serverCard = document.getElementById('serverCard');
const serverStatus = document.getElementById('serverStatus');
const healthUrl = uploadUrl.replace(/\/upload$/, '/health');

async function checkServer() {
  let reachable = false;
  try {
    const response = await fetch(healthUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    reachable = response.ok && (await response.json()).status === 'healthy';
  } catch {
    // Network failures and timeouts show the offline state.
  }

  serverCard.dataset.state = reachable ? 'online' : 'offline';
  const label = reachable ? 'Erreichbar' : 'Nicht erreichbar';
  if (serverStatus.textContent !== label) serverStatus.textContent = label;
}

checkServer();
setInterval(checkServer, 30000);

const themeToggle = document.getElementById('themeToggle');

function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeToggle.setAttribute('aria-label', dark ? 'Hellmodus aktivieren' : 'Dunkelmodus aktivieren');
}

let savedTheme;
try {
  savedTheme = localStorage.getItem('scheissparker-theme');
} catch {
  savedTheme = null;
}
const berlinHour = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  hour: 'numeric',
  hourCycle: 'h23',
});
let themeTimer;

function updateAutomaticTheme() {
  const now = new Date();
  const hour = Number(berlinHour.formatToParts(now).find(part => part.type === 'hour').value);
  applyTheme(hour >= 17 || hour < 7);

  clearTimeout(themeTimer);
  const hourMs = 60 * 60 * 1000;
  themeTimer = setTimeout(updateAutomaticTheme, hourMs - (now.getTime() % hourMs));
}

if (savedTheme === 'dark' || savedTheme === 'light') {
  applyTheme(savedTheme === 'dark');
} else {
  updateAutomaticTheme();
  document.addEventListener('visibilitychange', updateAutomaticTheme);
}

themeToggle.addEventListener('click', () => {
  clearTimeout(themeTimer);
  document.removeEventListener('visibilitychange', updateAutomaticTheme);
  const dark = document.documentElement.dataset.theme !== 'dark';
  applyTheme(dark);
  try {
    localStorage.setItem('scheissparker-theme', dark ? 'dark' : 'light');
  } catch {
    // The theme still works for the current page when storage is unavailable.
  }
});
