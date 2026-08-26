import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowUp,
  Bot,
  PartyPopper,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { runAgentTurn, type AgentBridgeEvent } from "./runtime/run-agent-turn.js";
import { OfficeView, type StageId, type StageStatus } from "./OfficeView.js";
import {
  DetailDrawer,
  type DetailPanelId,
  type TimelineItem,
} from "./DetailDrawer.js";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

const initialStages: Record<StageId, StageStatus> = {
  phase2: "idle",
  phase3: "idle",
  phase4: "idle",
  phase5: "idle",
  phase6: "idle",
};

export function App() {
  const [question, setQuestion] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [hasCompletedTurn, setHasCompletedTurn] = useState(false);
  const [sessionId] = useState(() => crypto.randomUUID());
  const [stages, setStages] = useState(initialStages);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string>();
  const [activePanel, setActivePanel] = useState<DetailPanelId | null>(null);
  const conversationBodyRef = useRef<HTMLDivElement>(null);
  const shouldFollowMessagesRef = useRef(true);

  useEffect(() => {
    const conversationBody = conversationBodyRef.current;
    if (conversationBody && shouldFollowMessagesRef.current) {
      conversationBody.scrollTop = conversationBody.scrollHeight;
    }
  }, [messages, isRunning]);

  const toggleDetailPanel = (panel: DetailPanelId) => {
    setActivePanel((current) => (current === panel ? null : panel));
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion || isRunning) {
      return;
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: trimmedQuestion,
    };
    const assistantMessageId = crypto.randomUUID();
    setQuestion("");

    setIsRunning(true);
    setHasCompletedTurn(false);
    setError(undefined);
    setTimeline([]);
    setActivePanel(null);
    setStages({
      phase2: "running",
      phase3: "idle",
      phase4: "idle",
      phase5: "idle",
      phase6: "queued",
    });
    setMessages((current) => [
      ...current,
      userMessage,
      { id: assistantMessageId, role: "assistant", text: "" },
    ]);
    addTimeline({
      id: crypto.randomUUID(),
      title: "Copilot CLI session started",
      detail: "GPT-5.6 Sol is processing the request in read-only mode.",
      time: currentTime(),
      tone: "active",
    });

    try {
      await runAgentTurn(trimmedQuestion, sessionId, (event) => {
        handleAgentEvent(event, assistantMessageId);
      });
      setHasCompletedTurn(true);
      setStages((current) => ({
        ...current,
        phase2: "complete",
        phase6: "complete",
      }));
    } catch (runError) {
      const message =
        runError instanceof Error ? runError.message : "The agent request failed.";
      setError(message);
      setMessages((current) =>
        current.map((messageItem) =>
          messageItem.id === assistantMessageId && !messageItem.text
            ? { ...messageItem, text: `I couldn't complete that request: ${message}` }
            : messageItem,
        ),
      );
      setStages((current) => ({
        ...current,
        phase2: "error",
        phase6: "error",
      }));
    } finally {
      setIsRunning(false);
    }
  };

  const handleAgentEvent = (event: AgentBridgeEvent, assistantMessageId: string) => {
    if (event.type === "delta") {
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantMessageId
            ? { ...message, text: message.text + event.content }
            : message,
        ),
      );
      return;
    }

    if (event.type === "activity") {
      addTimeline({
        id: crypto.randomUUID(),
        title: event.title,
        detail: event.detail,
        time: currentTime(),
        tone: "active",
      });
      return;
    }

    if (event.type === "done") {
      addTimeline({
        id: crypto.randomUUID(),
        title: "Agent response completed",
        detail: `Conversation session ${event.sessionId.slice(0, 8)} is ready for the next turn.`,
        time: currentTime(),
        tone: "success",
      });
    }
  };

  const addTimeline = (item: TimelineItem) => {
    setTimeline((current) => [...current, item]);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark funky" aria-hidden="true">
            <PartyPopper size={20} />
          </div>
          <div>
            <p className="eyebrow funky-eyebrow">AI agent crew</p>
            <h1 className="funky-title">Pop Agent</h1>
          </div>
        </div>
      </header>

      <main className="workspace">
        <section
          className="conversation-panel"
          aria-label="Pop Agent conversation"
        >
          <div className="panel-heading conversation-heading">
            <span className="read-only-badge">
              <ShieldCheck size={14} />
              Read only
            </span>
          </div>

          <div
            className="conversation-body"
            ref={conversationBodyRef}
            onScroll={(event) => {
              const element = event.currentTarget;
              shouldFollowMessagesRef.current =
                element.scrollHeight - element.scrollTop - element.clientHeight < 80;
            }}
          >
            {messages.length > 0 && (
              <div className="message-list" aria-live="polite">
                {messages.map((message) => (
                  <article className={`message ${message.role}`} key={message.id}>
                    <div className="message-avatar" aria-hidden="true">
                      {message.role === "user" ? (
                        <UserRound size={16} />
                      ) : (
                        <Bot size={16} />
                      )}
                    </div>
                    <div>
                      <span className="message-role">
                        {message.role === "user" ? "You" : "Pop Agent"}
                      </span>
                      {message.role === "assistant" && !message.text && isRunning ? (
                        <div className="thinking-row">
                          <span />
                          <span />
                          <span />
                          Thinking
                        </div>
                      ) : (
                        <p>{message.text}</p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <form className="composer" onSubmit={submit}>
            <label htmlFor="investigation-question" className="sr-only">
              Message Pop Agent
            </label>
            <textarea
              id="investigation-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submit();
                }
              }}
              placeholder="Message Pop Agent..."
              rows={3}
              disabled={isRunning}
            />
            <div className="composer-footer">
              <span>Enter to run | Shift + Enter for a new line</span>
              <button
                className="send-button"
                type="submit"
                disabled={!question.trim() || isRunning}
                aria-label="Send message"
              >
                <ArrowUp size={18} />
              </button>
            </div>
          </form>
        </section>

        <section
          className="investigation-panel"
          aria-labelledby="pipeline-title"
        >
          <div className="investigation-scroll">
            <div className="panel-heading pipeline-heading">
              <div>
                <p className="eyebrow">Live orchestration</p>
                <h2 id="pipeline-title">Agent workspace</h2>
              </div>

              <div className="detail-tabs" role="tablist" aria-label="Investigation details">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePanel === "activity"}
                  aria-expanded={activePanel === "activity"}
                  className={`detail-tab ${activePanel === "activity" ? "active" : ""}`}
                  onClick={() => toggleDetailPanel("activity")}
                >
                  <Activity size={14} />
                  Activity
                  {timeline.length > 0 && (
                    <span className="detail-tab-count">{timeline.length}</span>
                  )}
                </button>
              </div>

              <div className="run-state" aria-live="polite">
                <span className={isRunning ? "pulse-dot" : "steady-dot"} />
                {isRunning ? "Agent running" : hasCompletedTurn ? "Completed" : "Ready"}
              </div>
            </div>

            <OfficeView stages={stages} />

            <DetailDrawer
              panel={activePanel}
              onClose={() => setActivePanel(null)}
              timeline={timeline}
              evidence={[]}
              verdict={undefined}
              error={error}
            />
          </div>
        </section>
      </main>
    </div>
  );
}

function currentTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
