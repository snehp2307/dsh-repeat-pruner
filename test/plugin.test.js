import assert from "node:assert/strict";
import test from "node:test";
import { Context } from "@deepseek-ai/cordis";
import { ToolResultPruner } from "@deepseek-ai/dsh-compaction-tool-result-pruner";
import { createToolResultMessage } from "@deepseek-ai/dsh-llm";
import { Session } from "@deepseek-ai/dsh-session";
import Projection from "@deepseek-ai/dsh-session-projection";
import TokenMeter from "@deepseek-ai/dsh-token-meter";
import RepeatPruner from "../index.js";

const sample = (text) => ({ type: "text", text });
const log = Array(150).fill('worker 🔄 "poll"\r').concat(["failure at job 17", "", ""], Array(150).fill("done"), [""]).join("\n");
const config = { thresholdChars: 500, headChars: 250, tailChars: 120 };
function expand(block) {
  const [header, data] = block.text.split("\n");
  assert.equal(header, "Repeated lines (count, exact text):");
  return JSON.parse(data).flatMap(([count, line]) => Array(count).fill(line)).join("\n");
}

test("lossless text with Unicode, CRLF, quotes, empty lines and rich blocks", () => {
  const pruner = new RepeatPruner(new Context(), config);
  const image = { type: "image", attachment: { mediaType: "image/png" } };
  const input = [{ ...sample(log), extra: true }, image, sample("tail")];
  const result = pruner.pruneContent(input);
  assert.equal(expand(result[0]), log);
  assert.equal(result[0].extra, true);
  assert.equal(result[1], image);
  assert.equal(result[2], input[2]);
  assert.equal(pruner.pruneContent(result), null);
});

test("uses stock behavior below threshold and when complete encoding exceeds the stock budget", () => {
  const pruner = new RepeatPruner(new Context(), config);
  const stock = new ToolResultPruner(new Context(), config);
  for (const text of ["", "aaa", Array.from({length: 250}, (_, i) => "different " + i).join("\n"),
    "a".repeat(2500) + "\n" + "a".repeat(2500),
    log + Array.from({length: 100}, (_, i) => "extra " + i).join("\n")]) {
    assert.deepEqual(pruner.pruneContent([sample(text)]), stock.pruneContent([sample(text)]));
  }
});

test("mounts as the Cordis pruner, prices the original and replays the replacement", async (t) => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  await ctx.plugin(Projection);
  await ctx.plugin(TokenMeter);
  await ctx.plugin(RepeatPruner, config);
  const service = ctx.toolResultPruner;
  assert.ok(service instanceof RepeatPruner);
  const session = Session.create("repeat-pruner-test");
  const message = createToolResultMessage({ callId: "call", content: [sample(log)], isError: true });
  const original = session.append("tool/result", { turn: 1, step: 1, message }, {surfaceOp: "append"});
  const result = service.pruneSession(session);
  assert.equal(result.pruned.length, 1);
  const events = session.snapshotEvents();
  assert.equal(events.at(-2).type, "compaction/prune");
  assert.equal(events.at(-2).data.shadowedTokenCount, ctx.tokenMeter.estimateMessage(message));
  assert.equal(session.eventAt(original.seq).data.message.content[0].text, log);
  const replay = Session.create("repeat-pruner-test", events);
  const [visible] = replay.deriveMessages();
  assert.equal(expand(visible.content[0]), log);
  assert.equal(visible.isError, true);
  assert.equal(service.pruneSession(replay).pruned.length, 0);
});
