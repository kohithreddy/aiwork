interface SpeechRecognitionEventLike extends Event {
  results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
}

interface SpeechRecognitionErrorEventLike extends Event { error: string; }

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type WindowWithExperimentalApis = Window & typeof globalThis & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
  showDirectoryPicker?: () => Promise<{ name: string }>;
};

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required v2 element #${id}`);
  return element as T;
}

const elements = {
  listen: byId<HTMLButtonElement>("listen-button"),
  demoUnlock: byId<HTMLButtonElement>("demo-unlock"),
  gateMessage: byId<HTMLElement>("gate-message"),
  systemState: document.getElementById("system-state"),
  assembly: byId<HTMLElement>("assembly"),
  agents: [...document.querySelectorAll<HTMLElement>(".agent")],
  console: byId<HTMLElement>("console-text"),
  progress: byId<HTMLElement>("agent-progress"),
  mission: byId<HTMLElement>("mission-control"),
  missionCommand: byId<HTMLInputElement>("mission-command"),
  missionMic: byId<HTMLButtonElement>("mission-mic"),
  missionStatus: byId<HTMLElement>("mission-status"),
  listener: byId<HTMLElement>("listener"),
  sendCommand: byId<HTMLButtonElement>("send-command"),
  suggestion: byId<HTMLButtonElement>("log-analysis-chip"),
  skip: byId<HTMLButtonElement>("skip-sequence"),
  folderDialog: byId<HTMLDialogElement>("folder-dialog"),
  closeDialog: byId<HTMLButtonElement>("close-dialog"),
  chooseFolder: byId<HTMLButtonElement>("choose-folder"),
  folderFallback: byId<HTMLInputElement>("folder-fallback"),
  folderSelection: byId<HTMLElement>("folder-selection"),
  folderSupport: byId<HTMLElement>("folder-support"),
  beginAnalysis: byId<HTMLButtonElement>("begin-analysis"),
  analysisOverlay: byId<HTMLElement>("analysis-overlay"),
  analysisFolder: byId<HTMLElement>("analysis-folder"),
  analysisTitle: byId<HTMLElement>("analysis-title"),
  analysisAgents: [...document.querySelectorAll<HTMLElement>(".analysis-agent")],
  analysisPhase: byId<HTMLElement>("analysis-phase"),
  analysisMessage: byId<HTMLElement>("analysis-message"),
  analysisProgress: byId<HTMLElement>("analysis-progress-fill"),
  enterCommandCenter: byId<HTMLButtonElement>("enter-command-center"),
  outcomeDialog: byId<HTMLDialogElement>("outcome-dialog"),
  outcomeSource: byId<HTMLElement>("outcome-source"),
  outcomeSummary: byId<HTMLElement>("outcome-summary-text"),
  reviewOutcome: byId<HTMLButtonElement>("review-outcome"),
  closeOutcome: byId<HTMLButtonElement>("close-outcome"),
  canvas: byId<HTMLCanvasElement>("particle-canvas"),
};

const browser = window as WindowWithExperimentalApis;
const SpeechRecognitionApi = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let activeRecognition: SpeechRecognitionLike | null = null;
let sequenceTimers: number[] = [];
let selectedFolder = "";
let sequenceStarted = false;

function markPageReady(): void {
  const start = (): void => {
    document.body.classList.add("page-ready");
    if (reduceMotion) return;
    const coreLogo = document.querySelector<HTMLElement>(".energy-core .core-devops-logo");
    if (coreLogo) coreLogo.style.animation = "ado-logo-arrive 1.15s cubic-bezier(.16, 1, .3, 1) .2s both";
    const system = document.querySelector<HTMLElement>(".service-system");
    if (system) system.style.animation = "orbit-system-arrive 1.25s ease-out .35s both";
    document.querySelectorAll<HTMLElement>(".service-orbit").forEach((orbit) => {
      orbit.style.animation = "orbit-line-arrive 1.6s ease-out .45s both";
    });
    document.querySelectorAll<HTMLElement>(".service-planet").forEach((planet, index) => {
      planet.style.animation = `service-planet-arrive 1.15s cubic-bezier(.16, 1, .3, 1) ${0.72 + index * 0.14}s both`;
    });
  };
  if (reduceMotion) {
    start();
    return;
  }
  requestAnimationFrame(() => requestAnimationFrame(start));
}

function setSystemState(label: string): void {
  if (elements.systemState) elements.systemState.textContent = label;
}

function clearSequenceTimers(): void {
  sequenceTimers.forEach((timer) => window.clearTimeout(timer));
  sequenceTimers = [];
}

function schedule(callback: () => void, delay: number): void {
  sequenceTimers.push(window.setTimeout(callback, reduceMotion ? Math.min(delay, 80) : delay));
}

function speak(text: string): void {
  if (!("speechSynthesis" in window) || reduceMotion) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.96;
  utterance.pitch = 0.9;
  utterance.volume = 0.7;
  window.speechSynthesis.speak(utterance);
}

function stopRecognition(): void {
  activeRecognition?.abort();
  activeRecognition = null;
  document.body.classList.remove("listening");
  elements.listen.classList.remove("listening");
  elements.missionMic.classList.remove("listening");
  elements.listener.classList.remove("hearing");
}

function listenForSpeech(mode: "wake" | "mission"): void {
  if (!SpeechRecognitionApi) {
    const target = mode === "wake" ? elements.gateMessage : elements.missionStatus;
    target.textContent = "Live speech recognition is unavailable here. Use the preview or type the command.";
    if (mode === "mission") elements.missionCommand.focus();
    return;
  }
  stopRecognition();
  const recognition = new SpeechRecognitionApi();
  activeRecognition = recognition;
  recognition.continuous = mode === "wake";
  recognition.interimResults = true;
  recognition.lang = "en-US";
  const target = mode === "wake" ? elements.gateMessage : elements.missionStatus;
  document.body.classList.add("listening");
  if (mode === "wake") {
    elements.listen.classList.add("listening");
    elements.listen.querySelector("span:last-child")!.textContent = "Listening for Hey ADO";
    target.textContent = "Listening locally through your browser…";
  } else {
    elements.missionMic.classList.add("listening");
    elements.listener.classList.add("hearing");
    target.textContent = "I’m listening…";
  }
  recognition.onresult = (event) => {
    const transcript = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join(" ").trim();
    if (mode === "wake") {
      target.textContent = transcript ? `Heard: “${transcript}”` : "Listening…";
      if (/\bhey\s+ado\b/i.test(transcript)) {
        recognition.stop();
        unlockSystem();
      }
    } else {
      elements.missionCommand.value = transcript;
      target.textContent = transcript ? `Heard: “${transcript}”` : "Listening…";
      if (/\blog\s+analy(?:sis|ze|sis)\b/i.test(transcript)) {
        recognition.stop();
        schedule(() => handleMissionCommand(transcript), 350);
      }
    }
  };
  recognition.onerror = (event) => {
    target.textContent = event.error === "not-allowed" ? "Microphone permission was not granted. Use the typed fallback." : `Voice link interrupted: ${event.error}.`;
  };
  recognition.onend = () => {
    activeRecognition = null;
    document.body.classList.remove("listening");
    elements.listen.classList.remove("listening");
    elements.missionMic.classList.remove("listening");
    elements.listener.classList.remove("hearing");
    elements.listen.querySelector("span:last-child")!.textContent = "Enable voice";
  };
  try { recognition.start(); } catch { target.textContent = "Voice link is already active."; }
}

function unlockSystem(): void {
  if (sequenceStarted) return;
  sequenceStarted = true;
  stopRecognition();
  document.body.classList.add("awake", "unlocking");
  setSystemState("Wake phrase verified");
  elements.gateMessage.textContent = "Wake phrase verified. Opening secure channel…";
  speak("Wake phrase verified. Assembling agents.");
  elements.skip.hidden = false;
  schedule(() => {
    document.body.classList.add("assembled");
    document.body.classList.remove("unlocking");
    elements.assembly.setAttribute("aria-hidden", "false");
    setSystemState("Assembling agents");
    runAssembly();
  }, 1050);
}

function runAssembly(): void {
  elements.agents.forEach((agent, index) => {
    schedule(() => {
      agent.classList.add("online");
      agent.querySelector("em")!.textContent = "Agent initialized";
      const name = agent.dataset.agent ?? "Agent";
      elements.console.textContent = `${name.toUpperCase()} // INITIALIZED`;
      elements.progress.textContent = `${String(index + 1).padStart(2, "0")} / ${String(elements.agents.length).padStart(2, "0")}`;
      setSystemState(`${name} online`);
    }, 450 + index * 680);
  });
  schedule(completeAssembly, 450 + elements.agents.length * 680 + 500);
}

function completeAssembly(): void {
  elements.agents.forEach((agent) => {
    agent.classList.add("online");
    const status = agent.querySelector("em");
    if (status) status.textContent = "Agent initialized";
  });
  elements.console.textContent = "ALL AGENTS ASSEMBLED // READY";
  elements.progress.textContent = "06 / 06";
  elements.mission.hidden = false;
  elements.skip.hidden = true;
  setSystemState("All agents online");
  speak("All agents are online. What are we up to?");
  schedule(() => elements.missionCommand.focus(), 300);
}

function skipSequence(): void {
  clearSequenceTimers();
  sequenceStarted = true;
  document.body.classList.add("awake", "assembled");
  document.body.classList.remove("unlocking");
  elements.assembly.setAttribute("aria-hidden", "false");
  completeAssembly();
}

function handleMissionCommand(value = elements.missionCommand.value): void {
  const command = value.trim();
  if (!command) {
    elements.missionStatus.textContent = "Try “log analysis”.";
    elements.missionCommand.focus();
    return;
  }
  elements.missionCommand.value = command;
  elements.listener.classList.add("hearing");
  elements.missionStatus.textContent = `Intent detected: ${command}`;
  schedule(() => elements.listener.classList.remove("hearing"), 650);
  if (/\blog\s+analy(?:sis|ze|sis)\b/i.test(command)) {
    schedule(openFolderDialog, 650);
  } else {
    elements.missionStatus.textContent = "That protocol is coming next. For this preview, try “log analysis”.";
  }
}

function openFolderDialog(): void {
  speak("Log analysis selected. Choose an evidence folder.");
  if (!elements.folderDialog.open) elements.folderDialog.showModal();
}

function updateFolder(name: string, detail: string): void {
  selectedFolder = name;
  const strong = elements.folderSelection.querySelector("strong");
  if (strong) strong.textContent = name;
  elements.folderSupport.textContent = detail;
  elements.beginAnalysis.disabled = false;
}

async function chooseFolder(): Promise<void> {
  if (browser.showDirectoryPicker) {
    try {
      const directory = await browser.showDirectoryPicker();
      updateFolder(directory.name, "Folder permission granted. Files remain local until you explicitly start analysis.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      elements.folderSupport.textContent = "The secure folder picker could not open. Try the browser fallback.";
      elements.folderFallback.click();
    }
  } else {
    elements.folderFallback.click();
  }
}

function handleFallbackSelection(): void {
  const files = [...(elements.folderFallback.files ?? [])];
  if (!files.length) return;
  const relative = files[0]?.webkitRelativePath ?? files[0]?.name ?? "Selected folder";
  const name = relative.split("/")[0] || "Selected folder";
  updateFolder(name, `${files.length} local file${files.length === 1 ? "" : "s"} selected for preview.`);
}

function beginAnalysis(): void {
  if (!selectedFolder) return;
  elements.folderDialog.close();
  elements.analysisFolder.textContent = `Evidence source: ${selectedFolder}`;
  elements.analysisOverlay.hidden = false;
  elements.outcomeSource.textContent = `Evidence source: ${selectedFolder}`;
  runCollaboration();
  speak("Evidence source secured. The squad is collaborating now.");
}

function runCollaboration(): void {
  elements.analysisAgents.forEach((agent) => agent.classList.remove("processing", "exchanging", "converged"));
  elements.analysisOverlay.classList.remove("collaboration-live", "validating", "confirming", "collaboration-complete");
  void elements.analysisOverlay.offsetWidth;
  elements.analysisOverlay.classList.add("collaboration-live");
  elements.enterCommandCenter.hidden = true;
  elements.analysisProgress.style.width = "0%";
  elements.analysisProgress.parentElement?.setAttribute("aria-valuenow", "0");
  elements.analysisTitle.textContent = "Agents are reading the evidence.";
  elements.analysisPhase.textContent = "Processing independently";
  elements.analysisMessage.textContent = "The squad is comparing evidence locally.";

  elements.analysisAgents.forEach((agent, index) => {
    schedule(() => agent.classList.add("processing"), index * 260);
  });
  schedule(() => {
    elements.analysisTitle.textContent = "The squad is talking through the signals.";
    elements.analysisPhase.textContent = "Exchanging signals";
    elements.analysisMessage.textContent = "Each specialist is challenging and enriching the others’ findings.";
    elements.analysisAgents.forEach((agent) => agent.classList.add("exchanging"));
    elements.analysisProgress.style.width = "42%";
    elements.analysisProgress.parentElement?.setAttribute("aria-valuenow", "42");
  }, 2800);
  schedule(() => {
    elements.analysisTitle.textContent = "The evidence is being validated.";
    elements.analysisPhase.textContent = "Validating together";
    elements.analysisMessage.textContent = "Claims are being checked against source lines before the squad commits.";
    elements.analysisAgents.forEach((agent) => agent.classList.add("validating"));
    elements.analysisProgress.style.width = "62%";
    elements.analysisProgress.parentElement?.setAttribute("aria-valuenow", "62");
  }, 5100);
  schedule(() => {
    elements.analysisTitle.textContent = "Confirming the shared outcome.";
    elements.analysisPhase.textContent = "Confirmation hold";
    elements.analysisMessage.textContent = "The squad is pausing to make sure every specialist agrees.";
    elements.analysisOverlay.classList.add("confirming");
    elements.analysisProgress.style.width = "78%";
    elements.analysisProgress.parentElement?.setAttribute("aria-valuenow", "78");
  }, 6700);
  schedule(() => {
    elements.analysisTitle.textContent = "All signals are becoming one answer.";
    elements.analysisPhase.textContent = "Merging the squad";
    elements.analysisMessage.textContent = "Validated evidence, context, hypotheses, and next moves are converging.";
    elements.analysisAgents.forEach((agent) => agent.classList.add("converged"));
    elements.analysisOverlay.classList.add("collaboration-complete");
    elements.analysisProgress.style.width = "100%";
    elements.analysisProgress.parentElement?.setAttribute("aria-valuenow", "100");
  }, 8200);
  schedule(() => {
    elements.enterCommandCenter.hidden = false;
    elements.outcomeSummary.textContent = "Six agents correlated, challenged, and validated the evidence chain.";
    if (!elements.outcomeDialog.open) elements.outcomeDialog.showModal();
    speak("The squad has reached a validated outcome.");
  }, 10100);
}

interface Particle { x: number; y: number; z: number; size: number; alpha: number; }

function initializeParticles(): void {
  const canvas = elements.canvas;
  const context = canvas.getContext("2d");
  if (!context) return;
  const count = reduceMotion ? 140 : Math.min(760, Math.round(window.innerWidth * 0.65));
  const particles: Particle[] = Array.from({ length: count }, (_, index) => {
    const y = 1 - (index / Math.max(1, count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = Math.PI * (3 - Math.sqrt(5)) * index;
    return { x: Math.cos(theta) * radius, y, z: Math.sin(theta) * radius, size: .45 + Math.random() * 1.1, alpha: .25 + Math.random() * .7 };
  });
  let width = 0;
  let height = 0;
  let rotation = 0;
  let pointerX = 0;
  let pointerY = 0;
  const resize = (): void => {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio, 1.7);
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const render = (): void => {
    context.clearRect(0, 0, width, height);
    rotation += reduceMotion ? 0 : .0014;
    const radius = Math.min(width, height) * .38;
    const cos = Math.cos(rotation + pointerX * .12);
    const sin = Math.sin(rotation + pointerX * .12);
    const sorted = particles.map((particle) => {
      const x = particle.x * cos - particle.z * sin;
      const z = particle.x * sin + particle.z * cos;
      return { ...particle, x, z };
    }).sort((left, right) => left.z - right.z);
    for (const particle of sorted) {
      const depth = (particle.z + 1) / 2;
      const x = width / 2 + particle.x * radius + pointerX * 12 * depth;
      const y = height / 2 + particle.y * radius + pointerY * 10 * depth;
      const size = particle.size * (.65 + depth * 1.3);
      context.beginPath();
      context.arc(x, y, size, 0, Math.PI * 2);
      context.fillStyle = `rgba(${110 + Math.round(depth * 40)}, ${195 + Math.round(depth * 45)}, 255, ${particle.alpha * (.25 + depth * .75)})`;
      context.fill();
    }
    if (!reduceMotion) requestAnimationFrame(render);
  };
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", (event) => {
    pointerX = event.clientX / window.innerWidth - .5;
    pointerY = event.clientY / window.innerHeight - .5;
  }, { passive: true });
  resize(); render();
}

elements.listen.addEventListener("click", () => listenForSpeech("wake"));
elements.demoUnlock.addEventListener("click", unlockSystem);
elements.skip.addEventListener("click", skipSequence);
elements.missionMic.addEventListener("click", () => listenForSpeech("mission"));
elements.sendCommand.addEventListener("click", () => handleMissionCommand());
elements.suggestion.addEventListener("click", () => { elements.missionCommand.value = "log analysis"; handleMissionCommand(); });
elements.missionCommand.addEventListener("keydown", (event) => { if (event.key === "Enter") handleMissionCommand(); });
elements.closeDialog.addEventListener("click", () => elements.folderDialog.close());
elements.folderDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  elements.folderDialog.close();
});
elements.folderDialog.addEventListener("click", (event) => { if (event.target === elements.folderDialog) elements.folderDialog.close(); });
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && elements.folderDialog.open) {
    event.preventDefault();
    elements.folderDialog.close();
  }
});
elements.chooseFolder.addEventListener("click", () => void chooseFolder());
elements.folderFallback.addEventListener("change", handleFallbackSelection);
elements.beginAnalysis.addEventListener("click", beginAnalysis);
elements.enterCommandCenter.addEventListener("click", () => {
  elements.analysisOverlay.hidden = true;
  if (elements.outcomeDialog.open) elements.outcomeDialog.close();
});
elements.reviewOutcome.addEventListener("click", () => {
  elements.outcomeDialog.close();
  elements.analysisOverlay.hidden = true;
});
elements.closeOutcome.addEventListener("click", () => elements.outcomeDialog.close());
elements.outcomeDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  elements.outcomeDialog.close();
});
window.addEventListener("pagehide", stopRecognition);

if (!SpeechRecognitionApi) elements.gateMessage.textContent = "Voice recognition needs Chrome or Edge. The no-microphone preview is ready.";
initializeParticles();
markPageReady();
