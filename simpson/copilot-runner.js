const { createHash } = require('node:crypto');
const path = require('node:path');
const {
  CopilotClient,
  approveAll
} = require('@github/copilot-sdk');
const { agentHooks } = require('./agent-hooks');
const {
  getAgentDefinition,
  validateApprovedMcpConfiguration
} = require('./agent-config');

const COPILOT_TIMEOUT_MS = Number(process.env.COPILOT_TIMEOUT_MS) || 5 * 60 * 1000;
const SESSION_IDLE_TIMEOUT_SECONDS = Number(process.env.COPILOT_SESSION_IDLE_SECONDS) || 60 * 60;
const agentQueues = new Map();
const agentSessions = new Map();
const knownSessionIds = new Set();

const client = new CopilotClient({
  mode: 'copilot-cli',
  workingDirectory: __dirname,
  sessionIdleTimeoutSeconds: SESSION_IDLE_TIMEOUT_SECONDS,
  logLevel: process.env.COPILOT_LOG_LEVEL || 'error',
  useLoggedInUser: true
});

let clientStartPromise;

function getAgentSessionId(agent, sessionScope = 'server') {
  const environmentKey = `COPILOT_SESSION_${agent.replaceAll(/[^a-z0-9]/gi, '_').toUpperCase()}`;
  if (process.env[environmentKey]) return process.env[environmentKey];

  const hex = createHash('sha256')
    .update(`ado-css-multiagentorchestrator:${path.resolve(__dirname)}:${sessionScope}:${agent}`)
    .digest('hex')
    .slice(0, 32)
    .split('');

  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);

  return [
    hex.slice(0, 8).join(''),
    hex.slice(8, 12).join(''),
    hex.slice(12, 16).join(''),
    hex.slice(16, 20).join(''),
    hex.slice(20, 32).join('')
  ].join('-');
}

async function ensureClient() {
  if (!clientStartPromise) {
    clientStartPromise = (async () => {
      await client.start();
      const sessions = await client.listSessions();
      sessions.forEach((session) => knownSessionIds.add(session.sessionId));
      return client;
    })().catch((error) => {
      clientStartPromise = null;
      throw error;
    });
  }

  return clientStartPromise;
}

function createPermissionHandler(state, hookContext = {}) {
  return async (request, invocation) => {
    const hooked = await agentHooks.run('permission:before', {
      ...hookContext,
      request,
      invocation,
      readOnly: state.readOnly,
      decision: undefined
    });

    const allowed = request.kind === 'read' ||
      (request.kind === 'mcp' && request.readOnly === true);
    if (state.readOnly && !allowed) {
      return {
        kind: 'reject',
        feedback: 'The access validation probe permits only read-only MCP operations.'
      };
    }

    return hooked.decision || approveAll(request, invocation);
  };
}

async function createOrResumeAgentSession(agent, sessionScope) {
  await ensureClient();

  const key = `${sessionScope}:${agent}`;
  const existing = agentSessions.get(key);
  if (existing) return existing;

  const state = { readOnly: false };
  const sessionId = getAgentSessionId(agent, sessionScope);
  const agentDefinition = getAgentDefinition(agent);
  validateApprovedMcpConfiguration(agent, agentDefinition.mcpServers);
  const config = {
    agent,
    customAgents: [agentDefinition],
    mcpServers: agentDefinition.mcpServers,
    workingDirectory: __dirname,
    // Security boundary: load only MCP servers explicitly allowlisted in
    // agent-config.js. Never inherit a customer ADO server from user or
    // workspace configuration.
    enableConfigDiscovery: false,
    onPermissionRequest: createPermissionHandler(state, { agent, sessionScope }),
    remoteSession: 'off',
    streaming: false
  };

  let session;
  let resumed = false;
  if (knownSessionIds.has(sessionId)) {
    try {
      session = await client.resumeSession(sessionId, config);
      resumed = true;
    } catch {
      knownSessionIds.delete(sessionId);
    }
  }

  if (!session) {
    session = await client.createSession({ sessionId, ...config });
    knownSessionIds.add(sessionId);
  }

  const entry = { session, state };
  agentSessions.set(key, entry);
  await agentHooks.run(resumed ? 'session:resumed' : 'session:created', {
    agent,
    sessionScope,
    sessionId
  });
  return entry;
}

async function executeCopilotAgent(agent, prompt, sessionScope, options) {
  let context = {
    agent,
    prompt,
    sessionScope,
    options: { ...options }
  };
  let entry;

  try {
    context = await agentHooks.run('agent:before', context);
    entry = await createOrResumeAgentSession(context.agent, context.sessionScope);
    entry.state.readOnly = Boolean(context.options.readOnly);
    context = await agentHooks.run('model:before', context);
    const result = await entry.session.sendAndWait(
      { prompt: context.prompt, attachments: context.options.attachments },
      COPILOT_TIMEOUT_MS
    );
    context = await agentHooks.run('model:after', {
      ...context,
      result,
      answer: result?.data?.content?.trim()
    });

    if (!context.answer) {
      throw new Error(`${context.agent} returned an empty response.`);
    }

    context = await agentHooks.run('agent:after', context);
    return context.answer;
  } catch (error) {
    await agentHooks.notify('agent:error', { ...context, error });
    throw new Error(`${context.agent} failed: ${error.message}`);
  } finally {
    if (entry) entry.state.readOnly = false;
  }
}

function runCopilotAgent(agent, prompt, sessionScope = 'server', options = {}) {
  const queueKey = `${sessionScope}:${agent}`;
  const previous = agentQueues.get(queueKey) || Promise.resolve();
  const current = previous
    .catch(() => undefined)
    .then(() => executeCopilotAgent(agent, prompt, sessionScope, options));

  agentQueues.set(queueKey, current);
  const release = () => {
    if (agentQueues.get(queueKey) === current) agentQueues.delete(queueKey);
  };
  current.then(release, release);

  return current;
}

async function getCopilotAuthStatus() {
  await ensureClient();
  return client.getAuthStatus();
}

async function getAgentMcpServers(agent, sessionScope = 'server') {
  const entry = await createOrResumeAgentSession(agent, sessionScope);
  return entry.session.rpc.mcp.list();
}

async function deleteAgentSessionScope(sessionScope) {
  const prefix = `${sessionScope}:`;
  const entries = [...agentSessions.entries()]
    .filter(([key]) => key.startsWith(prefix));

  const queued = [...agentQueues.entries()]
    .filter(([key]) => key.startsWith(prefix))
    .map(([, promise]) => promise.catch(() => undefined));
  await Promise.allSettled(queued);

  if (entries.length > 0) await ensureClient();
  await Promise.allSettled(entries.map(async ([key, entry]) => {
    const sessionId = entry.session.sessionId || getAgentSessionId(key.slice(prefix.length), sessionScope);
    try {
      await client.deleteSession(sessionId);
    } finally {
      agentSessions.delete(key);
      agentQueues.delete(key);
      knownSessionIds.delete(sessionId);
    }
  }));
}

module.exports = {
  agentHooks,
  createPermissionHandler,
  deleteAgentSessionScope,
  getAgentMcpServers,
  getAgentSessionId,
  getCopilotAuthStatus,
  runCopilotAgent
};
