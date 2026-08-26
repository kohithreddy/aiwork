import { errorMessage, requestJson } from "./api.js";
import type {
  AgencyStatus,
  AnalysisResponse,
  Finding,
  HealthResponse,
  IntentPreview,
  KustoQuery,
  McpProvider,
  PublicConfig,
  ReportBundle,
  ReportName,
  VoiceTranscription,
} from "./types.js";

interface AppState {
  config: PublicConfig | null;
  reports: ReportBundle | null;
  activeReport: ReportName;
  voiceSafeSummary: string;
  preview: IntentPreview | null;
  activeRequest: AbortController | null;
  recorder: WavPushToTalk | null;
  analysis: AnalysisResponse | null;
}

const state: AppState = {
  config: null,
  reports: null,
  activeReport: "rca_summary",
  voiceSafeSummary: "",
  preview: null,
  activeRequest: null,
  recorder: null,
  analysis: null,
};

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Required interface element #${id} was not found`);
  return element as T;
}

const elements = {
  health: byId<HTMLElement>("health-badge"),
  theme: byId<HTMLButtonElement>("theme-toggle"),
  menu: byId<HTMLButtonElement>("menu-toggle"),
  sidebar: byId<HTMLElement>("sidebar"),
  sidebarBackdrop: byId<HTMLButtonElement>("sidebar-backdrop"),
  commandTrigger: byId<HTMLButtonElement>("command-trigger"),
  commandPalette: byId<HTMLDialogElement>("command-palette"),
  commandSearch: byId<HTMLInputElement>("command-search"),
  commandList: byId<HTMLElement>("command-list"),
  commandEmpty: byId<HTMLElement>("command-empty"),
  toastRegion: byId<HTMLElement>("toast-region"),
  talk: byId<HTMLButtonElement>("talk-button"),
  voiceStatus: byId<HTMLElement>("voice-status"),
  voiceMessage: byId<HTMLElement>("voice-message"),
  wakePhrase: byId<HTMLElement>("wake-phrase"),
  silenceTimeout: byId<HTMLElement>("silence-timeout"),
  noiseHandling: byId<HTMLElement>("noise-handling"),
  phrase: byId<HTMLInputElement>("phrase-input"),
  previewButton: byId<HTMLButtonElement>("preview-button"),
  previewBox: byId<HTMLElement>("command-preview"),
  previewIntent: byId<HTMLElement>("preview-intent"),
  previewDescription: byId<HTMLElement>("preview-description"),
  cancelCommand: byId<HTMLButtonElement>("cancel-command"),
  runCommand: byId<HTMLButtonElement>("run-command"),
  analyzeButton: byId<HTMLButtonElement>("analyze-button"),
  scanPath: byId<HTMLInputElement>("scan-path"),
  maxFiles: byId<HTMLInputElement>("max-files"),
  exclusions: byId<HTMLInputElement>("exclusions"),
  scanSummary: byId<HTMLElement>("scan-summary"),
  findingCount: byId<HTMLElement>("finding-count"),
  findings: byId<HTMLElement>("findings-list"),
  kusto: byId<HTMLElement>("kusto-list"),
  reportOutput: byId<HTMLElement>("report-output"),
  copyReport: byId<HTMLButtonElement>("copy-report"),
  speak: byId<HTMLButtonElement>("speak-summary"),
  refreshAgency: byId<HTMLButtonElement>("refresh-agency"),
  agencyStatus: byId<HTMLElement>("agency-status"),
  mcpProviders: byId<HTMLElement>("mcp-providers"),
  tripWarning: byId<HTMLElement>("trip-warning"),
  sessionStatus: byId<HTMLElement>("session-status"),
  sessionVoiceStatus: byId<HTMLElement>("session-voice-status"),
  recognizedCommand: byId<HTMLElement>("recognized-command"),
  filesAnalyzed: byId<HTMLElement>("files-analyzed"),
  agentActivity: byId<HTMLElement>("agent-activity"),
  rootCause: byId<HTMLElement>("root-cause-output"),
  actions: byId<HTMLElement>("actions-list"),
  customerSummary: byId<HTMLElement>("customer-summary"),
  exportReport: byId<HTMLButtonElement>("export-report"),
};

const navigationItems = [...document.querySelectorAll<HTMLAnchorElement>(".nav-item")];
const reportTabs = [...document.querySelectorAll<HTMLButtonElement>(".tab")];
const commandButtons = [
  ...elements.commandList.querySelectorAll<HTMLButtonElement>("button[data-command]"),
];

function escapeHtml(value: unknown): string {
  const node = document.createElement("div");
  node.textContent = String(value ?? "");
  return node.innerHTML;
}

function showToast(message: string, tone: "success" | "error" | "neutral" = "neutral"): void {
  const toast = document.createElement("div");
  toast.className = `toast ${tone}`;
  toast.innerHTML = `<span aria-hidden="true">${tone === "success" ? "✓" : tone === "error" ? "!" : "i"}</span><strong>${escapeHtml(message)}</strong>`;
  elements.toastRegion.replaceChildren(toast);
  window.setTimeout(() => toast.classList.add("leaving"), 2600);
  window.setTimeout(() => toast.remove(), 2900);
}

async function copyText(text: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} copied`, "success");
  } catch {
    showToast("Clipboard access is unavailable", "error");
  }
}

function setVoiceStatus(label: string, status = "idle"): void {
  elements.voiceStatus.textContent = label;
  elements.voiceStatus.dataset.state = status;
  elements.sessionVoiceStatus.textContent = label;
}

function setBusy(busy: boolean): void {
  elements.analyzeButton.disabled = busy;
  elements.runCommand.disabled = busy;
  document.body.classList.toggle("is-analyzing", busy);
  elements.analyzeButton.textContent = busy ? "Analyzing evidence…" : "Scan & analyze";
  if (!busy) state.activeRequest = null;
}

function applyTheme(theme: "light" | "dark"): void {
  const light = theme === "light";
  document.documentElement.dataset.theme = theme;
  elements.theme.textContent = light ? "☾" : "☼";
  elements.theme.setAttribute(
    "aria-label",
    light ? "Switch to dark theme" : "Switch to light theme",
  );
}

function toggleTheme(): void {
  const theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  applyTheme(theme);
  localStorage.setItem("ado-theme", theme);
}

function setNavigationOpen(open: boolean): void {
  document.body.classList.toggle("nav-open", open);
  elements.menu.setAttribute("aria-expanded", String(open));
  elements.sidebarBackdrop.hidden = !open;
  if (open) elements.sidebar.querySelector<HTMLAnchorElement>(".nav-item")?.focus();
}

function initializeInterface(): void {
  const savedTheme = localStorage.getItem("ado-theme");
  const preferredTheme = window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
  applyTheme(savedTheme === "light" || savedTheme === "dark" ? savedTheme : preferredTheme);

  const observedSections = navigationItems
    .map((item) => document.querySelector<HTMLElement>(item.hash))
    .filter((section): section is HTMLElement => section !== null);
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
      if (!visible) return;
      navigationItems.forEach((item) => {
        const active = item.hash === `#${visible.target.id}`;
        item.classList.toggle("active", active);
        if (active) item.setAttribute("aria-current", "location");
        else item.removeAttribute("aria-current");
      });
    },
    { rootMargin: "-20% 0px -65%", threshold: [0, 0.25, 0.5] },
  );
  observedSections.forEach((section) => observer.observe(section));
}

async function initialize(): Promise<void> {
  try {
    const [health, config, providers] = await Promise.all([
      requestJson<HealthResponse>("/api/health"),
      requestJson<PublicConfig>("/api/config/public"),
      requestJson<McpProvider[]>("/api/mcp/providers"),
    ]);
    state.config = config;
    elements.health.textContent = health.speech_configured
      ? "Backend ready · speech configured"
      : "Backend ready · speech not configured";
    elements.health.className = "badge safe";
    elements.talk.disabled = !health.speech_configured;
    elements.wakePhrase.textContent = config.wake_phrase;
    elements.silenceTimeout.textContent =
      `${config.initial_silence_timeout_ms} / ${config.end_silence_timeout_ms} ms`;
    elements.noiseHandling.textContent = config.noise_suppression
      ? "Browser suppression requested"
      : "Disabled";
    elements.tripWarning.textContent = config.trip_warning;
    renderProviders(providers, config.mcp_enabled);
  } catch (error) {
    elements.health.textContent = "Backend unavailable";
    elements.health.className = "badge high";
    elements.voiceMessage.textContent = errorMessage(error);
  }
}

async function previewPhrase(phrase = elements.phrase.value): Promise<IntentPreview | null> {
  try {
    const preview = await requestJson<IntentPreview>("/api/intent/preview", {
      method: "POST",
      body: JSON.stringify({ phrase, require_wake_phrase: true }),
    });
    state.preview = preview;
    elements.recognizedCommand.textContent = preview.normalized_command || "None";
    elements.previewBox.hidden = false;
    elements.previewIntent.textContent = preview.accepted
      ? preview.intent.toUpperCase()
      : "NOT ACCEPTED";
    elements.previewDescription.textContent = preview.reason ?? preview.preview;
    elements.runCommand.disabled = !preview.accepted;
    elements.phrase.value = phrase;
    return preview;
  } catch (error) {
    elements.voiceMessage.textContent = errorMessage(error);
    showToast("Command preview failed", "error");
    return null;
  }
}

async function runPreviewedCommand(): Promise<void> {
  if (!state.preview?.accepted) return;
  if (state.preview.intent === "cancel") {
    cancelPending();
    return;
  }
  if (state.preview.intent === "analyze" || state.preview.intent === "scan") {
    await analyzeWorkspace();
    return;
  }
  if ((state.preview.intent === "kusto" || state.preview.intent === "summarize") && !state.reports) {
    elements.voiceMessage.textContent = "Run a local analysis first so generated output has evidence.";
    return;
  }
  if (state.preview.intent === "help") {
    elements.voiceMessage.textContent =
      "Try: Hey ADO analyze, scan, generate Kusto queries, summarize, or cancel.";
    return;
  }
  elements.voiceMessage.textContent = "The requested result is available in the dashboard.";
}

function cancelPending(): void {
  state.activeRequest?.abort();
  state.activeRequest = null;
  state.preview = null;
  elements.previewBox.hidden = true;
  setBusy(false);
  setVoiceStatus("Canceled");
  elements.sessionStatus.textContent = "Canceled";
  elements.agentActivity.textContent = "Canceled by operator";
  elements.voiceMessage.textContent = "Pending command canceled. No command ran.";
  showToast("Command canceled");
}

async function analyzeWorkspace(): Promise<void> {
  setBusy(true);
  elements.sessionStatus.textContent = "Running";
  elements.agentActivity.textContent = "Log → Azure DevOps → Evidence → RCA → Kusto → Summary";
  const controller = new AbortController();
  state.activeRequest = controller;
  elements.voiceMessage.textContent = "Scanning local evidence…";
  try {
    const exclusions = elements.exclusions.value
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const result = await requestJson<AnalysisResponse>("/api/analyze", {
      method: "POST",
      body: JSON.stringify({
        path: elements.scanPath.value.trim() || ".",
        max_files: Number(elements.maxFiles.value) || 500,
        exclusions,
      }),
      signal: controller.signal,
    });
    renderAnalysis(result);
    elements.sessionStatus.textContent = "Complete";
    elements.agentActivity.textContent = "All agents complete";
    elements.voiceMessage.textContent = result.findings.length
      ? "Analysis complete. Review evidence before acting."
      : "Analysis complete: Insufficient evidence.";
    showToast(`Analysis complete · ${result.findings.length} findings`, "success");
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    elements.voiceMessage.textContent = errorMessage(error);
    elements.sessionStatus.textContent = "Failed";
    elements.agentActivity.textContent = "Stopped on error";
    showToast("Analysis failed", "error");
  } finally {
    setBusy(false);
  }
}

function renderAnalysis(result: AnalysisResponse): void {
  state.analysis = result;
  elements.filesAnalyzed.textContent = String(result.scan.files.length);
  elements.scanSummary.textContent =
    `${result.scan.files.length} files · ${result.scan.total_bytes.toLocaleString()} bytes · ` +
    `${result.scan.skipped.length} skipped${result.scan.truncated ? " · limits reached" : ""}`;
  elements.findingCount.textContent =
    `${result.findings.length} finding${result.findings.length === 1 ? "" : "s"}`;
  renderFindings(result.findings);
  renderKusto(result.kusto_queries);
  state.reports = result.reports;
  state.voiceSafeSummary = result.reports.voice_safe_summary;
  elements.rootCause.textContent = result.root_cause || "Insufficient evidence";
  renderActions(result.recommended_actions);
  elements.customerSummary.textContent = result.reports.customer_update || "Insufficient evidence";
  elements.speak.disabled = !state.config || !state.voiceSafeSummary;
  elements.copyReport.disabled = false;
  elements.exportReport.disabled = false;
  renderReport();
}

function renderActions(actions: string[]): void {
  if (!actions.length) {
    elements.actions.className = "card-list empty-state";
    elements.actions.textContent = "Insufficient evidence";
    return;
  }
  elements.actions.className = "card-list";
  elements.actions.innerHTML = actions
    .map((action, index) => `<div class="finding action-item"><span>${index + 1}</span>${escapeHtml(action)}</div>`)
    .join("");
}

function exportReport(): void {
  if (!state.analysis) return;
  const payload = {
    exported_at: new Date().toISOString(),
    product: "ADO Voice Copilot",
    local_first: true,
    analysis: state.analysis,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ado-voice-copilot-report-${Date.now()}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("Report exported", "success");
}

function renderFindings(findings: Finding[]): void {
  if (!findings.length) {
    elements.findings.className = "card-list empty-state";
    elements.findings.textContent = "Insufficient evidence";
    return;
  }
  elements.findings.className = "card-list";
  elements.findings.innerHTML = findings
    .map(
      (finding) => `
        <article class="finding">
          <div class="finding-header">
            <div><span class="eyebrow">${escapeHtml(finding.category.toUpperCase())}</span><h3>${escapeHtml(finding.title)}</h3></div>
            <div><span class="badge ${finding.severity}">${finding.severity}</span><span class="badge neutral">${finding.confidence} confidence</span></div>
          </div>
          <p class="evidence">${escapeHtml(finding.evidence.file)}:${finding.evidence.line} — ${escapeHtml(finding.evidence.sanitized_text)}</p>
          <p><strong>Reasoning:</strong> ${escapeHtml(finding.reasoning)}</p>
          <p><strong>Potential root cause:</strong> ${escapeHtml(finding.potential_root_cause)}</p>
          <p><strong>Actions:</strong> ${finding.recommended_actions.map(escapeHtml).join("; ")}</p>
        </article>`,
    )
    .join("");
}

function renderKusto(queries: KustoQuery[]): void {
  if (!queries.length) {
    elements.kusto.className = "card-list empty-state";
    elements.kusto.textContent = "No templates generated.";
    return;
  }
  elements.kusto.className = "card-list";
  elements.kusto.innerHTML = queries
    .map(
      (query, index) => `
        <article class="query-card">
          <div class="query-header"><div><h3>${escapeHtml(query.name)}</h3><span class="badge safe">${query.category}</span></div><button class="copy-button" type="button" data-copy-query="${index}">Copy query</button></div>
          <p>${escapeHtml(query.explanation)}</p>
          <p><strong>Parameters:</strong> ${escapeHtml(Object.entries(query.parameters).map(([name, type]) => `${name}:${type}`).join(", "))}</p>
          <pre>${escapeHtml(query.template)}</pre>
        </article>`,
    )
    .join("");
}

function renderReport(): void {
  elements.reportOutput.textContent = state.reports?.[state.activeReport] ?? "No report generated yet.";
}

async function speakSummary(): Promise<void> {
  if (!state.voiceSafeSummary) return;
  elements.speak.disabled = true;
  try {
    const response = await fetch("/api/voice/synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: state.voiceSafeSummary, voice_safe: true }),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { detail?: string };
      throw new Error(payload.detail ?? "Speech synthesis failed");
    }
    const url = URL.createObjectURL(await response.blob());
    const audio = new Audio(url);
    audio.addEventListener("ended", () => URL.revokeObjectURL(url), { once: true });
    await audio.play();
  } catch (error) {
    elements.voiceMessage.textContent = errorMessage(error);
    showToast("Speech playback failed", "error");
  } finally {
    elements.speak.disabled = false;
  }
}

async function refreshAgency(): Promise<void> {
  elements.agencyStatus.textContent = "Detecting executable and probing help…";
  try {
    const status = await requestJson<AgencyStatus>("/api/agency/status?refresh=true");
    elements.agencyStatus.textContent = status.available
      ? [
          `Executable: ${status.executable ?? "not reported"}`,
          `Version: ${status.version ?? "not reported"}`,
          `Commands: ${status.commands.join(", ") || "none discovered"}`,
          status.diagnostic ?? "",
        ].filter(Boolean).join("\n")
      : status.diagnostic ?? "Agency CLI was not found";
    showToast(status.available ? "Agency CLI detected" : "Agency CLI unavailable", status.available ? "success" : "neutral");
  } catch (error) {
    elements.agencyStatus.textContent = errorMessage(error);
    showToast("Agency detection failed", "error");
  }
}

function renderProviders(providers: McpProvider[], globallyEnabled: boolean): void {
  elements.mcpProviders.innerHTML = providers
    .map(
      (provider) => `
        <div class="provider"><strong>${escapeHtml(provider.name)}</strong><span class="badge ${provider.enabled ? "safe" : "neutral"}">${globallyEnabled ? (provider.enabled ? "enabled" : "not enabled") : "globally disabled"}</span></div>`,
    )
    .join("");
}

class WavPushToTalk {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private samples: Float32Array[] = [];
  private sampleRate = 16000;

  constructor(private readonly onStatus: (label: string, status: string) => void) {}

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: state.config?.noise_suppression ?? true,
        autoGainControl: true,
      },
    });
    this.context = new AudioContext();
    this.sampleRate = this.context.sampleRate;
    this.source = this.context.createMediaStreamSource(this.stream);
    this.processor = this.context.createScriptProcessor(4096, 1, 1);
    this.samples = [];
    this.processor.onaudioprocess = (event) => {
      this.samples.push(new Float32Array(event.inputBuffer.getChannelData(0)));
    };
    this.source.connect(this.processor);
    this.processor.connect(this.context.destination);
    this.onStatus("Listening", "recording");
  }

  async stop(): Promise<Blob | null> {
    if (!this.context || !this.processor || !this.source || !this.stream) return null;
    this.processor.disconnect();
    this.source.disconnect();
    this.stream.getTracks().forEach((track) => track.stop());
    await this.context.close();
    const blob = this.toWavBlob();
    this.context = null;
    this.processor = null;
    this.source = null;
    this.stream = null;
    this.onStatus("Processing", "ready");
    return blob;
  }

  private toWavBlob(): Blob {
    const length = this.samples.reduce((total, block) => total + block.length, 0);
    const pcm = new Float32Array(length);
    let offset = 0;
    for (const block of this.samples) {
      pcm.set(block, offset);
      offset += block.length;
    }
    const buffer = new ArrayBuffer(44 + pcm.length * 2);
    const view = new DataView(buffer);
    const write = (position: number, value: string): void => {
      [...value].forEach((character, index) => view.setUint8(position + index, character.charCodeAt(0)));
    };
    write(0, "RIFF");
    view.setUint32(4, 36 + pcm.length * 2, true);
    write(8, "WAVE");
    write(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, this.sampleRate, true);
    view.setUint32(28, this.sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    write(36, "data");
    view.setUint32(40, pcm.length * 2, true);
    pcm.forEach((rawSample, index) => {
      const sample = Math.max(-1, Math.min(1, rawSample));
      view.setInt16(44 + index * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
    });
    return new Blob([view], { type: "audio/wav" });
  }
}

async function startRecording(event: PointerEvent): Promise<void> {
  event.preventDefault();
  if (state.recorder) return;
  state.recorder = new WavPushToTalk(setVoiceStatus);
  try {
    await state.recorder.start();
    elements.talk.classList.add("recording");
    elements.talk.textContent = "Release to preview";
  } catch (error) {
    state.recorder = null;
    elements.voiceMessage.textContent = `Microphone unavailable: ${errorMessage(error)}`;
  }
}

async function stopRecording(event: PointerEvent): Promise<void> {
  event.preventDefault();
  if (!state.recorder) return;
  const recorder = state.recorder;
  state.recorder = null;
  elements.talk.classList.remove("recording");
  elements.talk.innerHTML = '<span aria-hidden="true">●</span>Hold to talk';
  const audio = await recorder.stop();
  if (!audio || audio.size <= 44) {
    setVoiceStatus("Idle");
    return;
  }
  const body = new FormData();
  body.append("audio", audio, "push-to-talk.wav");
  try {
    const result = await requestJson<VoiceTranscription>(
      "/api/voice/transcribe?require_wake_phrase=true",
      { method: "POST", body },
    );
    elements.phrase.value = result.text;
    elements.recognizedCommand.textContent = result.text || "None";
    if (result.intent_preview) renderIntentPreview(result.intent_preview);
    setVoiceStatus("Preview ready", "ready");
  } catch (error) {
    elements.voiceMessage.textContent = errorMessage(error);
    setVoiceStatus("Error");
  }
}

function renderIntentPreview(preview: IntentPreview): void {
  state.preview = preview;
  elements.previewBox.hidden = false;
  elements.previewIntent.textContent = preview.accepted ? preview.intent.toUpperCase() : "NOT ACCEPTED";
  elements.previewDescription.textContent = preview.reason ?? preview.preview;
  elements.runCommand.disabled = !preview.accepted;
}

function openCommandPalette(): void {
  if (!elements.commandPalette.open) elements.commandPalette.showModal();
  elements.commandSearch.value = "";
  filterCommands();
  window.setTimeout(() => elements.commandSearch.focus(), 0);
}

function filterCommands(): void {
  const query = elements.commandSearch.value.trim().toLowerCase();
  let visibleCount = 0;
  commandButtons.forEach((button) => {
    const visible = !query || `${button.dataset.search ?? ""} ${button.textContent ?? ""}`.toLowerCase().includes(query);
    button.hidden = !visible;
    if (visible) visibleCount += 1;
  });
  elements.commandEmpty.hidden = visibleCount > 0;
}

function closeCommandPalette(): void {
  if (elements.commandPalette.open) elements.commandPalette.close();
}

function executeCommand(command: string): void {
  closeCommandPalette();
  if (command === "analyze") {
    byId<HTMLElement>("evidence").scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => void analyzeWorkspace(), 350);
  } else if (command === "voice") {
    byId<HTMLElement>("voice").scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (command === "reports") {
    byId<HTMLElement>("reports").scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (command === "agency") {
    byId<HTMLElement>("integrations").scrollIntoView({ behavior: "smooth", block: "start" });
    void refreshAgency();
  } else if (command === "theme") {
    toggleTheme();
  }
}

elements.theme.addEventListener("click", toggleTheme);
elements.menu.addEventListener("click", () => setNavigationOpen(!document.body.classList.contains("nav-open")));
elements.sidebarBackdrop.addEventListener("click", () => setNavigationOpen(false));
navigationItems.forEach((item) => item.addEventListener("click", () => setNavigationOpen(false)));
elements.commandTrigger.addEventListener("click", openCommandPalette);
elements.commandSearch.addEventListener("input", filterCommands);
elements.commandList.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>("button[data-command]");
  if (button?.dataset.command) executeCommand(button.dataset.command);
});
elements.commandSearch.addEventListener("keydown", (event) => {
  const visible = commandButtons.filter((button) => !button.hidden);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    visible[0]?.focus();
  } else if (event.key === "Enter" && visible[0]?.dataset.command) {
    event.preventDefault();
    executeCommand(visible[0].dataset.command);
  }
});
elements.commandList.addEventListener("keydown", (event) => {
  const visible = commandButtons.filter((button) => !button.hidden);
  const current = visible.indexOf(event.target as HTMLButtonElement);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    visible[(current + 1) % visible.length]?.focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    (current <= 0 ? elements.commandSearch : visible[current - 1])?.focus();
  }
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openCommandPalette();
  } else if (event.key === "Escape" && document.body.classList.contains("nav-open")) {
    setNavigationOpen(false);
    elements.menu.focus();
  }
});
elements.previewButton.addEventListener("click", () => void previewPhrase());
elements.cancelCommand.addEventListener("click", cancelPending);
elements.runCommand.addEventListener("click", () => void runPreviewedCommand());
elements.analyzeButton.addEventListener("click", () => void analyzeWorkspace());
elements.speak.addEventListener("click", () => void speakSummary());
elements.refreshAgency.addEventListener("click", () => void refreshAgency());
elements.exportReport.addEventListener("click", exportReport);
elements.copyReport.addEventListener("click", () => void copyText(elements.reportOutput.textContent ?? "", "Report"));
elements.kusto.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>("[data-copy-query]");
  const index = Number(button?.dataset.copyQuery);
  const query = state.analysis?.kusto_queries[index];
  if (button && query) void copyText(query.template, "Kusto query");
});
elements.talk.addEventListener("pointerdown", (event) => void startRecording(event));
elements.talk.addEventListener("pointerup", (event) => void stopRecording(event));
elements.talk.addEventListener("pointercancel", (event) => void stopRecording(event));
reportTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    reportTabs.forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");
    state.activeReport = tab.dataset.report as ReportName;
    renderReport();
  });
});

initializeInterface();
void initialize();