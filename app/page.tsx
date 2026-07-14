"use client";

import { useCallback, useMemo, useRef, useState } from "react";

const EXAMPLE_PROMPTS = [
  "A neon-lit space dodger where you pilot a ship through an asteroid field that speeds up over time",
  "A dungeon crawler where a knight collects keys while avoiding patrolling skeletons",
  "A platformer where a frog jumps between lily pads collecting fireflies before a heron catches it",
  "A tower-defense-lite game where you place turrets to stop waves of robots from reaching your base",
];

const ERROR_MARKER = "[[GENERATION_ERROR]]";

type Status = "idle" | "generating" | "done" | "error";

function extractHtml(raw: string): string {
  let html = raw.trim();
  // Defensive cleanup in case the model wraps output in a code fence anyway.
  html = html.replace(/^```(?:html)?\s*/i, "").replace(/```$/i, "");
  return html.trim();
}

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [rawOutput, setRawOutput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [view, setView] = useState<"preview" | "code">("preview");
  const abortRef = useRef<AbortController | null>(null);

  const html = useMemo(() => extractHtml(rawOutput.split(ERROR_MARKER)[0]), [
    rawOutput,
  ]);

  const isGenerating = status === "generating";

  const generate = useCallback(async () => {
    const trimmed = prompt.trim();
    if (!trimmed || isGenerating) return;

    setStatus("generating");
    setRawOutput("");
    setErrorMessage(null);
    setView("code");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: trimmed }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `Request failed (${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setRawOutput(accumulated);
      }

      if (accumulated.includes(ERROR_MARKER)) {
        const message = accumulated.split(ERROR_MARKER)[1]?.trim();
        setErrorMessage(message || "Generation failed.");
        setStatus("error");
      } else {
        setStatus("done");
        setView("preview");
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setStatus("idle");
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : "Something went wrong.");
      setStatus("error");
    } finally {
      abortRef.current = null;
    }
  }, [prompt, isGenerating]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const downloadHtml = useCallback(() => {
    if (!html) return;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "game.html";
    a.click();
    URL.revokeObjectURL(url);
  }, [html]);

  const openFullscreen = useCallback(() => {
    if (!html) return;
    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    }
  }, [html]);

  return (
    <main className="page">
      <header className="header">
        <h1>
          Game<span className="accent">Claude</span>
        </h1>
        <p className="subtitle">
          Describe a game. Claude writes the controls, graphics, and
          storyline — playable instantly, in your browser.
        </p>
      </header>

      <section className="composer">
        <textarea
          className="prompt-input"
          placeholder="Describe the game you want to play&hellip;"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={isGenerating}
          rows={3}
          maxLength={2000}
        />
        <div className="composer-row">
          <div className="examples">
            {EXAMPLE_PROMPTS.map((example) => (
              <button
                key={example}
                type="button"
                className="chip"
                disabled={isGenerating}
                onClick={() => setPrompt(example)}
              >
                {example.length > 46 ? example.slice(0, 46) + "…" : example}
              </button>
            ))}
          </div>
          {isGenerating ? (
            <button type="button" className="btn btn-stop" onClick={stop}>
              Stop
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={generate}
              disabled={!prompt.trim()}
            >
              Generate Game
            </button>
          )}
        </div>
      </section>

      {status !== "idle" && (
        <section className="result">
          <div className="result-toolbar">
            <div className="tabs">
              <button
                type="button"
                className={view === "preview" ? "tab tab-active" : "tab"}
                onClick={() => setView("preview")}
                disabled={isGenerating}
              >
                Preview
              </button>
              <button
                type="button"
                className={view === "code" ? "tab tab-active" : "tab"}
                onClick={() => setView("code")}
              >
                Code
              </button>
            </div>
            <div className="result-status">
              {isGenerating && (
                <span className="status-generating">
                  <span className="spinner" /> generating&hellip; (
                  {rawOutput.length.toLocaleString()} chars)
                </span>
              )}
              {status === "done" && (
                <span className="status-done">✓ ready</span>
              )}
              {status === "error" && (
                <span className="status-error">⚠ {errorMessage}</span>
              )}
            </div>
            <div className="result-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={openFullscreen}
                disabled={!html}
              >
                Fullscreen
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={downloadHtml}
                disabled={!html}
              >
                Download .html
              </button>
            </div>
          </div>

          <div className="result-body">
            {view === "preview" ? (
              html && !isGenerating ? (
                <iframe
                  className="game-frame"
                  title="Generated game"
                  srcDoc={html}
                  sandbox="allow-scripts allow-pointer-lock"
                />
              ) : (
                <div className="empty-preview">
                  {isGenerating
                    ? "Writing your game…"
                    : "Nothing generated yet."}
                </div>
              )
            ) : (
              <pre className="code-view">
                <code>{html || rawOutput}</code>
              </pre>
            )}
          </div>
        </section>
      )}

      <footer className="footer">
        Games run entirely in a sandboxed iframe in your browser. Nothing is
        saved server-side.
      </footer>
    </main>
  );
}
