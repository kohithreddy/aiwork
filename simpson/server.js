const express = require('express');
const { randomUUID } = require('node:crypto');
const path = require('path');
const {
  materializeAttachments,
  normalizeAttachments
} = require('./scripts/attachment-utils');
const {
  deleteAgentSessionScope,
  getAgentMcpServers,
  getCopilotAuthStatus
} = require('./copilot-runner');
const { AGENT_NAMES } = require('./agent-config');
const {
  kustoAgentWorker,
  msdocsAgentWorker,
  witsAgentWorker,
  selectSpecialists,
  orchestratorWorker
} = require('./workers');

const app = express();
const PORT = process.env.PORT || 3011;
const SESSION_COOKIE = 'orchestrator_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const POSITIVE_ACCESS_CACHE_MS = Number(process.env.POSITIVE_ACCESS_CACHE_MS) || 30 * 60 * 1000;
const NEGATIVE_ACCESS_CACHE_MS = Number(process.env.NEGATIVE_ACCESS_CACHE_MS) || 2 * 60 * 1000;
const MAX_ACCESS_STATES = Number(process.env.MAX_ACCESS_STATES) || 1000;
const MAX_MESSAGE_LENGTH = 50_000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const accessStates = new Map();
const accessValidationPromises = new Map();
const agentDefs = [
  { name: AGENT_NAMES.kusto, runner: kustoAgentWorker, requiredServers: ['azure-mcp'] },
  { name: AGENT_NAMES.msdocs, runner: msdocsAgentWorker, requiredServers: ['msft-learn'] },
  { name: AGENT_NAMES.wits, runner: witsAgentWorker, requiredServers: [] }
];

function getAgentMcpAccess(agent, servers) {
  const unavailableServers = agent.requiredServers.filter(
    (name) => servers.get(name)?.status !== 'connected'
  );

  return {
    name: agent.name,
    available: unavailableServers.length === 0,
    reason: unavailableServers.length === 0
      ? undefined
      : `Required MCP server is not connected: ${unavailableServers.join(', ')}.`
  };
}

if (process.env.TRUST_PROXY) {
  const trustProxy = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isNaN(trustProxy) ? process.env.TRUST_PROXY : trustProxy);
}

function parseCookies(header = '') {
  return Object.fromEntries(
    header
      .split(';')
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => {
        const separator = value.indexOf('=');
        if (separator === -1) return [value, ''];
        try {
          return [value.slice(0, separator), decodeURIComponent(value.slice(separator + 1))];
        } catch {
          return [value.slice(0, separator), ''];
        }
      })
  );
}

function getPublicAccessState(state) {
  const agents = Object.fromEntries(
    Object.entries(state.agents).map(([name, result]) => [
      name,
      {
        available: result.available,
        reason: result.available ? undefined : 'Not authorized or MCP unavailable.'
      }
    ])
  );
  const availableAgents = Object.entries(agents)
    .filter(([, result]) => result.available)
    .map(([name]) => name);

  return {
    checkedAt: state.checkedAt,
    authorized: availableAgents.length > 0,
    availableAgents,
    agents
  };
}

function getAccessStateTtl(state) {
  const allAvailable = Object.values(state.agents).every((agent) => agent.available);
  return allAvailable ? POSITIVE_ACCESS_CACHE_MS : NEGATIVE_ACCESS_CACHE_MS;
}

function isAccessStateFresh(state) {
  return Date.now() - state.checkedAt < getAccessStateTtl(state);
}

function storeAccessState(sessionId, state) {
  accessStates.set(sessionId, state);

  while (accessStates.size > MAX_ACCESS_STATES) {
    accessStates.delete(accessStates.keys().next().value);
  }
}

async function validateSessionAccess(sessionId, options = {}) {
  const cached = accessStates.get(sessionId);
  if (!options.force && cached && isAccessStateFresh(cached)) return cached;

  const existing = accessValidationPromises.get(sessionId);
  if (existing) return existing;

  const validation = (async () => {
    const results = await Promise.all(agentDefs.map(async (agent) => {
      const result = await getAgentMcpServers(agent.name, sessionId);
      const servers = new Map(
        (result.servers || []).map((server) => [server.name, server])
      );
      return getAgentMcpAccess(agent, servers);
    }));
    const agents = Object.fromEntries(
      results.map((result) => [result.name, result])
    );

    const state = { checkedAt: Date.now(), agents };
    storeAccessState(sessionId, state);
    return state;
  })();

  accessValidationPromises.set(sessionId, validation);
  validation.then(
    () => accessValidationPromises.delete(sessionId),
    () => accessValidationPromises.delete(sessionId)
  );

  return validation;
}

const accessCleanup = setInterval(() => {
  for (const [sessionId, state] of accessStates) {
    if (!isAccessStateFresh(state)) accessStates.delete(sessionId);
  }
}, Math.min(POSITIVE_ACCESS_CACHE_MS, NEGATIVE_ACCESS_CACHE_MS));
accessCleanup.unref();

app.use((req, res, next) => {
  const existing = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  const sessionId = /^[0-9a-f-]{36}$/i.test(existing || '') ? existing : randomUUID();

  req.sessionId = sessionId;
  if (sessionId !== existing) {
    const secure = req.secure || IS_PRODUCTION ? '; Secure' : '';
    res.append(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}; Priority=High${secure}`
    );
  }

  next();
});

app.use(express.json({ limit: '16mb' }));
app.use((error, req, res, next) => {
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Attachment payload exceeds the 10 MB total limit.' });
  }
  return next(error);
});
app.use(express.static(__dirname));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: AGENT_NAMES.orchestrator });
});

app.get('/api/auth/status', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const auth = await getCopilotAuthStatus();
    const accessState = accessStates.get(req.sessionId);
    const access = accessState ? getPublicAccessState(accessState) : null;

    if (auth.isAuthenticated && !accessState) {
      validateSessionAccess(req.sessionId).catch((error) => {
        console.error(`MCP credential warm-up failed: ${error.message}`);
      });
    }

    res.json({
      authenticated: auth.isAuthenticated,
      login: auth.login,
      authType: auth.authType,
      ready: auth.isAuthenticated && Boolean(access?.authorized),
      access
    });
  } catch (error) {
    res.status(500).json({ error: `Authentication status failed: ${error.message}` });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const auth = await getCopilotAuthStatus();
    if (!auth.isAuthenticated) {
      return res.status(401).json({
        authenticated: false,
        ready: false,
        error: 'Copilot CLI is not signed in. Run `copilot login`, then retry.'
      });
    }

    const accessState = await validateSessionAccess(req.sessionId, { force: true });
    const access = getPublicAccessState(accessState);

    res.status(access.authorized ? 200 : 403).json({
      authenticated: true,
      login: auth.login,
      authType: auth.authType,
      ready: access.authorized,
      access,
      error: access.authorized
        ? undefined
        : 'No configured MCP service is authorized. Add the required Authorization header to each remote MCP server configuration.'
    });
  } catch (error) {
    res.status(500).json({ error: `Credential validation failed: ${error.message}` });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const sessionId = req.sessionId;
  accessStates.delete(sessionId);
  accessValidationPromises.delete(sessionId);

  const secure = req.secure || IS_PRODUCTION ? '; Secure' : '';
  res.set('Cache-Control', 'no-store');
  res.set(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Priority=High${secure}`
  );
  res.json({ loggedOut: true });

  deleteAgentSessionScope(sessionId).catch((error) => {
    console.error(`Session cleanup failed for ${sessionId}: ${error.message}`);
  });
});

app.get('/api/access/status', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const state = accessStates.get(req.sessionId);
  res.json(state ? getPublicAccessState(state) : { checkedAt: null, authorized: null, availableAgents: [], agents: {} });
});

app.post('/api/access/validate', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const force = req.query.force === '1';
    const state = await validateSessionAccess(req.sessionId, { force });
    res.json(getPublicAccessState(state));
  } catch (error) {
    res.status(500).json({ error: `Access validation failed: ${error.message}` });
  }
});

app.post('/api/chat', async (req, res) => {
  const { message, attachments: attachmentInput } = req.body || {};
  const requestId = randomUUID();
  const startedAt = Date.now();
  const request = String(message || '').trim();
  let normalizedAttachments;
  let attachments = [];
  let cleanupAttachments = () => {};

  try {
    normalizedAttachments = normalizeAttachments(attachmentInput);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
  if (!request && normalizedAttachments.length === 0) {
    return res.status(400).json({ error: 'A message or attachment is required.' });
  }
  if (request.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ error: 'Message exceeds the 50,000 character limit.' });
  }

  let accessState;
  try {
    accessState = await validateSessionAccess(req.sessionId);
  } catch (error) {
    return res.status(500).json({ error: `Access validation failed: ${error.message}` });
  }

  const authorizedAgents = agentDefs.filter((agent) => accessState.agents[agent.name]?.available);
  if (authorizedAgents.length === 0) {
    return res.status(403).json({
      error: 'You are not authorized to access any configured MCP service.',
      access: getPublicAccessState(accessState)
    });
  }

  try {
    const materialized = materializeAttachments(normalizedAttachments, requestId);
    attachments = materialized.attachments;
    cleanupAttachments = materialized.cleanup;
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Request-Id': requestId
  });
  res.flushHeaders();

  let disconnected = false;
  let heartbeat;

  const log = (message, details = '') => {
    const suffix = details ? ` ${details}` : '';
    console.log(`[chat:${requestId}] +${Date.now() - startedAt}ms ${message}${suffix}`);
  };

  const sendEvent = (event, data) => {
    if (disconnected || res.destroyed || res.writableEnded) return false;

    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify({ requestId, ...data })}\n\n`);
      return true;
    } catch (error) {
      disconnected = true;
      log('SSE write failed:', error.message);
      return false;
    }
  };

  res.on('close', () => {
    if (!res.writableEnded) {
      disconnected = true;
      log('Client disconnected before completion.');
    }
  });
  res.on('error', (error) => {
    disconnected = true;
    log('Response stream error:', error.message);
  });

  heartbeat = setInterval(() => {
    if (!disconnected && !res.writableEnded) res.write(': heartbeat\n\n');
  }, 15_000);

  try {
    log('Request started.');
    const routing = selectSpecialists(
      request,
      authorizedAgents.map((agent) => agent.name)
    );
    const selectedAgents = authorizedAgents.filter((agent) => routing.agents.includes(agent.name));
    log('Orchestrator routed request.', `agents=${routing.agents.join(',')}`);
    sendEvent('capabilities', getPublicAccessState(accessState));
    sendEvent('status', {
      phase: 'dispatch',
      agents: routing.agents,
      routing
    });

    const results = await Promise.all(
      selectedAgents.map(async (agent) => {
        const agentStartedAt = Date.now();
        sendEvent('status', { phase: 'agent-started', agent: agent.name });

        try {
          const result = await agent.runner(request, req.sessionId, attachments);
          log(`${agent.name} finished.`, `status=${result.status} duration=${Date.now() - agentStartedAt}ms`);
          sendEvent('status', {
            phase: 'agent-completed',
            agent: agent.name,
            succeeded: result.status === 'completed'
          });
          sendEvent('agent-result', {
            agent: agent.name,
            status: result.status,
            answer: result.answer,
            error: result.error
          });
          return result;
        } catch (error) {
          log(`${agent.name} crashed.`, error.message);
          sendEvent('status', {
            phase: 'agent-completed',
            agent: agent.name,
            succeeded: false
          });
          return { name: agent.name, status: 'failed', error: error.message };
        }
      })
    );
    if (disconnected) return;

    let accessChanged = false;
    results.forEach((result) => {
      if (result.authorizationFailure && accessState.agents[result.name]?.available) {
        accessState.agents[result.name] = {
          name: result.name,
          available: false,
          reason: 'Authorization failed during agent execution.'
        };
        accessChanged = true;
      }
    });

    if (accessChanged) {
      accessState.checkedAt = Date.now();
      storeAccessState(req.sessionId, accessState);
      sendEvent('capabilities', getPublicAccessState(accessState));
    }

    log('Orchestrator started.');
    sendEvent('status', { phase: 'orchestrator-started' });
    const answer = await orchestratorWorker(request, results, req.sessionId, attachments);
    log('Orchestrator finished.', `answerLength=${answer.length}`);
    sendEvent('status', { phase: 'orchestrator-completed' });

    if (!sendEvent('final', { answer })) {
      log('Final event was not delivered.');
    } else {
      log('Final event delivered.');
    }
  } catch (error) {
    log('Request failed:', error.stack || error.message);
    sendEvent('error', { message: error.message });
  } finally {
    clearInterval(heartbeat);
    if (!res.writableEnded && !res.destroyed) res.end();
    cleanupAttachments();
    log('Request closed.');
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.get('*', (req, res) => {
  res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
