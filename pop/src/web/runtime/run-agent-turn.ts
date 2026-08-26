export type AgentBridgeEvent =
  | { type: "delta"; content: string }
  | { type: "activity"; title: string; detail: string }
  | { type: "done"; sessionId: string }
  | { type: "error"; message: string };

export async function runAgentTurn(
  prompt: string,
  sessionId: string,
  onEvent: (event: AgentBridgeEvent) => void,
): Promise<void> {
  const response = await fetch("/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, sessionId }),
  });

  if (!response.ok || !response.body) {
    throw new Error(
      response.ok ? "The agent returned an empty response." : await response.text(),
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      emitLine(line, onEvent);
    }

    if (done) {
      if (buffer.trim()) {
        emitLine(buffer, onEvent);
      }
      break;
    }
  }
}

function emitLine(
  line: string,
  onEvent: (event: AgentBridgeEvent) => void,
): void {
  if (!line.trim()) {
    return;
  }

  const event = JSON.parse(line) as AgentBridgeEvent;
  onEvent(event);
  if (event.type === "error") {
    throw new Error(event.message);
  }
}
