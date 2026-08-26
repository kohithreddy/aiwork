import { execFileSync } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {
  CopilotAcpBridge,
  type CopilotCommand,
} from "./src/server/copilot-acp-bridge.js";

export default defineConfig({
  plugins: [react(), copilotBridge()],
  build: {
    target: "es2022",
    sourcemap: true,
  },
});

const copilotCommand = resolveCopilotCommand();
const agentBridge = new CopilotAcpBridge(copilotCommand, process.cwd());

function copilotBridge() {
  return {
    name: "copilot-cli-bridge",
    configureServer(server: {
      middlewares: {
        use: (
          route: string,
          handler: (request: IncomingMessage, response: ServerResponse) => void,
        ) => void;
      };
    }) {
      server.middlewares.use("/api/agent", (request, response) => {
        void handleAgentRequest(request, response);
      });
    },
  };
}

async function handleAgentRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "POST") {
    response.statusCode = 405;
    response.end("Method not allowed.");
    return;
  }

  try {
    const body = await readJsonBody(request);
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    if (!prompt || prompt.length > 20_000 || !isUuid(sessionId)) {
      response.statusCode = 400;
      response.end("A valid prompt and session ID are required.");
      return;
    }

    response.statusCode = 200;
    response.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.flushHeaders();

    await agentBridge.prompt(prompt, sessionId, (event) => {
      writeEvent(response, event);
    });
    response.end();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Agent bridge failed.";
    if (response.headersSent) {
      writeEvent(response, { type: "error", message });
      response.end();
    } else {
      response.statusCode = 500;
      response.end(message);
    }
  }
}

function writeEvent(response: ServerResponse, event: object): void {
  if (!response.writableEnded) {
    response.write(`${JSON.stringify(event)}\n`);
  }
}

async function readJsonBody(
  request: IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 64 * 1024) {
      throw new Error("Request body is too large.");
    }
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function resolveCopilotCommand(): CopilotCommand {
  const output = execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      [
        "$wrapper = (Get-Command copilot -ErrorAction Stop).Source",
        "$wrapperDir = Split-Path $wrapper",
        "$oldPath = $env:PATH",
        "$env:PATH = ($env:PATH -split ';' | Where-Object { $_ -ne $wrapperDir }) -join ';'",
        "(Get-Command copilot -ErrorAction Stop).Source",
        "$env:PATH = $oldPath",
      ].join("; "),
    ],
    { encoding: "utf8", windowsHide: true },
  ).trim();

  if (output.toLowerCase().endsWith(".exe")) {
    return { command: output, argsPrefix: [] };
  }

  return {
    command: "powershell.exe",
    argsPrefix: [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      output,
    ],
  };
}
