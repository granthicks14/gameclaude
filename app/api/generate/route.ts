import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";
export const maxDuration = 300;

const MODEL = "claude-opus-4-8";
const MAX_PROMPT_LENGTH = 2000;

const SYSTEM_PROMPT = `You are a game engine that outputs a single, complete, self-contained HTML5 game.

Respond with ONLY the raw contents of one HTML file. No markdown code fences, no explanations, no text before or after the document. Your entire response must start with <!DOCTYPE html> and end with </html>.

Requirements for the HTML file:
- Everything inline in one file: <style> in <head>, all JavaScript in a <script> tag before </body>. No external resources, no CDNs, no network requests, no external fonts or images — draw all graphics with Canvas 2D primitives (shapes, gradients, paths, particles).
- Use a single <canvas> element rendered with the 2D context, sized responsively to fill its container (resize on window resize), with a dark, game-like background outside the canvas.
- Include a short title screen showing the game's title and a 2-4 sentence storyline/premise, plus a clear "press SPACE or click/tap to start" prompt.
- Implement real, working gameplay driven by requestAnimationFrame with delta-time based movement: player control via keyboard (arrow keys AND WASD), and where relevant also mouse or touch/tap input, with an on-canvas hint of the controls during play.
- Implement a real win/lose condition, a score or progress indicator (HUD) drawn on the canvas, a game-over/win screen, and a way to restart (press R or click) without reloading the page.
- Make the canvas focusable (tabindex) and auto-focus it, and re-focus it on click, so keyboard controls work immediately with no extra clicks.
- Keep the game logic self-contained, deterministic to start (no external randomness seeds needed beyond Math.random), and free of console errors.
- Favor a simple, clearly playable arcade-style game (e.g. dodge/collect/shoot/platform/puzzle mechanics) over an overly ambitious scope — it must actually work end-to-end, not just look like a game.
- Use readable, moderately-commented vanilla JavaScript. Do not use any external libraries or frameworks.

Build the game the user describes below, inventing reasonable specifics (mechanics, visuals, difficulty curve, win condition) where the prompt is vague.`;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response(
      JSON.stringify({
        error:
          "Server is missing ANTHROPIC_API_KEY. Set it in your environment (or Vercel project settings) and redeploy.",
      }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }

  let body: { prompt?: unknown };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body." }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return new Response(JSON.stringify({ error: "Missing prompt." }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return new Response(
      JSON.stringify({
        error: `Prompt is too long (max ${MAX_PROMPT_LENGTH} characters).`,
      }),
      { status: 400, headers: { "content-type": "application/json" } },
    );
  }

  const client = new Anthropic();

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const anthropicStream = client.messages.stream(
        {
          model: MODEL,
          max_tokens: 20000,
          system: SYSTEM_PROMPT,
          messages: [
            {
              role: "user",
              content: `Game idea: ${prompt}`,
            },
          ],
        },
        { signal: req.signal },
      );

      anthropicStream.on("text", (delta) => {
        controller.enqueue(encoder.encode(delta));
      });

      try {
        const finalMessage = await anthropicStream.finalMessage();

        if (finalMessage.stop_reason === "refusal") {
          controller.enqueue(
            encoder.encode(
              "\n\n[[GENERATION_ERROR]]Claude declined to generate this game. Try rephrasing your prompt.",
            ),
          );
        } else if (
          finalMessage.stop_reason === "max_tokens" &&
          !finalMessage.content.some(
            (b) => b.type === "text" && b.text.includes("</html>"),
          )
        ) {
          controller.enqueue(
            encoder.encode(
              "\n\n[[GENERATION_ERROR]]The game was too large to finish generating. Try a simpler prompt.",
            ),
          );
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          const message =
            err instanceof Error ? err.message : "Unknown generation error.";
          controller.enqueue(
            encoder.encode(`\n\n[[GENERATION_ERROR]]${message}`),
          );
        }
      } finally {
        controller.close();
      }
    },
    cancel() {
      // Client disconnected; the AbortSignal passed to the SDK call handles
      // aborting the upstream request.
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-content-type-options": "nosniff",
    },
  });
}
