import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { Readable, Writable } from "node:stream";
import * as acp from "@agentclientprotocol/sdk";

export type CopilotBridgeEvent =
  | { type: "delta"; content: string }
  | { type: "activity"; title: string; detail: string }
  | { type: "done"; sessionId: string };

export interface CopilotCommand {
  command: string;
  argsPrefix: string[];
}

export class CopilotAcpBridge {
  private child: ChildProcessWithoutNullStreams | undefined;
  private connection: acp.ClientConnection | undefined;
  private startPromise: Promise<void> | undefined;
  private readonly sessions = new Map<string, acp.ActiveSession>();
  private readonly busySessions = new Set<string>();

  constructor(
    private readonly copilot: CopilotCommand,
    private readonly cwd: string,
  ) {}

  async prompt(
    prompt: string,
    clientSessionId: string,
    onEvent: (event: CopilotBridgeEvent) => void,
  ): Promise<void> {
    await this.ensureStarted();
    if (this.busySessions.has(clientSessionId)) {
      throw new Error("This conversation is already processing a request.");
    }

    const session = await this.getSession(clientSessionId);
    this.busySessions.add(clientSessionId);

    try {
      const promptResult = session.prompt(prompt);
      for (;;) {
        const message = await session.nextUpdate();
        if (message.kind === "stop") {
          await promptResult;
          onEvent({ type: "done", sessionId: clientSessionId });
          return;
        }
        emitSessionUpdate(message.update, onEvent);
      }
    } finally {
      this.busySessions.delete(clientSessionId);
    }
  }

  private async ensureStarted(): Promise<void> {
    if (this.connection && !this.connection.signal.aborted) {
      return;
    }
    this.startPromise ??= this.start();
    try {
      await this.startPromise;
    } finally {
      this.startPromise = undefined;
    }
  }

  private async start(): Promise<void> {
    const child = spawn(
      this.copilot.command,
      [
        ...this.copilot.argsPrefix,
        "--acp",
        "--model",
        "gpt-5.6-sol",
        "--effort",
        "minimal",
        "--no-auto-update",
        "--no-custom-instructions",
        "--no-remote",
        "--no-remote-export",
        "--disable-builtin-mcps",
        "--disable-mcp-server",
        "azure-mcp",
      ],
      {
        cwd: this.cwd,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    this.child = child;

    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    const app = acp
      .client({ name: "pop-agent-web" })
      .onRequest(acp.methods.client.session.requestPermission, () => ({
        outcome: { outcome: "cancelled" },
      }));
    const stream = acp.ndJsonStream(
      Writable.toWeb(child.stdin),
      Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
    );
    const connection = app.connect(stream);
    this.connection = connection;

    child.once("close", (code) => {
      this.reset();
      if (code && code !== 0) {
        console.error(
          stderr.trim() || `Copilot ACP process exited with code ${code}.`,
        );
      }
    });

    try {
      await connection.agent.request(acp.methods.agent.initialize, {
        protocolVersion: acp.PROTOCOL_VERSION,
        clientCapabilities: {
          fs: { readTextFile: false, writeTextFile: false },
          terminal: false,
        },
        clientInfo: {
          name: "Pop Agent",
          version: "0.1.0",
        },
      });
    } catch (error) {
      this.reset();
      child.kill();
      throw new Error(
        stderr.trim() ||
          (error instanceof Error ? error.message : "Copilot ACP initialization failed."),
      );
    }
  }

  private async getSession(clientSessionId: string): Promise<acp.ActiveSession> {
    const existing = this.sessions.get(clientSessionId);
    if (existing) {
      return existing;
    }
    if (!this.connection) {
      throw new Error("Copilot ACP connection is unavailable.");
    }

    const session = await this.connection.agent.buildSession(this.cwd).start();
    this.sessions.set(clientSessionId, session);
    return session;
  }

  private reset(): void {
    for (const session of this.sessions.values()) {
      session.dispose();
    }
    this.sessions.clear();
    this.busySessions.clear();
    this.connection?.close();
    this.connection = undefined;
    this.child = undefined;
  }
}

function emitSessionUpdate(
  update: acp.SessionUpdate,
  onEvent: (event: CopilotBridgeEvent) => void,
): void {
  if (
    update.sessionUpdate === "agent_message_chunk" &&
    update.content.type === "text"
  ) {
    onEvent({ type: "delta", content: update.content.text });
    return;
  }

  if (update.sessionUpdate === "tool_call") {
    onEvent({
      type: "activity",
      title: update.title,
      detail: `Tool status: ${update.status}`,
    });
    return;
  }

  if (update.sessionUpdate === "tool_call_update") {
    onEvent({
      type: "activity",
      title: "Tool updated",
      detail: `Tool status: ${update.status ?? "in progress"}`,
    });
  }
}
