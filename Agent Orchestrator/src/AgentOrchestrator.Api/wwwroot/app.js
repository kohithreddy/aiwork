const nodeView = {
    Gateway: { color: "#7dd3fc", glyph: "IN" },
    Router: { color: "#b998ff", glyph: "RT" },
    Swarm: { color: "#c8ff3d", glyph: "SW" },
    Specialist: { color: "#55dff7", glyph: "AG" },
    Adapter: { color: "#fbbf24", glyph: "IO" },
    Memory: { color: "#fb7185", glyph: "DB" },
    Learning: { color: "#a78bfa", glyph: "LP" }
};

const canvasSize = {
    width: 1900,
    height: 950,
    nodeWidth: 250,
    nodeHeight: 156
};

const state = {
    profiles: [],
    skills: [],
    architecture: null,
    capabilities: [],
    nodes: [],
    edges: [],
    events: [],
    selectedId: null,
    selectedEventId: null,
    zoom: 1,
    positions: new Map(),
    abortController: null,
    introPlayed: false
};

const elements = {
    canvas: document.querySelector("#canvas"),
    transform: document.querySelector("#canvas-transform"),
    nodeLayer: document.querySelector("#node-layer"),
    connectionLines: document.querySelector("#connection-lines"),
    profileCount: document.querySelector("#profile-count"),
    capabilityCount: document.querySelector("#capability-count"),
    zoomValue: document.querySelector("#zoom-value"),
    runWorkflow: document.querySelector("#run-workflow"),
    resetLayout: document.querySelector("#reset-layout"),
    fitView: document.querySelector("#fit-view"),
    zoomIn: document.querySelector("#zoom-in"),
    zoomOut: document.querySelector("#zoom-out"),
    agentName: document.querySelector("#agent-name"),
    agentRole: document.querySelector("#agent-role"),
    agentDescription: document.querySelector("#agent-description"),
    agentProfile: document.querySelector("#agent-profile"),
    agentData: document.querySelector("#agent-data"),
    agentSkill: document.querySelector("#agent-skill"),
    summaryAvatar: document.querySelector("#summary-avatar"),
    badgeName: document.querySelector("#badge-name"),
    badgePhase: document.querySelector("#badge-phase"),
    badgeVersion: document.querySelector("#badge-version"),
    lanyardStage: document.querySelector("#lanyard-stage"),
    lanyardBadge: document.querySelector("#lanyard-badge"),
    lanyardCordPath: document.querySelector("#lanyard-cord-path"),
    agentBoundaries: document.querySelector("#agent-boundaries"),
    agentCapabilities: document.querySelector("#agent-capabilities"),
    capabilityTotal: document.querySelector("#capability-total"),
    inspector: document.querySelector("#inspector"),
    canvasStatus: document.querySelector("#canvas-status"),
    announcer: document.querySelector("#announcer"),
    activityPanel: document.querySelector("#activity-panel"),
    activityToggle: document.querySelector("#toggle-activity"),
    executionTarget: document.querySelector("#execution-target"),
    targetOrganization: document.querySelector("#target-organization"),
    targetProject: document.querySelector("#target-project"),
    targetAuthentication: document.querySelector("#target-authentication"),
    startExecution: document.querySelector("#start-execution"),
    clearEvents: document.querySelector("#clear-events"),
    streamState: document.querySelector("#stream-state"),
    eventList: document.querySelector("#event-list"),
    eventCount: document.querySelector("#event-count"),
    eventTitle: document.querySelector("#event-title"),
    eventSummary: document.querySelector("#event-summary"),
    eventPayload: document.querySelector("#event-payload")
};

const architecture = {
    panel: document.querySelector("#architecture-panel"),
    toggle: document.querySelector("#toggle-architecture"),
    tabs: [...document.querySelectorAll(".architecture-tab")],
    panels: [...document.querySelectorAll(".architecture-tab-panel")],
    agentList: document.querySelector("#architecture-agent-list"),
    nodeCount: document.querySelector("#architecture-node-count"),
    skillCount: document.querySelector("#architecture-skill-count"),
    topology: document.querySelector("#architecture-topology")
};

function viewFor(node) {
    return nodeView[node.kind] ?? { color: "#c8ff3d", glyph: "ND" };
}

function positionFor(node) {
    if (!state.positions.has(node.nodeId)) {
        state.positions.set(node.nodeId, { ...node.position });
    }
    return state.positions.get(node.nodeId);
}

function createNode(runtimeNode) {
    const view = viewFor(runtimeNode);
    const position = positionFor(runtimeNode);
    const node = document.createElement("button");
    node.type = "button";
    node.className = "agent-node";
    node.dataset.nodeId = runtimeNode.nodeId;
    node.dataset.kind = runtimeNode.kind;
    node.style.setProperty("--node-color", view.color);
    node.style.left = `${position.x}px`;
    node.style.top = `${position.y}px`;
    node.setAttribute("aria-label", `Select ${runtimeNode.displayName}`);

    const top = document.createElement("span");
    top.className = "node-top";
    const identity = document.createElement("span");
    identity.className = "node-identity";
    const avatar = document.createElement("span");
    avatar.className = "node-avatar";
    avatar.textContent = view.glyph;
    const labels = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = runtimeNode.displayName;
    const role = document.createElement("small");
    role.textContent = runtimeNode.layer;
    labels.append(name, role);
    identity.append(avatar, labels);
    const menu = document.createElement("span");
    menu.className = "node-menu";
    menu.textContent = "···";
    top.append(identity, menu);

    const body = document.createElement("span");
    body.className = "node-body";
    const description = document.createElement("p");
    description.textContent = runtimeNode.description;
    const footer = document.createElement("span");
    footer.className = "node-footer";
    const skill = document.createElement("span");
    skill.className = "node-skill";
    skill.textContent = runtimeNode.capabilities[0] ?? runtimeNode.kind;
    const health = document.createElement("span");
    health.className = "node-state";
    const dot = document.createElement("i");
    health.append(dot, document.createTextNode(runtimeNode.health));
    footer.append(skill, health);
    body.append(description, footer);
    node.append(top, body);

    node.addEventListener("click", () => selectNode(runtimeNode.nodeId));
    node.addEventListener("pointermove", event => {
        const bounds = node.getBoundingClientRect();
        node.style.setProperty(
            "--mx",
            `${((event.clientX - bounds.left) / bounds.width) * 100}%`);
        node.style.setProperty(
            "--my",
            `${((event.clientY - bounds.top) / bounds.height) * 100}%`);
    });
    node.addEventListener("pointerleave", () => {
        node.style.setProperty("--mx", "50%");
        node.style.setProperty("--my", "50%");
    });
    enableDrag(node, runtimeNode);
    return node;
}

function enableDrag(node, runtimeNode) {
    let drag = null;

    node.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        const position = positionFor(runtimeNode);
        drag = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: position.x,
            originY: position.y,
            moved: false
        };
        node.setPointerCapture(event.pointerId);
        node.classList.add("dragging");
    });

    node.addEventListener("pointermove", event => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        const dx = (event.clientX - drag.startX) / state.zoom;
        const dy = (event.clientY - drag.startY) / state.zoom;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        const position = positionFor(runtimeNode);
        position.x = Math.max(
            40,
            Math.min(
                canvasSize.width - canvasSize.nodeWidth - 40,
                drag.originX + dx));
        position.y = Math.max(
            60,
            Math.min(
                canvasSize.height - canvasSize.nodeHeight - 40,
                drag.originY + dy));
        node.style.left = `${position.x}px`;
        node.style.top = `${position.y}px`;
        drawConnections();
    });

    node.addEventListener("pointerup", event => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        node.releasePointerCapture(event.pointerId);
        node.classList.remove("dragging");
        if (drag.moved) {
            event.preventDefault();
            elements.canvasStatus.textContent = `${runtimeNode.displayName} moved`;
        }
        drag = null;
    });
}

function pathBetween(from, to) {
    const fromPosition = positionFor(from);
    const toPosition = positionFor(to);
    const x1 = fromPosition.x + canvasSize.nodeWidth;
    const y1 = fromPosition.y + canvasSize.nodeHeight / 2;
    const x2 = toPosition.x;
    const y2 = toPosition.y + canvasSize.nodeHeight / 2;
    const curve = Math.max(55, Math.abs(x2 - x1) * 0.48);
    return `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`;
}

function drawConnections() {
    elements.connectionLines.replaceChildren();
    state.edges.forEach(edge => {
        const from = state.nodes.find(node => node.nodeId === edge.fromNodeId);
        const to = state.nodes.find(node => node.nodeId === edge.toNodeId);
        if (!from || !to) return;
        const pathData = pathBetween(from, to);
        const color = viewFor(to).color;

        const base = document.createElementNS("http://www.w3.org/2000/svg", "path");
        base.setAttribute("d", pathData);
        base.setAttribute("class", "connection-base");

        const highlight = document.createElementNS("http://www.w3.org/2000/svg", "path");
        highlight.setAttribute("d", pathData);
        highlight.setAttribute("class", "connection-highlight");
        highlight.dataset.flow = edge.flow;
        highlight.dataset.fromNodeId = edge.fromNodeId;
        highlight.dataset.toNodeId = edge.toNodeId;
        highlight.style.setProperty("--connection-color", color);

        const pulse = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        pulse.setAttribute("r", "4");
        pulse.setAttribute("class", "connection-pulse");
        pulse.dataset.fromNodeId = edge.fromNodeId;
        pulse.dataset.toNodeId = edge.toNodeId;
        pulse.style.setProperty("--connection-color", color);
        const motion = document.createElementNS("http://www.w3.org/2000/svg", "animateMotion");
        motion.setAttribute("dur", "1.1s");
        motion.setAttribute("repeatCount", "indefinite");
        motion.setAttribute("path", pathData);
        pulse.append(motion);

        elements.connectionLines.append(base, highlight, pulse);
    });
}

function renderCanvas() {
    elements.nodeLayer.replaceChildren();
    state.nodes.forEach(node => elements.nodeLayer.append(createNode(node)));
    drawConnections();
}

function renderArchitectureAgents() {
    architecture.agentList.replaceChildren();
    state.nodes.forEach(runtimeNode => {
        const view = viewFor(runtimeNode);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "architecture-agent";
        button.dataset.nodeId = runtimeNode.nodeId;
        button.style.setProperty("--item-color", view.color);

        const avatar = document.createElement("span");
        avatar.className = "architecture-agent-avatar";
        avatar.textContent = view.glyph;
        const text = document.createElement("span");
        const name = document.createElement("strong");
        name.textContent = runtimeNode.displayName;
        const role = document.createElement("small");
        role.textContent = `${runtimeNode.layer} · ${runtimeNode.kind}`;
        text.append(name, role);
        const status = document.createElement("i");
        status.setAttribute("aria-hidden", "true");
        button.append(avatar, text, status);
        button.addEventListener("click", () => selectNode(runtimeNode.nodeId));
        architecture.agentList.append(button);
    });
}

function skillName(runtimeNode) {
    const id = runtimeNode.skills[0]?.skillId;
    return state.skills.find(skill => skill.skillId === id)?.displayName ?? id ?? "None";
}

function selectNode(nodeId) {
    const runtimeNode = state.nodes.find(item => item.nodeId === nodeId);
    if (!runtimeNode) return;
    const view = viewFor(runtimeNode);
    state.selectedId = nodeId;

    document.querySelectorAll(".agent-node").forEach(node => {
        const selected = node.dataset.nodeId === nodeId;
        node.classList.toggle("selected", selected);
        node.setAttribute("aria-pressed", String(selected));
    });
    document.querySelectorAll(".architecture-agent").forEach(item => {
        item.classList.toggle("selected", item.dataset.nodeId === nodeId);
    });

    elements.inspector.style.setProperty("--agent-color", view.color);
    elements.summaryAvatar.style.setProperty("--agent-color", view.color);
    elements.summaryAvatar.textContent = view.glyph;
    elements.badgeName.textContent = runtimeNode.displayName;
    elements.badgePhase.textContent = runtimeNode.kind.toLocaleUpperCase();
    elements.badgeVersion.textContent = `V${runtimeNode.version ?? state.architecture.version}`;
    elements.agentName.textContent = runtimeNode.displayName;
    elements.agentRole.textContent = runtimeNode.role;
    elements.agentDescription.textContent = runtimeNode.description;
    elements.agentProfile.textContent = runtimeNode.profileId ?? runtimeNode.nodeId;
    elements.agentData.textContent = runtimeNode.maximumDataClassification;
    elements.agentSkill.textContent = skillName(runtimeNode);
    elements.agentBoundaries.replaceChildren();
    [...runtimeNode.boundaries, "Versioned contracts required"].forEach(boundary => {
        const item = document.createElement("li");
        const marker = document.createElement("i");
        item.append(marker, document.createTextNode(boundary));
        elements.agentBoundaries.append(item);
    });
    elements.agentCapabilities.replaceChildren();
    runtimeNode.capabilities.forEach(capability => {
        const item = document.createElement("span");
        item.textContent = capability;
        elements.agentCapabilities.append(item);
    });
    if (runtimeNode.capabilities.length === 0) {
        const item = document.createElement("span");
        item.className = "empty-capability";
        item.textContent = "No direct external capabilities";
        elements.agentCapabilities.append(item);
    }
    elements.capabilityTotal.textContent = runtimeNode.capabilities.length;
    elements.canvasStatus.textContent = `${runtimeNode.displayName} selected`;
    elements.announcer.textContent = `${runtimeNode.displayName} selected`;
}

function initializeLanyard() {
    const badge = elements.lanyardBadge;
    const stage = elements.lanyardStage;
    const cord = elements.lanyardCordPath;
    if (!badge || !stage || !cord) return;

    const motion = {
        x: 0,
        y: 0,
        targetX: 0,
        targetY: 0,
        velocityX: 0,
        velocityY: 0,
        dragging: false,
        pointerId: null,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        frame: 0
    };

    function render() {
        if (!motion.dragging) {
            motion.velocityX += (motion.targetX - motion.x) * 0.055;
            motion.velocityY += (motion.targetY - motion.y) * 0.055;
            motion.velocityX *= 0.82;
            motion.velocityY *= 0.82;
            motion.x += motion.velocityX;
            motion.y += motion.velocityY;
        }

        const rotation = Math.max(-16, Math.min(16, motion.x * 0.075));
        const tilt = Math.max(-8, Math.min(8, -motion.y * 0.045));
        badge.style.transform =
            `translate(calc(-50% + ${motion.x}px), ${motion.y}px) rotateZ(${rotation}deg) rotateX(${tilt}deg)`;

        const stageWidth = stage.clientWidth;
        const anchorX = stageWidth / 2;
        const badgeX = anchorX + motion.x;
        const badgeY = 122 + motion.y;
        const controlX = anchorX + motion.x * 0.28;
        const controlY = Math.max(45, badgeY * 0.58);
        cord.setAttribute(
            "d",
            `M ${anchorX} 0 C ${anchorX} 44, ${controlX} ${controlY}, ${badgeX} ${badgeY}`);

        motion.frame = window.requestAnimationFrame(render);
    }

    function release(event) {
        if (!motion.dragging || event.pointerId !== motion.pointerId) return;
        motion.dragging = false;
        badge.classList.remove("dragging");
        if (badge.hasPointerCapture(event.pointerId)) {
            badge.releasePointerCapture(event.pointerId);
        }
        motion.targetX = 0;
        motion.targetY = 0;
        motion.pointerId = null;
    }

    badge.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        motion.dragging = true;
        motion.pointerId = event.pointerId;
        motion.startX = event.clientX - motion.x;
        motion.startY = event.clientY - motion.y;
        motion.lastX = event.clientX;
        motion.lastY = event.clientY;
        motion.velocityX = 0;
        motion.velocityY = 0;
        badge.setPointerCapture(event.pointerId);
        badge.classList.add("dragging");
    });

    badge.addEventListener("pointermove", event => {
        if (!motion.dragging || event.pointerId !== motion.pointerId) return;
        const nextX = Math.max(-105, Math.min(105, event.clientX - motion.startX));
        const nextY = Math.max(-42, Math.min(42, event.clientY - motion.startY));
        motion.velocityX = (event.clientX - motion.lastX) * 0.55;
        motion.velocityY = (event.clientY - motion.lastY) * 0.55;
        motion.x = nextX;
        motion.y = nextY;
        motion.lastX = event.clientX;
        motion.lastY = event.clientY;
    });

    badge.addEventListener("pointerup", release);
    badge.addEventListener("pointercancel", release);
    badge.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Escape") {
            motion.targetX = 0;
            motion.targetY = 0;
            return;
        }
        const amount = event.shiftKey ? 20 : 8;
        if (event.key === "ArrowLeft") motion.targetX = Math.max(-105, motion.targetX - amount);
        if (event.key === "ArrowRight") motion.targetX = Math.min(105, motion.targetX + amount);
        if (event.key === "ArrowUp") motion.targetY = Math.max(-42, motion.targetY - amount);
        if (event.key === "ArrowDown") motion.targetY = Math.min(42, motion.targetY + amount);
    });

    render();
}

function updateZoom(nextZoom) {
    state.zoom = Math.max(.55, Math.min(1.35, nextZoom));
    const shell = elements.canvas.getBoundingClientRect();
    const x = Math.max(0, (shell.width - canvasSize.width * state.zoom) / 2);
    const y = Math.max(0, (shell.height - canvasSize.height * state.zoom) / 2);
    elements.transform.style.transform = `translate(${x}px, ${y}px) scale(${state.zoom})`;
    elements.zoomValue.textContent = `${Math.round(state.zoom * 100)}%`;
}

function fitView() {
    const shell = elements.canvas.getBoundingClientRect();
    const nextZoom = Math.min(
        (shell.width - 44) / canvasSize.width,
        (shell.height - 44) / canvasSize.height,
        1);
    updateZoom(nextZoom);
}

function resetPositions() {
    state.nodes.forEach(node => state.positions.set(node.nodeId, { ...node.position }));
    renderCanvas();
    if (state.selectedId) selectNode(state.selectedId);
    elements.canvasStatus.textContent = "Workflow layout reset";
}

function setStreamState(label, mode = "") {
    elements.streamState.className = `stream-state ${mode}`.trim();
    elements.streamState.lastChild.textContent = ` ${label}`;
}

function setExecutionControls(running) {
    elements.startExecution.disabled = running;
    elements.startExecution.textContent = running ? "Streaming events..." : "Start live execution";
    elements.runWorkflow.classList.toggle("running", running);
    elements.runWorkflow.lastChild.textContent = running ? " Stop trace" : " Trace runtime";
}

function clearEventHighlights() {
    document.querySelectorAll(".agent-node").forEach(node =>
        node.classList.remove("speaking-from", "speaking-to", "active-step"));
    document.querySelectorAll(".connection-highlight, .connection-pulse").forEach(edge =>
        edge.classList.remove("active-event"));
}

function activateEventPath(executionEvent) {
    clearEventHighlights();
    elements.canvas.classList.add("live-stream");
    document.querySelector(
        `[data-node-id="${CSS.escape(executionEvent.fromNodeId)}"]`)
        ?.classList.add("speaking-from");
    document.querySelector(
        `[data-node-id="${CSS.escape(executionEvent.toNodeId)}"]`)
        ?.classList.add("speaking-to");
    document.querySelectorAll(".connection-highlight, .connection-pulse").forEach(edge => {
        const active = edge.dataset.fromNodeId === executionEvent.fromNodeId &&
            edge.dataset.toNodeId === executionEvent.toNodeId;
        edge.classList.toggle("active-event", active);
    });
}

function selectEvent(eventId) {
    const executionEvent = state.events.find(item => item.eventId === eventId);
    if (!executionEvent) return;
    state.selectedEventId = eventId;
    document.querySelectorAll(".execution-event").forEach(item =>
        item.classList.toggle("selected", item.dataset.eventId === eventId));
    elements.eventTitle.textContent = executionEvent.title;
    elements.eventSummary.textContent =
        `${executionEvent.fromNodeId} → ${executionEvent.toNodeId} · ${executionEvent.summary}`;
    elements.eventPayload.textContent = JSON.stringify(
        {
            kind: executionEvent.kind,
            status: executionEvent.status,
            sequence: executionEvent.sequence,
            occurredAt: executionEvent.occurredAt,
            payload: executionEvent.payload
        },
        null,
        2);
    activateEventPath(executionEvent);
}

function appendExecutionEvent(executionEvent) {
    if (state.events.length === 0) {
        elements.eventList.replaceChildren();
    }
    state.events.push(executionEvent);
    const item = document.createElement("li");
    item.className = "execution-event";
    item.dataset.eventId = executionEvent.eventId;
    item.dataset.status = executionEvent.status;

    const button = document.createElement("button");
    button.type = "button";
    const sequence = document.createElement("span");
    sequence.className = "event-sequence";
    sequence.textContent = String(executionEvent.sequence).padStart(2, "0");
    const copy = document.createElement("span");
    copy.className = "event-copy";
    const title = document.createElement("strong");
    title.textContent = executionEvent.title;
    const handoff = document.createElement("small");
    handoff.textContent = `${executionEvent.fromNodeId} → ${executionEvent.toNodeId}`;
    copy.append(title, handoff);
    const time = document.createElement("time");
    time.className = "event-time";
    time.dateTime = executionEvent.occurredAt;
    time.textContent = new Date(executionEvent.occurredAt).toLocaleTimeString(
        [],
        { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    button.append(sequence, copy, time);
    button.addEventListener("click", () => selectEvent(executionEvent.eventId));
    item.append(button);
    elements.eventList.append(item);
    elements.eventCount.textContent =
        `${state.events.length} event${state.events.length === 1 ? "" : "s"}`;
    item.scrollIntoView({ block: "nearest" });
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        item.animate(
            [
                { opacity: 0, transform: "translateX(-12px)" },
                { opacity: 1, transform: "translateX(0)" }
            ],
            { duration: 320, easing: "cubic-bezier(.16, 1, .3, 1)" });
    }
    selectEvent(executionEvent.eventId);
    elements.canvasStatus.textContent = executionEvent.title;
    elements.announcer.textContent =
        `${executionEvent.title}. ${executionEvent.summary}`;
}

function clearExecutionEvents() {
    state.events = [];
    state.selectedEventId = null;
    elements.eventList.innerHTML =
        '<li class="event-empty">Run a capability to watch real routing and execution events.</li>';
    elements.eventCount.textContent = "0 events";
    elements.eventTitle.textContent = "No event selected";
    elements.eventSummary.textContent =
        "Event metadata and evidence references will appear here.";
    elements.eventPayload.textContent = "{}";
    elements.canvas.classList.remove("live-stream");
    clearEventHighlights();
}

function buildTaskContract() {
    const organization = elements.targetOrganization.value.trim();
    const project = elements.targetProject.value.trim();
    const capabilityId = state.capabilities[0]?.capabilityId;
    if (!organization || !project || !capabilityId) {
        throw new Error(
            capabilityId
                ? "Organization and project are required."
                : "No executable capability is registered.");
    }

    const executionId = crypto.randomUUID();
    return {
        requestId: `request-${executionId}`,
        correlationId: `correlation-${executionId}`,
        taskId: `task-${executionId}`,
        capabilityId,
        target: {
            baseUri: `https://dev.azure.com/${encodeURIComponent(organization)}`,
            organizationOrCollection: organization,
            project,
            product: "AzureDevOpsServices",
            authenticationMethod: elements.targetAuthentication.value
        },
        parameters: {},
        dependencies: [],
        deadline: new Date(Date.now() + 120000).toISOString(),
        idempotencyKey: `${capabilityId}:${organization}:${project}:${executionId}`,
        approvalContext: { isApproved: false },
        requesterContext: {
            subjectId: "workspace-user",
            displayName: "Workspace user",
            roles: ["reader"]
        },
        dataClassification: "Internal"
    };
}

async function runLiveExecution() {
    if (state.abortController) {
        state.abortController.abort();
        return;
    }

    if (!elements.executionTarget.reportValidity()) return;
    clearExecutionEvents();
    elements.activityPanel.classList.remove("collapsed");
    elements.activityToggle.setAttribute("aria-expanded", "true");
    const controller = new AbortController();
    state.abortController = controller;
    elements.canvas.closest(".canvas-shell")?.classList.add("workflow-running");
    setExecutionControls(true);
    setStreamState("Streaming", "streaming");

    try {
        const response = await fetch("/v1/tasks/stream", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(buildTaskContract()),
            signal: controller.signal
        });
        if (!response.ok || !response.body) {
            throw new Error(`Execution stream failed with HTTP ${response.status}.`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            lines.filter(Boolean).forEach(line =>
                appendExecutionEvent(JSON.parse(line)));
            if (done) break;
        }
        if (buffer.trim()) appendExecutionEvent(JSON.parse(buffer));
        setStreamState("Completed");
        elements.canvasStatus.textContent = "Live execution stream completed";
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            setStreamState("Cancelled");
            elements.canvasStatus.textContent = "Live execution cancelled";
        } else {
            setStreamState("Failed", "failed");
            elements.canvasStatus.textContent =
                error instanceof Error ? error.message : "Execution stream failed";
        }
    } finally {
        elements.canvas.closest(".canvas-shell")?.classList.remove("workflow-running");
        setExecutionControls(false);
        state.abortController = null;
    }
}

function playIntroSequence() {
    if (state.introPlayed ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }
    state.introPlayed = true;

    const groups = [...document.querySelectorAll(".agent-node")]
        .map((node, index) => [node, index * 90]);

    groups.forEach(([element, delay]) => {
        element?.animate(
            [
                { transform: "translateY(14px) scale(.97)" },
                { transform: "translateY(0) scale(1)" }
            ],
            {
                duration: 620,
                delay,
                easing: "cubic-bezier(.16, 1, .3, 1)",
                fill: "none"
            });
    });
}

async function loadCatalog() {
    try {
        const [architectureResponse, skillsResponse, capabilitiesResponse, healthResponse] = await Promise.all([
            fetch("/v1/architecture"),
            fetch("/v1/skills"),
            fetch("/v1/capabilities"),
            fetch("/health/ready")
        ]);
        if (!architectureResponse.ok || !skillsResponse.ok ||
            !capabilitiesResponse.ok || !healthResponse.ok) {
            throw new Error("Catalog unavailable");
        }
        const [runtimeArchitecture, catalog, capabilities, health] = await Promise.all([
            architectureResponse.json(),
            skillsResponse.json(),
            capabilitiesResponse.json(),
            healthResponse.json()
        ]);
        state.architecture = runtimeArchitecture;
        state.capabilities = capabilities;
        state.nodes = runtimeArchitecture.nodes;
        state.edges = runtimeArchitecture.edges;
        state.profiles = catalog.profiles;
        state.skills = catalog.skills;
        elements.profileCount.textContent = health.profileCount;
        elements.capabilityCount.textContent = health.capabilityCount;
        architecture.nodeCount.textContent = runtimeArchitecture.nodes.length;
        architecture.skillCount.textContent = health.skillCount;
        architecture.topology.textContent = runtimeArchitecture.topology;
        renderCanvas();
        renderArchitectureAgents();
        fitView();
        if (state.nodes[0]) selectNode(state.nodes[0].nodeId);
        playIntroSequence();
    } catch (error) {
        elements.agentName.textContent = "Catalog unavailable";
        elements.agentDescription.textContent = "The specialist catalog could not be loaded. Verify that the API is running.";
        elements.canvasStatus.textContent = error instanceof Error ? error.message : "Catalog unavailable";
    }
}

elements.zoomIn.addEventListener("click", () => updateZoom(state.zoom + .1));
elements.zoomOut.addEventListener("click", () => updateZoom(state.zoom - .1));
elements.fitView.addEventListener("click", fitView);
elements.resetLayout.addEventListener("click", resetPositions);
elements.runWorkflow.addEventListener("click", runLiveExecution);
elements.executionTarget.addEventListener("submit", event => {
    event.preventDefault();
    runLiveExecution();
});
elements.clearEvents.addEventListener("click", clearExecutionEvents);
elements.activityToggle.addEventListener("click", () => {
    const collapsed = elements.activityPanel.classList.toggle("collapsed");
    elements.activityToggle.setAttribute("aria-expanded", String(!collapsed));
    elements.activityToggle.setAttribute(
        "aria-label",
        collapsed ? "Expand live activity" : "Collapse live activity");
});
architecture.toggle.addEventListener("click", () => {
    const collapsed = architecture.panel.classList.toggle("collapsed");
    architecture.toggle.setAttribute("aria-expanded", String(!collapsed));
    architecture.toggle.setAttribute("aria-label", collapsed ? "Expand architecture panel" : "Collapse architecture panel");
});
architecture.tabs.forEach(tab => {
    tab.addEventListener("click", () => {
        const target = tab.dataset.tab;
        architecture.tabs.forEach(item => {
            const active = item === tab;
            item.classList.toggle("active", active);
            item.setAttribute("aria-selected", String(active));
        });
        architecture.panels.forEach(panel => {
            const active = panel.dataset.panel === target;
            panel.classList.toggle("active", active);
            panel.hidden = !active;
        });
    });
});
window.addEventListener("resize", fitView);
document.querySelector(".canvas-shell")?.addEventListener("pointermove", event => {
    const shell = event.currentTarget;
    const bounds = shell.getBoundingClientRect();
    shell.style.setProperty("--pointer-x", `${event.clientX - bounds.left}px`);
    shell.style.setProperty("--pointer-y", `${event.clientY - bounds.top}px`);
    shell.classList.add("pointer-active");
});
document.querySelector(".canvas-shell")?.addEventListener("pointerleave", event => {
    event.currentTarget.classList.remove("pointer-active");
});

initializeLanyard();
loadCatalog();
