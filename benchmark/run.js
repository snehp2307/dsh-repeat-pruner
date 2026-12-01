import assert from "node:assert/strict";
import { Context } from "@deepseek-ai/cordis";
import { ToolResultPruner } from "@deepseek-ai/dsh-compaction-tool-result-pruner";
import RepeatPruner from "../index.js";

const stock = new ToolResultPruner(new Context());
const plugin = new RepeatPruner(new Context());
const poll = "worker is still waiting for the indexing job to finish";
const error = "ERROR indexing job lost its checkpoint; retry from partition 17";
const repeated = [...Array(160).fill(poll), error, ...Array(160).fill(poll)].join("\n");
const unique = Array.from({ length: 321 }, (_, i) => poll + " " + i).join("\n");
const cases = [];
for (const [label, input] of [["Repeated lines and one error", repeated], ["All unique", unique]]) {
  const blocks = [{ type: "text", text: input }];
  const before = stock.pruneContent(blocks)[0].text;
  const after = plugin.pruneContent(blocks)[0].text;
  if (input === repeated) {
    assert.ok(!before.includes(error) && after.includes(error));
    const runs = JSON.parse(after.slice(after.indexOf("\n") + 1));
    assert.equal(runs.flatMap(([n, s]) => Array(n).fill(s)).join("\n"), input);
  } else assert.equal(after, before);
  cases.push({label, before, after});
}
console.log(JSON.stringify(cases));
