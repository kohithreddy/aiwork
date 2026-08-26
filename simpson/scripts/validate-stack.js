const fs = require('node:fs');
const path = require('node:path');
const {
  AGENT_NAMES,
  PROHIBITED_MCP_IDENTIFIERS,
  getAgentMcpConfiguration,
  validateApprovedMcpConfiguration
} = require('../agent-config');

const root = path.resolve(__dirname, '..');
const failures = [];
const checks = [];

function parseVersion(value) {
  const match = String(value).match(/^(\d+)\.(\d+)\.(\d+)/);
  return match ? match.slice(1).map(Number) : null;
}

function isSupportedNode(version) {
  const parsed = parseVersion(version);
  if (!parsed) return false;
  const [major, minor] = parsed;
  return (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22;
}

function check(label, passed, detail) {
  (passed ? checks : failures).push(`${label}: ${detail}`);
}

const nodeVersion = process.versions.node;
check('Node.js', isSupportedNode(nodeVersion), `${nodeVersion} (requires ^20.19.0 or >=22.12.0)`);
check('npm launch', Boolean(process.env.npm_execpath), process.env.npm_execpath || 'run this check through npm');
check('lockfile', fs.existsSync(path.join(root, 'package-lock.json')), 'package-lock.json');

const dependencyManifests = ['package.json', 'package-lock.json']
  .map((file) => fs.readFileSync(path.join(root, file), 'utf8').toLowerCase());
const prohibitedDependency = PROHIBITED_MCP_IDENTIFIERS.find(
  (identifier) => dependencyManifests.some((manifest) => manifest.includes(identifier))
);
check(
  'MCP dependency policy',
  !prohibitedDependency,
  prohibitedDependency ? `prohibited dependency found: ${prohibitedDependency}` : 'no prohibited MCP dependencies'
);

let mcpPolicyError;
try {
  Object.values(AGENT_NAMES).forEach((agentName) => {
    const configuration = getAgentMcpConfiguration(agentName);
    validateApprovedMcpConfiguration(agentName, configuration);
  });
} catch (error) {
  mcpPolicyError = error;
}
check(
  'MCP server allowlist',
  !mcpPolicyError,
  mcpPolicyError?.message || 'only approved per-agent MCP configurations are enabled'
);

for (const dependency of ['@github/copilot-sdk', '@github/copilot', 'express']) {
  const packagePath = path.join(root, 'node_modules', ...dependency.split('/'), 'package.json');
  const installed = fs.existsSync(packagePath);
  check(dependency, installed, installed ? 'installed' : 'missing; run npm ci');
}

const copilotBinary = process.platform === 'win32'
  ? path.join(root, 'node_modules', '.bin', 'copilot.cmd')
  : path.join(root, 'node_modules', '.bin', 'copilot');
check('Copilot CLI runtime', fs.existsSync(copilotBinary), copilotBinary);

if (failures.length > 0) {
  console.error('Software stack validation failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exitCode = 1;
} else {
  console.log('Software stack validation passed.');
  checks.forEach((result) => console.log(`- ${result}`));
}

module.exports = { isSupportedNode, parseVersion };
