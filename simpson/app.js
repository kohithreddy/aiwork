const chatMessages = document.getElementById('chatMessages');
const chatForm = document.getElementById('chatForm');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendButton');
const buttonText = sendButton.querySelector('.button-text');
const composerField = document.getElementById('composerField');
const fileInput = document.getElementById('fileInput');
const attachButton = document.getElementById('attachButton');
const attachmentTray = document.getElementById('attachmentTray');
const attachmentStatus = document.getElementById('attachmentStatus');
const agentCards = [...document.querySelectorAll('.agent-card')];
const accessSummary = document.getElementById('accessSummary');
const deliveryLayer = document.getElementById('deliveryLayer');
const officeMailbox = document.getElementById('officeMailbox');
const officeBreakArea = document.querySelector('.break-area');
const officeBreakCounter = officeBreakArea?.querySelector('.counter');
const officeWasteBin = officeBreakArea?.querySelector('.waste-bin');
const officeFoodStation = document.querySelector('.food-station');
const officeFridge = officeFoodStation?.querySelector('.office-fridge');
const officeVendingMachine = officeFoodStation?.querySelector('.vending-machine');
const officeFoodWasteBin = officeFoodStation?.querySelector('.food-waste-bin');
const meetingZone = document.querySelector('.meeting-zone');
const meetingChairs = [...document.querySelectorAll('.meeting-chair')];
const localOfficeTime = document.getElementById('localOfficeTime');
const brandMark = document.getElementById('brandMark');
const progressFill = document.getElementById('progressFill');
const progressLabel = document.getElementById('progressLabel');
const progressPercent = document.getElementById('progressPercent');
const missionStatusText = document.getElementById('missionStatusText');
const authGate = document.getElementById('authGate');
const authButton = document.getElementById('authButton');
const authButtonText = authButton.querySelector('span:last-child');
const authMessage = document.getElementById('authMessage');
const logoutButton = document.getElementById('logoutButton');
const resultTabs = [...document.querySelectorAll('[data-result-tab]')];
const resultPanels = [...document.querySelectorAll('[data-result-panel]')];
const viewModeTabs = [...document.querySelectorAll('[data-view-mode]')];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const attachmentPolicy = window.AttachmentPolicy;
if (!attachmentPolicy) throw new Error('Attachment policy failed to load.');
const AGENT_NAMES = {
  kusto: 'ado-css-kusto-agent',
  msdocs: 'ado-css-msdocs-agent',
  wits: 'ado-css-wits-agent',
  orchestrator: 'ado-css-multiagentorchestrator'
};
const agentDisplay = {
  [AGENT_NAMES.kusto]: { markClass: 'koagent-mark' },
  [AGENT_NAMES.msdocs]: { markClass: 'kodoc-mark' },
  [AGENT_NAMES.wits]: { markClass: 'wits-mark' }
};
let accessState = null;
let accessValidationPromise = null;
let accessNoticeShown = false;
let coffeeBreakTimer = null;
const activeCoffeeBreaks = new Set();
let nextIdleActivity = 'brainstorm';
let pendingAttachments = [];

const attachmentLimits = attachmentPolicy.LIMITS;

const coffeeBreakTiming = {
  initialMin: 8000,
  initialMax: 14000,
  repeatMin: 18000,
  repeatMax: 32000,
  idleWalkMin: 4200,
  idleWalkMax: 6800,
  activeWalkMin: 1800,
  activeWalkMax: 2800,
  select: 900,
  drink: 2200,
  snack: 2200,
  toss: 700
};
const brainstormTiming = {
  duration: 4800,
  departureStagger: 650,
  returnStagger: 260
};
let illuminatedMinute = null;

function updateLocalOfficeTime() {
  if (!localOfficeTime) return;
  const now = new Date();
  const clockParts = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(now);
  const partValue = (type) => clockParts.find((part) => part.type === type)?.value || '--';
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  const zoneName = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
    .formatToParts(now)
    .find((part) => part.type === 'timeZoneName')?.value || timeZone;

  localOfficeTime.querySelector('[data-local-hour]').textContent = partValue('hour');
  localOfficeTime.querySelector('[data-local-minute]').textContent = partValue('minute');
  localOfficeTime.querySelector('[data-local-second]').textContent = partValue('second');
  localOfficeTime.querySelector('[data-local-zone]').textContent = zoneName;
  localOfficeTime.dateTime = now.toISOString();
  localOfficeTime.title = `Browser local time · ${timeZone}`;

  const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
  if (brandMark && minuteKey !== illuminatedMinute) {
    illuminatedMinute = minuteKey;
    brandMark.classList.remove('minute-illumination');
    void brandMark.offsetWidth;
    brandMark.classList.add('minute-illumination');
  }
}

updateLocalOfficeTime();
window.setInterval(updateLocalOfficeTime, 1000);

function setViewMode(mode, persist = true) {
  const resolvedMode = mode === 'animated' ? 'animated' : 'office';
  document.body.dataset.viewMode = resolvedMode;

  viewModeTabs.forEach((tab) => {
    const active = tab.dataset.viewMode === resolvedMode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });

  if (persist) {
    try {
      localStorage.setItem('ado-analysis-view-mode', resolvedMode);
    } catch {
      // The selected mode still applies when browser storage is unavailable.
    }
  }
}

viewModeTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => setViewMode(tab.dataset.viewMode));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === 'ArrowLeft' || event.key === 'Home'
      ? 0
      : viewModeTabs.length - 1;
    const nextTab = viewModeTabs[nextIndex] || viewModeTabs[index];
    setViewMode(nextTab.dataset.viewMode);
    nextTab.focus();
  });
});

try {
  setViewMode(localStorage.getItem('ado-analysis-view-mode'), false);
} catch {
  setViewMode('office', false);
}

const progressStages = {
  ready: { percent: 0, label: 'Ready for a new assignment' },
  intake: { percent: 10, label: 'Receiving the case package' },
  dispatch: { percent: 25, label: 'Dispatching packages to specialist desks' },
  investigate: { percent: 48, label: 'Specialists are investigating' },
  synthesize: { percent: 76, label: 'Orchestrator is reviewing returned evidence' },
  deliver: { percent: 92, label: 'Preparing the final delivery' },
  complete: { percent: 100, label: 'Case response delivered' },
  error: { percent: 0, label: 'Assignment could not be completed' }
};

async function readApiJson(response, fallbackMessage) {
  const contentType = response.headers.get('content-type') || '';
  const body = await response.text();

  if (!contentType.includes('application/json')) {
    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (isLocalHost && window.location.port !== '3011') {
      window.location.replace(`http://${window.location.hostname}:3011${window.location.pathname}${window.location.search}`);
      throw new Error('Reconnecting to the ADO Agent Platform...');
    }

    throw new Error(`${fallbackMessage} The portal API returned an invalid response. Refresh the page and try again.`);
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`${fallbackMessage} The portal API returned malformed JSON.`);
  }
}

async function requestJson(path, options, fallbackMessage) {
  const response = await fetch(path, {
    cache: 'no-store',
    ...options,
    headers: {
      Accept: 'application/json',
      ...options?.headers
    }
  });
  const data = await readApiJson(response, fallbackMessage);
  return { response, data };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function renderAssistantText(value) {
  return escapeHtml(value)
    .replace(
      /\[([^\]]+)]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    )
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replaceAll('\n', '<br>');
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderAttachmentTray() {
  attachmentTray.innerHTML = pendingAttachments.map((attachment) => {
    const image = attachment.mimeType.startsWith('image/')
      ? `<img src="data:${escapeHtml(attachment.mimeType)};base64,${attachment.data}" alt="" />`
      : '<span class="attachment-file-icon" aria-hidden="true"></span>';
    return `
      <article class="attachment-pill">
        <span class="attachment-preview">${image}</span>
        <span class="attachment-copy">
          <strong title="${escapeHtml(attachment.displayName)}">${escapeHtml(attachment.displayName)}</strong>
          <small>${escapeHtml(formatFileSize(attachment.size))}</small>
        </span>
        <button type="button" data-remove-attachment="${attachment.id}" aria-label="Remove ${escapeHtml(attachment.displayName)}">×</button>
      </article>`;
  }).join('');
  attachmentTray.classList.toggle('has-attachments', pendingAttachments.length > 0);
  setAttachmentStatus(pendingAttachments.length
    ? `${pendingAttachments.length} file${pendingAttachments.length === 1 ? '' : 's'} attached`
    : '', pendingAttachments.length ? 'success' : 'info');
}

function getAttachmentExtension(fileName) {
  return attachmentPolicy.getExtension(fileName);
}

function setAttachmentStatus(message, state = 'info') {
  attachmentStatus.textContent = message;
  attachmentStatus.dataset.state = state;
  attachmentStatus.setAttribute('role', state === 'error' ? 'alert' : 'status');
}

function getAttachmentDisplayName(file) {
  if (file.name && getAttachmentExtension(file.name)) return file.name;
  const inferredExtensions = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'application/json': '.json',
    'application/zip': '.zip',
    'text/plain': '.txt'
  };
  return `pasted-${Date.now()}${inferredExtensions[file.type] || ''}`;
}

function hasClientFileSignature(bytes, extension) {
  if (extension === '.png') {
    return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
      .every((value, index) => bytes[index] === value);
  }
  if (extension === '.jpg' || extension === '.jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (extension === '.webp') {
    return String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  }
  if (extension === '.zip') {
    const signature = [...bytes.slice(0, 4)].map((value) => value.toString(16).padStart(2, '0')).join('');
    return ['504b0304', '504b0506', '504b0708'].includes(signature);
  }
  if (extension === '.evtx') {
    return bytes.length >= 4096 && String.fromCharCode(...bytes.slice(0, 8)) === 'ElfFile\0';
  }
  return true;
}

async function validateClientFile(file, displayName) {
  const extension = getAttachmentExtension(displayName);
  if (!attachmentPolicy.isSupportedExtension(extension)) {
    throw new Error(`${displayName} is not a supported diagnostic file.`);
  }
  const mimeType = String(file.type || 'application/octet-stream').toLowerCase();
  if (!attachmentPolicy.isAllowedMimeType(extension, mimeType)) {
    throw new Error(`${displayName} has a file type that does not match its extension.`);
  }

  const header = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  if (!hasClientFileSignature(header, extension)) {
    throw new Error(`${displayName} does not have a valid ${extension.slice(1).toUpperCase()} signature.`);
  }

  if (attachmentPolicy.isTextExtension(extension)) {
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      throw new Error(`${displayName} is not valid UTF-8 text.`);
    }
    if (text.includes('\0')) throw new Error(`${displayName} contains unsupported binary data.`);

    if (extension === '.json') {
      try {
        JSON.parse(text);
      } catch (error) {
        throw new Error(`${displayName} contains malformed JSON: ${error.message}`);
      }
    }
    if (extension === '.jsonl') {
      const lines = text.split(/\r?\n/).filter((line) => line.trim());
      if (lines.length === 0) throw new Error(`${displayName} does not contain any JSONL records.`);
      lines.forEach((line, index) => {
        try {
          JSON.parse(line);
        } catch (error) {
          throw new Error(`${displayName} contains malformed JSONL on line ${index + 1}: ${error.message}`);
        }
      });
    }
    if (extension === '.xml') {
      if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
        throw new Error(`${displayName} contains a prohibited XML declaration.`);
      }
      const document = new DOMParser().parseFromString(text, 'application/xml');
      if (document.querySelector('parsererror')) throw new Error(`${displayName} contains malformed XML.`);
    }
  }
}

function readFileAsAttachment(file, displayName) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${displayName}.`));
    reader.onload = () => {
      const encoded = String(reader.result || '');
      const separator = encoded.indexOf(',');
      if (separator === -1) {
        reject(new Error(`Could not encode ${displayName}.`));
        return;
      }
      resolve({
        id: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        type: 'blob',
        data: encoded.slice(separator + 1),
        mimeType: file.type || 'application/octet-stream',
        displayName,
        size: file.size
      });
    };
    reader.readAsDataURL(file);
  });
}

async function addAttachments(fileList) {
  const files = [...fileList];
  if (!files.length) return;

  const remainingSlots = attachmentLimits.count - pendingAttachments.length;
  if (remainingSlots <= 0) {
    setAttachmentStatus(`You can attach up to ${attachmentLimits.count} files.`, 'error');
    return;
  }

  const accepted = files.slice(0, remainingSlots);
  const oversized = accepted.find((file) => file.size > attachmentLimits.fileBytes);
  if (oversized) {
    setAttachmentStatus(`${oversized.name || 'A file'} exceeds the 5 MB limit.`, 'error');
    return;
  }

  const currentBytes = pendingAttachments.reduce((total, attachment) => total + attachment.size, 0);
  const incomingBytes = accepted.reduce((total, file) => total + file.size, 0);
  if (currentBytes + incomingBytes > attachmentLimits.totalBytes) {
    setAttachmentStatus('Attachments exceed the 10 MB total limit.', 'error');
    return;
  }

  attachButton.disabled = true;
  setAttachmentStatus(`Preparing ${accepted.length} file${accepted.length === 1 ? '' : 's'}...`);
  try {
    const preparedFiles = accepted.map((file) => ({
      file,
      displayName: getAttachmentDisplayName(file)
    }));
    await Promise.all(preparedFiles.map(({ file, displayName }) => validateClientFile(file, displayName)));
    const attachments = await Promise.all(
      preparedFiles.map(({ file, displayName }) => readFileAsAttachment(file, displayName))
    );
    pendingAttachments = [...pendingAttachments, ...attachments];
    renderAttachmentTray();
    if (files.length > accepted.length) {
      setAttachmentStatus(`${accepted.length} added; maximum ${attachmentLimits.count} files.`, 'success');
    }
  } catch (error) {
    setAttachmentStatus(error.message, 'error');
  } finally {
    attachButton.disabled = chatForm.getAttribute('aria-busy') === 'true';
    fileInput.value = '';
  }
}

function renderOutgoingMessage(message, attachments) {
  const text = message ? `<p>${escapeHtml(message)}</p>` : '<p>Review the attached files.</p>';
  const files = attachments.length
    ? `<div class="message-attachments">${attachments.map((attachment) =>
        `<span>${escapeHtml(attachment.displayName)} <small>${escapeHtml(formatFileSize(attachment.size))}</small></span>`
      ).join('')}</div>`
    : '';
  return `${text}${files}`;
}

attachButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => addAttachments(fileInput.files));

attachmentTray.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove-attachment]');
  if (!button || chatForm.getAttribute('aria-busy') === 'true') return;
  pendingAttachments = pendingAttachments.filter(
    (attachment) => attachment.id !== button.dataset.removeAttachment
  );
  renderAttachmentTray();
});

messageInput.addEventListener('paste', (event) => {
  const files = event.clipboardData?.files;
  if (files?.length) addAttachments(files);
});

['dragenter', 'dragover'].forEach((type) => composerField.addEventListener(type, (event) => {
  event.preventDefault();
  if (chatForm.getAttribute('aria-busy') !== 'true') composerField.classList.add('is-dragging');
}));

['dragleave', 'drop'].forEach((type) => composerField.addEventListener(type, (event) => {
  event.preventDefault();
  composerField.classList.remove('is-dragging');
  if (type === 'drop' && chatForm.getAttribute('aria-busy') !== 'true') {
    addAttachments(event.dataTransfer?.files || []);
  }
}));

function addMessage(content, role = 'assistant') {
  const row = document.createElement('div');
  row.className = `message-row ${role}`;

  const avatar = document.createElement('div');
  avatar.className = `avatar ${role === 'user' ? 'user-avatar' : 'assistant-avatar'}`;
  avatar.setAttribute('aria-hidden', 'true');

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.innerHTML = content;

  if (role === 'assistant') row.appendChild(avatar);
  row.appendChild(bubble);
  if (role === 'user') row.appendChild(avatar);

  chatMessages.appendChild(row);
  requestAnimationFrame(() => {
    chatMessages.scrollTo({
      top: chatMessages.scrollHeight,
      behavior: reducedMotion.matches ? 'auto' : 'smooth'
    });
  });
}

function activateResultTab(name, focus = false) {
  resultTabs.forEach((tab) => {
    const active = tab.dataset.resultTab === name;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  });

  resultPanels.forEach((panel) => {
    const active = panel.dataset.resultPanel === name;
    panel.classList.toggle('active', active);
    panel.hidden = !active;
  });
}

function setResultTabState(name, state) {
  const tab = resultTabs.find((item) => item.dataset.resultTab === name);
  if (!tab) return;
  tab.classList.remove('waiting', 'working', 'ready', 'failed', 'offline');
  if (state) tab.classList.add(state);
}

function renderAgentResult(agent, result) {
  const panel = resultPanels.find((item) => item.dataset.resultPanel === agent);
  if (!panel) return;

  const display = agentDisplay[agent];
  if (!display) return;

  const failed = result.status !== 'completed';
  panel.innerHTML = `
    <article class="agent-result-content ${failed ? 'failed-result' : ''}">
      <div class="agent-result-heading">
        <span class="tab-agent-mark ${display.markClass} mini-portrait" aria-hidden="true"></span>
        <div>
          <p class="eyebrow">${failed ? 'Investigation unavailable' : 'Specialist evidence'}</p>
          <h3>${escapeHtml(agent)}</h3>
        </div>
      </div>
      <div class="agent-result-body">${renderAssistantText(failed ? result.error || 'The specialist did not return a result.' : result.answer)}</div>
    </article>`;
  setResultTabState(agent, failed ? 'failed' : 'ready');
}

resultTabs.forEach((tab, index) => {
  tab.tabIndex = tab.classList.contains('active') ? 0 : -1;
  tab.addEventListener('click', () => activateResultTab(tab.dataset.resultTab));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowLeft') next = (index - 1 + resultTabs.length) % resultTabs.length;
    if (event.key === 'ArrowRight') next = (index + 1) % resultTabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = resultTabs.length - 1;
    activateResultTab(resultTabs[next].dataset.resultTab, true);
  });
});

function setProgress(stage, customLabel) {
  const progress = progressStages[stage] || progressStages.ready;
  const label = customLabel || progress.label;
  progressFill.style.width = `${progress.percent}%`;
  progressPercent.textContent = `${progress.percent}%`;
  progressLabel.textContent = label;
  missionStatusText.textContent = label;
}

function showAuthenticatedFloor(auth) {
  if (auth.access) applyAccessState(auth.access);
  authMessage.classList.remove('error');
  authMessage.textContent = auth.login
    ? `Welcome ${auth.login}. Opening your agent workspace...`
    : 'Login complete. Opening your agent workspace...';
  setTimeout(() => authGate.classList.add('is-hidden'), reducedMotion.matches ? 0 : 350);
}

async function initializeAuthentication() {
  const loggedOut = new URLSearchParams(window.location.search).get('loggedout') === '1';
  if (loggedOut) {
    authGate.classList.remove('is-hidden');
    authMessage.classList.remove('error');
    authMessage.textContent = 'Your private session has ended. Log in to start a new workspace.';
    authButtonText.textContent = 'Login';
    authButton.disabled = false;
    window.history.replaceState({}, '', '/');
    return;
  }

  try {
    const { response, data: auth } = await requestJson(
      '/api/auth/status',
      undefined,
      'Unable to check authentication.'
    );
    if (!response.ok) throw new Error(auth.error || 'Unable to check authentication.');

    if (auth.ready) {
      showAuthenticatedFloor(auth);
      return;
    }

    authMessage.textContent = auth.authenticated
      ? 'Your session is ready. Log in to enter the platform.'
      : 'Sign in with GitHub Copilot CLI, then return to log in.';
    authButtonText.textContent = 'Login';
    authButton.disabled = false;
  } catch (error) {
    authMessage.classList.add('error');
    authMessage.textContent = error.message;
    authButton.disabled = false;
  }
}

authButton.addEventListener('click', async () => {
  authButton.disabled = true;
  authMessage.classList.remove('error');
  authMessage.textContent = 'Preparing your secure agent workspace...';
  authButtonText.textContent = 'Logging in...';

  try {
    const { response, data: auth } = await requestJson(
      '/api/auth/login',
      { method: 'POST' },
      'Authentication failed.'
    );
    if (!response.ok) {
      throw new Error(auth.error || 'Configured MCP credentials could not be validated.');
    }

    showAuthenticatedFloor(auth);
  } catch (error) {
    authMessage.classList.add('error');
    authMessage.textContent = error.message;
    authButtonText.textContent = 'Retry login';
    authButton.disabled = false;
  }
});

logoutButton.addEventListener('click', async () => {
  if (logoutButton.disabled) return;
  cancelCoffeeBreak();
  logoutButton.disabled = true;
  logoutButton.classList.add('is-logging-out');
  logoutButton.querySelector('span:last-child').textContent = 'Ending session...';

  try {
    const { response, data } = await requestJson(
      '/api/auth/logout',
      { method: 'POST' },
      'Unable to end the session.'
    );
    if (!response.ok || !data.loggedOut) throw new Error(data.error || 'Logout failed.');

    accessState = null;
    accessValidationPromise = null;
    try {
      sessionStorage.removeItem('ado-recovery-return');
    } catch {
      // Session cleanup still succeeds when browser storage is unavailable.
    }
    window.location.assign('/?loggedout=1');
  } catch (error) {
    logoutButton.disabled = false;
    logoutButton.classList.remove('is-logging-out');
    logoutButton.querySelector('span:last-child').textContent = 'Logout';
    addMessage(`<p><strong>Logout could not finish.</strong></p><p>${escapeHtml(error.message)}</p>`, 'assistant');
  }
});

function getAgentCard(agentName) {
  return agentCards.find((card) => card.dataset.agent === agentName);
}

function setAgentActivity(agentName, isWorking) {
  const card = getAgentCard(agentName);
  if (!card || card.classList.contains('offline')) return;

  const dot = card.querySelector('.status-dot');
  const activityChip = card.querySelector('.activity-chip');
  card.classList.toggle('working', isWorking);
  card.classList.toggle('completed', !isWorking);
  dot.classList.toggle('busy', isWorking);
  dot.classList.toggle('online', !isWorking);
  if (activityChip) {
    activityChip.textContent = isWorking
      ? agentName === AGENT_NAMES.orchestrator ? 'Reviewing evidence' : 'Reading · sorting · typing'
      : agentName === AGENT_NAMES.orchestrator ? 'Response ready' : 'Evidence returned';
  }
}

function applyDispatchSelection(selectedAgents, routing = {}) {
  const selected = new Set(selectedAgents);

  agentCards.forEach((card) => {
    const name = card.dataset.agent;
    if (name === AGENT_NAMES.orchestrator || card.classList.contains('offline')) return;
    const chip = card.querySelector('.activity-chip');
    card.classList.toggle('not-selected', !selected.has(name));
    if (chip) chip.textContent = selected.has(name)
      ? 'Package received'
      : 'Standing by · not needed';
    setResultTabState(name, selected.has(name) ? 'waiting' : null);
  });

  const orchestratorChip = getAgentCard(AGENT_NAMES.orchestrator)?.querySelector('.activity-chip');
  if (orchestratorChip) {
    orchestratorChip.textContent = routing.summary || `Routing to ${selected.size} specialist${selected.size === 1 ? '' : 's'}`;
  }
}

function animatePackage(fromElement, toElement, variant = 'dispatch') {
  if (!fromElement || !toElement || reducedMotion.matches) return Promise.resolve();

  const packageTiming = {
    intake: 1250,
    dispatch: 1550,
    result: 1450,
    final: 1650
  };

  const layerRect = deliveryLayer.getBoundingClientRect();
  const fromRect = fromElement.getBoundingClientRect();
  const toRect = toElement.getBoundingClientRect();
  const startX = fromRect.left + fromRect.width / 2 - layerRect.left;
  const startY = fromRect.top + fromRect.height / 2 - layerRect.top;
  const endX = toRect.left + toRect.width / 2 - layerRect.left;
  const endY = toRect.top + toRect.height / 2 - layerRect.top;
  const packageElement = document.createElement('span');

  packageElement.className = `delivery-package ${variant}`;
  packageElement.style.left = `${startX - 11}px`;
  packageElement.style.top = `${startY - 9}px`;
  deliveryLayer.appendChild(packageElement);

  const animation = packageElement.animate(
    [
      { transform: 'translate(0, 0) scale(0.78) rotate(-5deg)', opacity: 0 },
      { transform: 'translate(0, -9px) scale(.94) rotate(-2deg)', opacity: 1, offset: 0.14 },
      {
        transform: `translate(${(endX - startX) * 0.34}px, ${(endY - startY) * 0.34 - 25}px) scale(1.03) rotate(3deg)`,
        opacity: 1,
        offset: 0.38
      },
      {
        transform: `translate(${(endX - startX) * 0.72}px, ${(endY - startY) * 0.72 - 17}px) scale(1.02) rotate(-2deg)`,
        opacity: 1,
        offset: 0.76
      },
      {
        transform: `translate(${endX - startX}px, ${endY - startY}px) scale(0.84) rotate(0)`,
        opacity: 1
      }
    ],
    {
      duration: packageTiming[variant] || packageTiming.dispatch,
      easing: 'cubic-bezier(.4,0,.2,1)',
      fill: 'forwards'
    }
  );

  return animation.finished
    .catch(() => undefined)
    .finally(() => packageElement.remove());
}

function getAgentAnchor(agentName) {
  return getAgentCard(agentName)?.querySelector('.agent-person');
}

function animateIntakePackage() {
  return animatePackage(officeMailbox, getAgentAnchor(AGENT_NAMES.orchestrator), 'intake');
}

function dispatchPackages(agentNames) {
  const orchestrator = getAgentAnchor(AGENT_NAMES.orchestrator);
  return Promise.allSettled(
    agentNames.map((agentName, index) =>
      new Promise((resolve) => {
        setTimeout(() => {
          animatePackage(orchestrator, getAgentAnchor(agentName), 'dispatch').finally(resolve);
        }, index * 360);
      })
    )
  );
}

function returnEvidencePackage(agentName) {
  return animatePackage(getAgentAnchor(agentName), getAgentAnchor(AGENT_NAMES.orchestrator), 'result');
}

function deliverFinalPackage() {
  return animatePackage(getAgentAnchor(AGENT_NAMES.orchestrator), officeMailbox, 'final');
}

function randomDelay(minimum, maximum) {
  return Math.round(minimum + Math.random() * (maximum - minimum));
}

function waitForCoffeeBreak(duration, trip) {
  return new Promise((resolve) => {
    trip.resolveWait = resolve;
    trip.waitTimer = window.setTimeout(() => {
      trip.waitTimer = null;
      trip.resolveWait = null;
      resolve();
    }, duration);
  });
}

function getCoffeeBreakRoute(characterRect, targetRect, targetSide = 'right', breakSlot = 0) {
  const floorRect = deliveryLayer.getBoundingClientRect();
  const origin = {
    x: characterRect.left + characterRect.width / 2 - floorRect.left,
    y: characterRect.top + characterRect.height / 2 - floorRect.top
  };
  const target = {
    x: targetSide === 'left'
      ? targetRect.right + characterRect.width / 2 - floorRect.left + 14 + breakSlot * 72
      : targetRect.left - characterRect.width / 2 - floorRect.left - 14 - breakSlot * 72,
    y: targetRect.bottom - characterRect.height / 2 - floorRect.top - 4
  };
  const leftAisleX = floorRect.width * 0.22;
  const rightAisleX = floorRect.width * 0.87;
  const bottomAisleY = floorRect.height * 0.82;
  const absolutePoints = [{ ...origin }];

  if (origin.x > floorRect.width * 0.55) {
    absolutePoints.push({ x: rightAisleX, y: origin.y });
    absolutePoints.push({ x: rightAisleX, y: bottomAisleY });
  } else {
    absolutePoints.push({ x: leftAisleX, y: origin.y });
    absolutePoints.push({ x: leftAisleX, y: bottomAisleY });
  }
  absolutePoints.push({ x: target.x, y: bottomAisleY });
  absolutePoints.push({ ...target });

  return absolutePoints.map((point) => ({
    x: point.x - origin.x,
    y: point.y - origin.y
  }));
}

function getMeetingRoute(characterRect, chairRect) {
  const floorRect = deliveryLayer.getBoundingClientRect();
  const origin = {
    x: characterRect.left + characterRect.width / 2 - floorRect.left,
    y: characterRect.top + characterRect.height / 2 - floorRect.top
  };
  const target = {
    x: chairRect.left + chairRect.width / 2 - floorRect.left,
    y: chairRect.top + chairRect.height / 2 - floorRect.top
  };
  const meetingAisleX = floorRect.width * 0.5;
  const leftAisleX = floorRect.width * 0.22;
  const rightAisleX = floorRect.width * 0.87;
  const bottomAisleY = floorRect.height * 0.82;
  const absolutePoints = [{ ...origin }];

  if (origin.x > floorRect.width * 0.55) {
    absolutePoints.push({ x: rightAisleX, y: origin.y });
    absolutePoints.push({ x: rightAisleX, y: bottomAisleY });
  } else {
    absolutePoints.push({ x: leftAisleX, y: origin.y });
    absolutePoints.push({ x: leftAisleX, y: bottomAisleY });
  }
  absolutePoints.push({ x: meetingAisleX, y: bottomAisleY });
  absolutePoints.push({ x: meetingAisleX, y: target.y });
  absolutePoints.push({ ...target });

  return absolutePoints.map((point) => ({
    x: point.x - origin.x,
    y: point.y - origin.y
  }));
}

function animateCoffeeWalk(character, route, returning, trip) {
  const points = returning ? [...route].reverse() : route;
  const keyframes = [];
  const segmentLengths = points.slice(1).map((point, index) =>
    Math.hypot(point.x - points[index].x, point.y - points[index].y)
  );
  const totalDistance = segmentLengths.reduce((total, length) => total + length, 0) || 1;
  const floorWidth = Math.max(deliveryLayer.getBoundingClientRect().width, 1);
  const activeOutput = chatForm.getAttribute('aria-busy') === 'true';
  const durationMinimum = activeOutput ? coffeeBreakTiming.activeWalkMin : coffeeBreakTiming.idleWalkMin;
  const durationMaximum = activeOutput ? coffeeBreakTiming.activeWalkMax : coffeeBreakTiming.idleWalkMax;
  const distanceRatio = Math.min(1, totalDistance / (floorWidth * 0.9));
  const duration = Math.round(durationMinimum + (durationMaximum - durationMinimum) * distanceRatio);
  let travelled = 0;

  points.forEach((point, index) => {
    const offset = travelled / totalDistance;
    keyframes.push({
      transform: `translate(${point.x}px, ${point.y}px) rotate(0deg)`,
      offset,
      easing: 'cubic-bezier(.45,0,.3,1)'
    });
    if (index === points.length - 1) return;
    const next = points[index + 1];
    const segmentLength = segmentLengths[index];
    const midpointOffset = (travelled + segmentLength / 2) / totalDistance;
    keyframes.push({
      transform: `translate(${(point.x + next.x) / 2}px, ${(point.y + next.y) / 2 - 7}px) rotate(${next.x >= point.x ? 2 : -2}deg)`,
      offset: midpointOffset,
      easing: 'cubic-bezier(.2,.7,.3,1)'
    });
    travelled += segmentLength;
  });

  const animation = character.animate(
    keyframes,
    {
      duration,
      easing: returning ? 'cubic-bezier(.4,0,.2,1)' : 'cubic-bezier(.35,0,.2,1)',
      fill: 'forwards'
    }
  );
  trip.animations.add(animation);
  return animation.finished.catch(() => undefined);
}

function animateWrapperToss(trip) {
  if (!trip.wrapper || !trip.wasteBin) return Promise.resolve();
  const wrapperRect = trip.wrapper.getBoundingClientRect();
  const binRect = trip.wasteBin.getBoundingClientRect();
  const deltaX = binRect.left + binRect.width / 2 - wrapperRect.left;
  const deltaY = binRect.top + 5 - wrapperRect.top;
  const animation = trip.wrapper.animate(
    [
      { transform: 'translate(0, 0) rotate(0deg) scale(1)', opacity: 1 },
      { transform: `translate(${deltaX * 0.52}px, ${deltaY * 0.3 - 35}px) rotate(190deg) scale(.9)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${deltaX}px, ${deltaY}px) rotate(380deg) scale(.55)`, opacity: 0.1 }
    ],
    {
      duration: coffeeBreakTiming.toss,
      easing: 'cubic-bezier(.25,.7,.25,1)',
      fill: 'forwards'
    }
  );
  trip.animations.add(animation);
  return animation.finished.catch(() => undefined);
}

function cleanUpCoffeeBreak(trip) {
  if (!trip) return;
  if (trip.waitTimer) window.clearTimeout(trip.waitTimer);
  trip.resolveWait?.();
  trip.animations.forEach((animation) => animation.cancel());
  trip.animations.clear();
  trip.cup?.remove();
  trip.snack?.remove();
  trip.wrapper?.remove();
  trip.appliance?.classList.remove('is-serving');
  trip.character.classList.remove('coffee-walking', 'coffee-drinking', 'snack-selecting', 'snack-eating', 'wrapper-tossing', 'brainstorming-agent');
  trip.card.classList.remove('on-coffee-break', 'on-brainstorm');
  trip.character.style.removeProperty('z-index');
  trip.character.style.removeProperty('animation');

  const statusDot = trip.card.querySelector('.status-dot');
  statusDot?.classList.remove('away');
  if (statusDot && trip.card.classList.contains('offline')) {
    statusDot.classList.remove('online', 'busy');
    statusDot.classList.add('offline');
  } else if (statusDot && trip.card.classList.contains('working')) {
    statusDot.classList.remove('online', 'offline');
    statusDot.classList.add('busy');
  } else if (statusDot) {
    statusDot.classList.remove('busy', 'offline');
    statusDot.classList.add('online');
  }

  const chip = trip.card.querySelector('.activity-chip');
  if (chip && chatForm.getAttribute('aria-busy') !== 'true') {
    chip.textContent = trip.card.dataset.agent === AGENT_NAMES.orchestrator ? 'Coordinating' : 'Standing by';
  }
  activeCoffeeBreaks.delete(trip);
}

function cancelCoffeeBreak() {
  if (coffeeBreakTimer) {
    window.clearTimeout(coffeeBreakTimer);
    coffeeBreakTimer = null;
  }
  activeCoffeeBreaks.forEach((trip) => {
    trip.cancelled = true;
    cleanUpCoffeeBreak(trip);
  });
  meetingZone?.classList.remove('brainstorming');
  meetingZone?.removeAttribute('data-attendee-count');
  meetingChairs.forEach((chair) => chair.classList.remove('is-occupied'));
}

function getCoffeeBreakCandidates() {
  return agentCards.filter((card) =>
    !card.classList.contains('offline') &&
    !card.classList.contains('working') &&
    !card.classList.contains('on-coffee-break')
  );
}

async function runAgentCoffeeBreak(card, destination, departureDelay) {
  const character = card.querySelector('.agent-person');
  const characterRect = character.getBoundingClientRect();
  const destinationRect = destination.target.getBoundingClientRect();
  const route = getCoffeeBreakRoute(characterRect, destinationRect, destination.side, destination.slot || 0);
  const trip = {
    animations: new Set(),
    appliance: destination.appliance || null,
    cancelled: false,
    card,
    character,
    destination: destination.type,
    cup: null,
    snack: null,
    wrapper: null,
    wasteBin: destination.wasteBin,
    resolveWait: null,
    waitTimer: null
  };
  const chip = card.querySelector('.activity-chip');
  const statusDot = card.querySelector('.status-dot');

  activeCoffeeBreaks.add(trip);
  card.classList.add('on-coffee-break');
  character.classList.add('coffee-walking');
  character.style.zIndex = '30';
  if (chip) chip.textContent = departureDelay ? 'Waiting for the aisle' : `Walking to ${destination.label}`;

  try {
    if (departureDelay) await waitForCoffeeBreak(departureDelay, trip);
    if (trip.cancelled) return;
    character.style.animation = 'none';
    statusDot?.classList.remove('online', 'busy', 'offline');
    statusDot?.classList.add('away');
    if (chip) chip.textContent = `Walking to ${destination.label}`;
    await animateCoffeeWalk(character, route, false, trip);
    if (trip.cancelled) return;

    character.classList.remove('coffee-walking');
    if (destination.type === 'coffee') {
      character.classList.add('coffee-drinking');
      trip.cup = document.createElement('span');
      trip.cup.className = 'coffee-break-cup';
      trip.cup.setAttribute('aria-hidden', 'true');
      character.appendChild(trip.cup);
      if (chip) chip.textContent = 'Coffee break';
      await waitForCoffeeBreak(coffeeBreakTiming.drink, trip);
      if (trip.cancelled) return;
      trip.cup.remove();
      trip.cup = null;
      character.classList.remove('coffee-drinking');
    } else {
      character.classList.add('snack-selecting');
      trip.appliance?.classList.add('is-serving');
      if (chip) chip.textContent = destination.type === 'fridge' ? 'Choosing from the fridge' : 'Using the vending machine';
      await waitForCoffeeBreak(coffeeBreakTiming.select, trip);
      if (trip.cancelled) return;
      trip.appliance?.classList.remove('is-serving');
      character.classList.remove('snack-selecting');
      character.classList.add('snack-eating');
      trip.snack = document.createElement('span');
      trip.snack.className = 'coffee-break-snack';
      trip.snack.setAttribute('aria-hidden', 'true');
      character.appendChild(trip.snack);
      if (chip) chip.textContent = 'Snack break';
      await waitForCoffeeBreak(coffeeBreakTiming.snack, trip);
      if (trip.cancelled) return;
      trip.snack.remove();
      trip.snack = null;
      character.classList.remove('snack-eating');
      character.classList.add('wrapper-tossing');
      trip.wrapper = document.createElement('span');
      trip.wrapper.className = 'snack-wrapper';
      trip.wrapper.setAttribute('aria-hidden', 'true');
      character.appendChild(trip.wrapper);
      if (chip) chip.textContent = 'Tidying up';
      await animateWrapperToss(trip);
      if (trip.cancelled) return;
      trip.wrapper.remove();
      trip.wrapper = null;
      character.classList.remove('wrapper-tossing');
    }

    character.classList.add('coffee-walking');
    if (chip) chip.textContent = 'Returning to desk';
    await animateCoffeeWalk(character, route, true, trip);
  } finally {
    cleanUpCoffeeBreak(trip);
  }
}

function createBrainstormTrip(card, chair) {
  const character = card.querySelector('.agent-person');
  const trip = {
    animations: new Set(),
    cancelled: false,
    card,
    character,
    destination: 'discussion-chamber',
    route: getMeetingRoute(character.getBoundingClientRect(), chair.getBoundingClientRect()),
    resolveWait: null,
    waitTimer: null
  };

  activeCoffeeBreaks.add(trip);
  card.classList.add('on-brainstorm');
  character.classList.add('coffee-walking');
  character.style.zIndex = '30';
  return trip;
}

async function moveBrainstormTrip(trip, returning, delay) {
  const chip = trip.card.querySelector('.activity-chip');
  const statusDot = trip.card.querySelector('.status-dot');
  if (delay) await waitForCoffeeBreak(delay, trip);
  if (trip.cancelled) return;
  trip.character.style.animation = 'none';

  if (!returning) {
    statusDot?.classList.remove('online', 'busy', 'offline');
    statusDot?.classList.add('away');
    if (chip) chip.textContent = 'Walking to Discussion Chamber';
  } else if (chip) {
    chip.textContent = 'Returning to desk';
  }
  trip.character.classList.add('coffee-walking');
  await animateCoffeeWalk(trip.character, trip.route, returning, trip);
  trip.character.classList.remove('coffee-walking');
}

async function startBrainstormSession(candidates = getCoffeeBreakCandidates()) {
  coffeeBreakTimer = null;
  if (
    activeCoffeeBreaks.size > 0 ||
    reducedMotion.matches ||
    document.hidden ||
    !authGate.classList.contains('is-hidden') ||
    chatForm.getAttribute('aria-busy') === 'true' ||
    !meetingZone ||
    candidates.length < 2
  ) {
    scheduleCoffeeBreak();
    return;
  }

  const attendees = candidates
    .map((card) => ({ card, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .slice(0, Math.min(4, candidates.length))
    .map(({ card }) => card);
  const seats = attendees.length === 4
    ? [...meetingChairs]
    : attendees.length === 3
      ? [meetingChairs[0], meetingChairs[1], meetingChairs[3]]
      : [meetingChairs[1], meetingChairs[3]];
  const trips = attendees.map((card, index) => createBrainstormTrip(card, seats[index]));

  meetingZone.classList.add('brainstorming');
  meetingZone.dataset.attendeeCount = String(attendees.length);
  seats.forEach((chair) => chair.classList.add('is-occupied'));

  try {
    await Promise.all(trips.map((trip, index) =>
      moveBrainstormTrip(trip, false, index * brainstormTiming.departureStagger)
    ));
    if (trips.some((trip) => trip.cancelled)) return;

    trips.forEach((trip) => {
      trip.character.classList.add('brainstorming-agent');
      const chip = trip.card.querySelector('.activity-chip');
      if (chip) chip.textContent = 'Brainstorming in Discussion Chamber';
    });
    await Promise.all(trips.map((trip) => waitForCoffeeBreak(brainstormTiming.duration, trip)));
    if (trips.some((trip) => trip.cancelled)) return;

    trips.forEach((trip) => trip.character.classList.remove('brainstorming-agent'));
    await Promise.all(trips.map((trip, index) =>
      moveBrainstormTrip(trip, true, index * brainstormTiming.returnStagger)
    ));
  } finally {
    trips.forEach(cleanUpCoffeeBreak);
    meetingZone.classList.remove('brainstorming');
    meetingZone.removeAttribute('data-attendee-count');
    seats.forEach((chair) => chair.classList.remove('is-occupied'));
    scheduleCoffeeBreak();
  }
}

async function startRandomCoffeeBreak() {
  coffeeBreakTimer = null;
  if (
    activeCoffeeBreaks.size > 0 ||
    reducedMotion.matches ||
    document.hidden ||
    !authGate.classList.contains('is-hidden') ||
    chatForm.getAttribute('aria-busy') === 'true' ||
    !officeBreakArea ||
    !officeBreakCounter
  ) {
    scheduleCoffeeBreak();
    return;
  }

  const candidates = getCoffeeBreakCandidates()
    .map((card) => ({ card, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ card }) => card);
  if (candidates.length === 0) {
    scheduleCoffeeBreak();
    return;
  }

  const destinations = [
    { type: 'coffee', label: 'coffee', target: officeBreakCounter, wasteBin: officeWasteBin, side: 'right', slot: 0 },
    { type: 'fridge', label: 'the fridge', target: officeFridge, appliance: officeFridge, wasteBin: officeFoodWasteBin, side: 'left', slot: 0 },
    { type: 'vending', label: 'the vending machine', target: officeVendingMachine, appliance: officeVendingMachine, wasteBin: officeFoodWasteBin, side: 'left', slot: 1 }
  ]
    .filter((destination) => destination.target && destination.wasteBin)
    .map((destination) => ({ destination, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ destination }) => destination);
  const breakParty = candidates.slice(0, Math.min(3, candidates.length, destinations.length));
  await Promise.all(
    breakParty.map((card, index) => runAgentCoffeeBreak(card, destinations[index], index * 750))
  );
  scheduleCoffeeBreak();
}

function scheduleCoffeeBreak(initial = false) {
  if (coffeeBreakTimer) window.clearTimeout(coffeeBreakTimer);
  if (reducedMotion.matches) return;
  const minimum = initial ? coffeeBreakTiming.initialMin : coffeeBreakTiming.repeatMin;
  const maximum = initial ? coffeeBreakTiming.initialMax : coffeeBreakTiming.repeatMax;
  coffeeBreakTimer = window.setTimeout(() => {
    const candidates = getCoffeeBreakCandidates();
    if (nextIdleActivity === 'brainstorm' && candidates.length >= 2) {
      nextIdleActivity = 'refreshment';
      startBrainstormSession(candidates);
      return;
    }
    nextIdleActivity = 'brainstorm';
    startRandomCoffeeBreak();
  }, randomDelay(minimum, maximum));
}

function applyAccessState(state) {
  accessState = state;
  const availableAgents = new Set(state.availableAgents || []);

  agentCards.forEach((card) => {
    const agentName = card.dataset.agent;
    const available = agentName === AGENT_NAMES.orchestrator
      ? availableAgents.size > 0
      : availableAgents.has(agentName);
    const dot = card.querySelector('.status-dot');

    card.classList.toggle('offline', !available);
    dot.classList.toggle('offline', !available);
    dot.classList.toggle('online', available);
    dot.classList.remove('busy');
    if (agentName !== AGENT_NAMES.orchestrator) setResultTabState(agentName, available ? null : 'offline');
  });

  const summaryDot = accessSummary.querySelector('.summary-dot');
  summaryDot.classList.toggle('online', availableAgents.size > 0);
  summaryDot.classList.toggle('offline', availableAgents.size === 0);
  accessSummary.lastChild.textContent = availableAgents.size === 0
    ? ' No authorized agents'
    : ` ${availableAgents.size} specialist${availableAgents.size === 1 ? '' : 's'} authorized`;

  const unavailableAgents = Object.entries(state.agents || {})
    .filter(([, result]) => !result.available)
    .map(([name]) => name);

  if (!accessNoticeShown && availableAgents.size > 0 && unavailableAgents.length > 0) {
    accessNoticeShown = true;
    addMessage(
      `<p><strong>Limited access mode.</strong> Continuing with ${escapeHtml([...availableAgents].join(', '))}. ` +
      `${escapeHtml(unavailableAgents.join(', '))} will remain offline.</p>`,
      'assistant'
    );
  }
}

async function ensureAccess() {
  let forceRefresh = false;

  if (accessState?.checkedAt) {
    if (accessState.authorized) return accessState;
    forceRefresh = true;
    accessState = null;
  }
  if (accessValidationPromise) return accessValidationPromise;

  accessValidationPromise = (async () => {
    const path = forceRefresh ? '/api/access/validate?force=1' : '/api/access/validate';
    const { response, data } = await requestJson(
      path,
      { method: 'POST' },
      'Unable to validate MCP access.'
    );

    if (!response.ok) {
      throw new Error(data.error || 'Unable to validate MCP access.');
    }

    applyAccessState(data);
    if (!data.authorized) {
      throw new Error('You are not authorized to access any configured MCP service.');
    }

    return data;
  })();

  try {
    return await accessValidationPromise;
  } finally {
    accessValidationPromise = null;
  }
}

async function sendChatToBackend(prompt, attachments = []) {
  let receivedTerminalEvent = false;
  const returnAnimations = [];
  let finalDelivery = Promise.resolve();

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ message: prompt, attachments })
    });

    if (!response.ok || !response.body) {
      const data = await readApiJson(response, 'The orchestrator could not process the request.')
        .catch(() => null);
      if (data?.access) applyAccessState(data.access);
      throw new Error(data?.error || 'The orchestrator could not process the request.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const processEvent = (block) => {
      const lines = block.replaceAll('\r', '').split('\n');
      const event = lines.find((line) => line.startsWith('event:'))?.slice(6).trim();
      const dataText = lines
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (!event || !dataText) return;

      const data = JSON.parse(dataText);
      if (event === 'capabilities') {
        applyAccessState(data);
      } else if (event === 'status') {
        if (data.phase === 'dispatch') {
          setProgress('dispatch');
          applyDispatchSelection(data.agents || [], data.routing);
          dispatchPackages(data.agents || []);
        } else if (data.phase === 'agent-started') {
          setProgress('investigate');
          setAgentActivity(data.agent, true);
          setResultTabState(data.agent, 'working');
        } else if (data.phase === 'agent-completed') {
          setAgentActivity(data.agent, false);
          returnAnimations.push(returnEvidencePackage(data.agent));
        } else if (data.phase === 'orchestrator-started') {
          setProgress('synthesize');
          setAgentActivity(AGENT_NAMES.orchestrator, true);
          setResultTabState('final', 'working');
        } else if (data.phase === 'orchestrator-completed') {
          setProgress('deliver');
          setAgentActivity(AGENT_NAMES.orchestrator, false);
        }
      } else if (event === 'agent-result') {
        renderAgentResult(data.agent, data);
      } else if (event === 'final') {
        receivedTerminalEvent = true;
        const answer = renderAssistantText(data.answer);
        finalDelivery = Promise.allSettled(returnAnimations)
          .then(() => deliverFinalPackage())
          .then(() => {
            addMessage(`<div class="final-answer">${answer}</div>`, 'assistant');
            setResultTabState('final', 'ready');
            activateResultTab('final');
            setProgress('complete');
          });
      } else if (event === 'error') {
        receivedTerminalEvent = true;
        setProgress('error');
        addMessage(`<p><strong>Unable to complete the investigation.</strong></p><p>${escapeHtml(data.message)}</p>`, 'assistant');
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });

      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || '';
      parts.forEach(processEvent);

      if (done) break;
    }

    if (buffer.trim()) processEvent(buffer);
    if (!receivedTerminalEvent) throw new Error('The response stream ended before a final answer arrived.');
    await finalDelivery;
    return true;
  } catch (error) {
    if (!receivedTerminalEvent) {
      setProgress('error');
      addMessage(`<p><strong>Unable to complete the investigation.</strong></p><p>${escapeHtml(error.message)}</p>`, 'assistant');
    }
    return false;
  }
}

function setWorkingState(isWorking) {
  if (isWorking) cancelCoffeeBreak();
  chatForm.setAttribute('aria-busy', String(isWorking));
  messageInput.disabled = isWorking;
  sendButton.disabled = isWorking;
  fileInput.disabled = isWorking;
  attachButton.disabled = isWorking;
  attachmentTray.querySelectorAll('button').forEach((button) => { button.disabled = isWorking; });
  buttonText.textContent = isWorking ? 'Working' : 'Send';
  if (isWorking) {
    setResultTabState('final', 'waiting');
  }

  agentCards.forEach((card) => {
    const available = !card.classList.contains('offline');
    card.classList.remove('not-selected');
    card.classList.toggle('working', false);
    card.classList.toggle('completed', false);
    const dot = card.querySelector('.status-dot');
    dot.classList.toggle('online', available);
    dot.classList.toggle('busy', false);
    dot.classList.toggle('offline', !available);
    const chip = card.querySelector('.activity-chip');
    if (chip && card.dataset.agent !== AGENT_NAMES.orchestrator) chip.textContent = 'Standing by';
  });

  if (!isWorking) scheduleCoffeeBreak();
}

chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = messageInput.value.trim();
  const attachments = pendingAttachments.map(({ id, size, ...attachment }) => attachment);
  if (!value && attachments.length === 0) return;
  const prompt = value || 'Review the attached files and provide the most relevant findings.';

  setWorkingState(true);
  setProgress('intake');
  const intakeAnimation = animateIntakePackage();
  try {
    await Promise.all([ensureAccess(), intakeAnimation]);
    addMessage(renderOutgoingMessage(value, pendingAttachments), 'user');
    const completed = await sendChatToBackend(prompt, attachments);
    if (completed) {
      messageInput.value = '';
      messageInput.style.height = 'auto';
      pendingAttachments = [];
      renderAttachmentTray();
    }
  } catch (error) {
    setProgress('error');
    addMessage(
      `<p><strong>Access unavailable.</strong></p><p>${escapeHtml(error.message)}</p>`,
      'assistant'
    );
  } finally {
    setWorkingState(false);
    messageInput.focus();
  }
});

messageInput.addEventListener('input', () => {
  messageInput.style.height = 'auto';
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 160)}px`;
});

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) cancelCoffeeBreak();
  else scheduleCoffeeBreak(true);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelCoffeeBreak();
  else scheduleCoffeeBreak(true);
});

initializeAuthentication();
scheduleCoffeeBreak(true);
