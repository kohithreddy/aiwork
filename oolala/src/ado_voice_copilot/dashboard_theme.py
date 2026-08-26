from __future__ import annotations

from collections.abc import Callable
from typing import Any, Protocol


class _MarkdownRenderer(Protocol):
    markdown: Callable[..., object]


THEME_CSS = """
<style>
/* LOGZI_REACTOR_DECK
THESIS: A focused investigation cockpit replaces the flat dashboard stack; the
existing ASK LOGZI identity remains the visual anchor.
OWN-WORLD: Deep navy gridwork, cyan reactor light, amber routing signals, clipped
telemetry panels, and compact specialist modules.
STORY: Confirm local safeguards, choose evidence, ask Logzi, then read the active
sort-and-analysis array as the final operational layer.
FIRST VIEWPORT: ASK LOGZI stays high left while an oversized reactor owns the
right-middle; context and conversation continue beneath it.
FORM: Asymmetric mission cockpit; user-directed reference composition.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish
review, the verdict, and DESIGN.md.
*/

:root {
  --logzi-ink:#02070d;
  --logzi-navy:#07111f;
  --logzi-panel:#0b1728;
  --logzi-panel-strong:#0d1b2e;
  --logzi-line:rgba(91, 147, 181, .28);
  --logzi-cyan:#22d3ee;
  --logzi-cyan-bright:#a5f3fc;
  --logzi-amber:#f59e0b;
  --logzi-green:#4ade80;
}

.stApp {
  background:
    radial-gradient(circle at 78% 19%, rgba(8, 145, 178, .12), transparent 25rem),
    linear-gradient(135deg, #02070d 0%, #07101d 58%, #091326 100%) !important;
}

.stApp::before {
  background-image:
    linear-gradient(rgba(68, 122, 153, .08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(68, 122, 153, .08) 1px, transparent 1px) !important;
  background-size:44px 44px !important;
  opacity:.58 !important;
}

.block-container {
  width:min(100%, 1780px) !important;
  max-width:1780px !important;
  padding:2rem clamp(1rem, 2.8vw, 3.5rem) 5rem !important;
}

.hero {
  min-height:520px !important;
  grid-template-columns:minmax(0, .95fr) minmax(340px, 1.05fr) !important;
  grid-template-rows:minmax(330px, auto) auto !important;
  align-items:start !important;
  gap:.5rem 2rem !important;
  margin:0 0 1rem !important;
  padding:clamp(2rem, 4vw, 4.2rem) clamp(1.4rem, 3.8vw, 4.5rem) !important;
  border:1px solid rgba(64, 153, 196, .3) !important;
  border-radius:2px !important;
  background:
    linear-gradient(90deg, rgba(5, 29, 48, .96), rgba(7, 22, 43, .86) 54%, rgba(9, 18, 38, .94)),
    radial-gradient(circle at 78% 52%, rgba(34, 211, 238, .16), transparent 25%) !important;
  box-shadow:
    0 28px 65px -45px rgba(0, 0, 0, .95),
    inset 0 0 70px rgba(34, 211, 238, .045) !important;
  clip-path:polygon(0 0, 96% 0, 100% 10%, 100% 100%, 4% 100%, 0 88%) !important;
}

.hero::before {
  content:"" !important;
  position:absolute !important;
  inset:0 !important;
  pointer-events:none !important;
  background:
    linear-gradient(90deg, transparent 49.9%, rgba(92, 169, 207, .08) 50%, transparent 50.1%),
    linear-gradient(transparent 49.9%, rgba(92, 169, 207, .06) 50%, transparent 50.1%) !important;
  background-size:70px 70px !important;
  mask-image:linear-gradient(to right, rgba(0,0,0,.3), #000 64%, rgba(0,0,0,.65)) !important;
}

.hero::after {
  opacity:.7 !important;
}

.hero-copy {
  align-self:start !important;
  padding-top:.15rem !important;
}

.hero-eyebrow {
  display:none !important;
}

.hero h1 {
  max-width:8ch !important;
  margin:0 !important;
  color:#f5fbff !important;
  font-size:clamp(3rem, 5.2vw, 5.4rem) !important;
  font-weight:850 !important;
  letter-spacing:-.045em !important;
  line-height:.94 !important;
  text-shadow:0 0 30px rgba(34, 211, 238, .18) !important;
}

.hero p {
  max-width:38rem !important;
  margin:1.65rem 0 0 !important;
  color:#a9bfd0 !important;
  font-size:clamp(.95rem, 1.1vw, 1.12rem) !important;
  line-height:1.65 !important;
}

.system-status {
  max-width:36rem !important;
  flex-wrap:wrap !important;
  gap:.55rem 1rem !important;
  margin-top:1.3rem !important;
  color:#9db5c7 !important;
  font-size:.68rem !important;
}

.system-status span {
  display:inline-flex !important;
  align-items:center !important;
  min-height:1.55rem !important;
}

.core-stage {
  align-self:center !important;
  min-height:330px !important;
  margin:-1.4rem 0 -1.7rem !important;
}

.core-orbit {
  width:clamp(250px, 25vw, 370px) !important;
  height:clamp(250px, 25vw, 370px) !important;
  border-color:rgba(34, 211, 238, .3) !important;
  box-shadow:
    0 0 48px rgba(34, 211, 238, .14),
    inset 0 0 55px rgba(34, 211, 238, .08) !important;
}

.core-orbit::before {
  inset:10% !important;
  border-width:1px !important;
  border-color:rgba(34, 211, 238, .48) !important;
}

.core-orbit::after {
  inset:22% !important;
  border-color:rgba(129, 230, 217, .58) !important;
  box-shadow:
    0 0 34px rgba(34, 211, 238, .22),
    inset 0 0 34px rgba(34, 211, 238, .13) !important;
}

.core-markers {
  inset:-8% !important;
  border-width:2px !important;
  filter:drop-shadow(0 0 12px rgba(34, 211, 238, .18)) !important;
}

.core-reactor {
  width:39% !important;
  height:39% !important;
  font-size:clamp(.7rem, 1vw, .9rem) !important;
  line-height:1.25 !important;
  background:
    radial-gradient(circle, #eaffff 0 2%, #5eead4 5%, #07869d 19%, #063646 46%, #020a10 73%) !important;
  box-shadow:
    0 0 16px rgba(236, 254, 255, .9),
    0 0 48px rgba(34, 211, 238, .85),
    0 0 110px rgba(8, 145, 178, .52),
    inset 0 0 34px rgba(94, 234, 212, .38) !important;
}

.assembly-card b {
  display:none !important;
}

[data-testid="stExpander"] {
  overflow:hidden !important;
  border:1px solid var(--logzi-line) !important;
  border-radius:2px !important;
  background:rgba(5, 13, 24, .88) !important;
  box-shadow:0 20px 45px -38px rgba(0, 0, 0, .9) !important;
}

[data-testid="stExpander"] details > summary {
  min-height:3rem !important;
  padding:.35rem 1rem !important;
  background:linear-gradient(90deg, rgba(13, 28, 47, .98), rgba(10, 21, 37, .82)) !important;
}

[data-testid="stExpanderDetails"] {
  padding:1.1rem 1.2rem 1.25rem !important;
  background:
    linear-gradient(rgba(72, 132, 164, .035) 1px, transparent 1px),
    linear-gradient(90deg, rgba(72, 132, 164, .035) 1px, transparent 1px),
    rgba(3, 10, 18, .82) !important;
  background-size:44px 44px !important;
}

[data-testid="stExpanderDetails"] [data-testid="stHorizontalBlock"] {
  align-items:flex-start !important;
  gap:1.25rem !important;
}

[data-testid="stExpanderDetails"] [data-testid="stHorizontalBlock"] > div {
  min-width:0 !important;
}

[data-baseweb="input"] > div,
[data-baseweb="textarea"] > div,
[data-testid="stChatInput"] {
  border-radius:3px !important;
  background:rgba(11, 23, 40, .94) !important;
}

.stButton > button {
  min-height:2.75rem !important;
  border-radius:3px !important;
  border-color:rgba(34, 211, 238, .65) !important;
  background:rgba(5, 14, 25, .92) !important;
  box-shadow:none !important;
}

.stButton > button:hover {
  border-color:var(--logzi-cyan) !important;
  background:rgba(8, 32, 48, .96) !important;
  box-shadow:0 10px 28px -18px rgba(34, 211, 238, .55) !important;
}

[data-testid="stChatMessage"] {
  border-radius:3px !important;
  border-color:rgba(75, 125, 158, .32) !important;
  background:rgba(11, 23, 40, .9) !important;
}

[data-testid="stChatInput"] {
  min-height:4rem !important;
  border-color:rgba(34, 211, 238, .36) !important;
  box-shadow:0 20px 44px -36px rgba(34, 211, 238, .5) !important;
}

.logzi-analysis-deck {
  position:relative;
  isolation:isolate;
  grid-column:1 / -1;
  margin:0;
  padding:1rem;
  overflow:hidden;
  border:1px solid rgba(69, 132, 166, .34);
  background:
    linear-gradient(90deg, rgba(7, 22, 36, .98), rgba(9, 18, 33, .98)),
    var(--logzi-navy);
  clip-path:polygon(0 0, 98.5% 0, 100% 20%, 100% 100%, 1.5% 100%, 0 80%);
}

.logzi-analysis-deck::before {
  content:"";
  position:absolute;
  inset:0;
  z-index:-1;
  background:
    radial-gradient(circle at 8% 35%, rgba(34, 211, 238, .12), transparent 16rem),
    linear-gradient(90deg, transparent, rgba(34, 211, 238, .05), transparent);
}

.logzi-analysis-header {
  display:flex;
  align-items:end;
  justify-content:space-between;
  gap:1rem;
  padding:.15rem .25rem .85rem;
}

.logzi-analysis-header strong {
  display:block;
  color:#eefaff;
  font-size:.95rem;
  letter-spacing:.01em;
}

.logzi-analysis-header span,
.logzi-analysis-state {
  color:#84a9bd;
  font:700 .63rem/1.3 Consolas, monospace;
  letter-spacing:.13em;
  text-transform:uppercase;
}

.logzi-analysis-grid {
  display:grid;
  grid-template-columns:repeat(4, minmax(0, 1fr));
  gap:.65rem;
}

.logzi-analysis-module {
  position:relative;
  min-height:88px;
  padding:.75rem .8rem .7rem 3.45rem;
  border:1px solid rgba(79, 133, 163, .29);
  background:rgba(5, 14, 25, .9);
  clip-path:polygon(0 0, 92% 0, 100% 24%, 100% 100%, 0 100%);
}

.logzi-analysis-module.is-primary {
  border-color:rgba(45, 212, 191, .68);
  background:linear-gradient(145deg, rgba(8, 45, 55, .92), rgba(5, 18, 30, .94));
  box-shadow:inset 0 0 28px rgba(34, 211, 238, .08);
}

.logzi-analysis-icon {
  position:absolute;
  top:.82rem;
  left:.8rem;
  display:grid;
  width:2rem;
  height:2rem;
  place-items:center;
  border:1px solid rgba(34, 211, 238, .48);
  color:var(--logzi-cyan-bright);
  background:rgba(4, 25, 36, .9);
}

.logzi-analysis-icon svg {
  width:1.05rem;
  height:1.05rem;
  fill:none;
  stroke:currentColor;
  stroke-linecap:round;
  stroke-linejoin:round;
  stroke-width:1.7;
}

.logzi-analysis-module b {
  display:block;
  overflow:hidden;
  color:#dff7ff;
  font-size:.76rem;
  letter-spacing:.035em;
  text-overflow:ellipsis;
  white-space:nowrap;
}

.logzi-analysis-module p {
  margin:.26rem 0 .6rem;
  overflow:hidden;
  color:#7898aa;
  font-size:.68rem;
  text-overflow:ellipsis;
  white-space:nowrap;
}

.logzi-analysis-state {
  display:flex;
  align-items:center;
  gap:.4rem;
  color:#7fd5c8;
}

.logzi-analysis-state::before {
  content:"";
  width:.38rem;
  height:.38rem;
  border-radius:50%;
  background:var(--logzi-green);
  box-shadow:0 0 8px rgba(74, 222, 128, .75);
}

@media (max-width:1000px) {
  .hero {
    min-height:500px !important;
    grid-template-columns:minmax(0, 1fr) minmax(280px, .8fr) !important;
    grid-template-rows:minmax(310px, auto) auto !important;
  }
  .core-orbit {
    width:clamp(230px, 31vw, 310px) !important;
    height:clamp(230px, 31vw, 310px) !important;
  }
  [data-testid="stExpanderDetails"] [data-testid="stHorizontalBlock"] {
    flex-wrap:wrap !important;
  }
  [data-testid="stExpanderDetails"] [data-testid="stHorizontalBlock"] > div {
    flex:1 1 320px !important;
  }
  .logzi-analysis-grid {
    grid-template-columns:repeat(2, minmax(0, 1fr));
  }
}

@media (max-width:700px) {
  .block-container {
    padding:1rem .75rem 3rem !important;
  }
  .hero {
    min-height:auto !important;
    grid-template-columns:1fr !important;
    grid-template-rows:auto !important;
    padding:2rem 1.25rem 1.6rem !important;
    clip-path:polygon(0 0, 94% 0, 100% 5%, 100% 100%, 4% 100%, 0 94%) !important;
  }
  .hero h1 {
    max-width:none !important;
    font-size:clamp(2.7rem, 15vw, 4rem) !important;
  }
  .hero p {
    margin-top:1rem !important;
  }
  .core-stage {
    min-height:280px !important;
    margin:.2rem 0 -.2rem !important;
  }
  .core-orbit {
    width:min(74vw, 280px) !important;
    height:min(74vw, 280px) !important;
  }
  .system-status {
    display:grid !important;
    gap:.3rem !important;
  }
  .logzi-analysis-header {
    align-items:start;
    flex-direction:column;
  }
  .logzi-analysis-grid {
    grid-template-columns:1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero::after,
  .core-orbit,
  .core-orbit::before,
  .core-reactor {
    animation:none !important;
  }
}
</style>
"""


ANALYSIS_DECK_HTML = """
<section class="logzi-analysis-deck" aria-label="Sort and analysis specialists">
  <header class="logzi-analysis-header">
    <strong>Sort + analysis array</strong>
    <span>Local deterministic routing · 4 specialists ready</span>
  </header>
  <div class="logzi-analysis-grid">
    <article class="logzi-analysis-module is-primary">
      <span class="logzi-analysis-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>
      </span>
      <b>Log Analysis</b>
      <p>Cluster failures and repeated signals</p>
      <span class="logzi-analysis-state">Ready</span>
    </article>
    <article class="logzi-analysis-module">
      <span class="logzi-analysis-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M5 18V8l7-4 7 4v10M8 18v-6h8v6M3 20h18"/></svg>
      </span>
      <b>Azure DevOps</b>
      <p>Correlate pipeline and service context</p>
      <span class="logzi-analysis-state">Ready</span>
    </article>
    <article class="logzi-analysis-module">
      <span class="logzi-analysis-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4M11 8v6M8 11h6"/></svg>
      </span>
      <b>Root Cause</b>
      <p>Rank evidence-backed hypotheses</p>
      <span class="logzi-analysis-state">Ready</span>
    </article>
    <article class="logzi-analysis-module">
      <span class="logzi-analysis-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M5 5h14v14H5zM8 9l3 3-3 3M13 15h3"/></svg>
      </span>
      <b>Kusto Query</b>
      <p>Shape validation and deep-dive queries</p>
      <span class="logzi-analysis-state">Ready</span>
    </article>
  </div>
</section>
"""


def _add_analysis_deck(hero_html: str) -> str:
    head, separator, tail = hero_html.rpartition("</div>")
    if not separator:
        return hero_html
    return f"{head}{ANALYSIS_DECK_HTML}{separator}{tail}"


def install_dashboard_theme(renderer: _MarkdownRenderer) -> Callable[[], None]:
    original_markdown = renderer.markdown

    def themed_markdown(body: Any, *args: Any, **kwargs: Any) -> object:
        if isinstance(body, str):
            if "<style>" in body and ".hero {" in body and ".stApp {" in body:
                body = f"{body}\n{THEME_CSS}"
            elif 'class="hero"' in body and "ASK LOGZI" in body:
                body = _add_analysis_deck(body)
        return original_markdown(body, *args, **kwargs)

    renderer.markdown = themed_markdown

    def restore() -> None:
        renderer.markdown = original_markdown

    return restore
