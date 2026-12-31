import { json } from "node:stream/consumers";

import { listen } from "./own-servers";

// A stand-in for the AI service, for our own tests (#590). It runs on this computer and costs nothing. Like the real one
// it only chooses ids: here always the car's history, the newest earlier question, and no fact. Every word that a person
// reads still comes from the real API.
export async function startAi() {
  /** The text of each request, oldest first. */
  const asked: string[] = [];
  const { server, port } = await listen(async (request, response) => {
    const text = JSON.stringify(await json(request));
    asked.push(text);
    const newest = [...text.matchAll(/\\n([123])\. /g)].at(-1)?.[1];
    const reply = !text.includes("<question>")
      ? { facts: ["none"] }
      : text.includes("<earlier>")
        ? { follows: newest ?? "none", specialist: "mot-history-analyst" }
        : { specialist: "mot-history-analyst" };
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    const send = (data: object) => response.write(`data: ${JSON.stringify(data)}\n\n`);
    send({
      type: "message_start",
      message: { usage: { input_tokens: 900, output_tokens: 1 } },
    });
    send({
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text: JSON.stringify(reply) },
    });
    send({
      type: "message_delta",
      delta: { stop_reason: "end_turn" },
      usage: { output_tokens: 20 },
    });
    send({ type: "message_stop" });
    response.end();
  });
  return { url: `http://127.0.0.1:${port}`, asked, stop: () => void server.close() };
}
