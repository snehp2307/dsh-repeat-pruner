import { ToolResultPruner, codePointLength } from "@deepseek-ai/dsh-compaction-tool-result-pruner";

const header = "Repeated lines (count, exact text):\n";

// Build the JSON output within a fixed budget, even for a long all-unique log.
function encodeRuns(text, budget) {
  if (budget <= header.length + 2 || !text.includes("\n")) return text;
  const runs = [];
  let size = header.length + 2;
  let previous;
  let count = 0;
  let repeated = false;

  function flush() {
    // JSON escaping can only grow a line. Avoid serializing a huge line.
    if (previous.length > 2 * (budget - size)) return false;
    const run = JSON.stringify([count, previous]);
    size += codePointLength(run) + (runs.length ? 1 : 0);
    if (size > budget) return false;
    runs.push(run);
    return true;
  }

  let start = 0;
  while (start <= text.length) {
    const end = text.indexOf("\n", start);
    const line = text.slice(start, end < 0 ? text.length : end);
    if (line === previous) {
      count++;
      repeated = true;
    } else {
      if (count && !flush()) return text;
      previous = line;
      count = 1;
    }
    if (end < 0) break;
    start = end + 1;
  }
  if (!repeated || !flush()) return text;
  const candidate = header + "[" + runs.join(",") + "]";
  return candidate.length < text.length && codePointLength(candidate) < codePointLength(text)
    ? candidate : text;
}

export default class RepeatPruner extends ToolResultPruner {
  pruneContent(blocks) {
    const stock = super.pruneContent(blocks);
    if (stock === null) return null;

    // Only prefer a complete representation if it also fits the stock result's
    // character budget. Otherwise retain the stock head, tail and prune marker.
    const budget = this.measureContent(stock);
    const packed = blocks.map((block) => {
      if (block.type !== "text") return block;
      const text = encodeRuns(block.text, budget);
      return text === block.text ? block : { ...block, text };
    });
    return this.measureContent(packed) <= budget ? packed : stock;
  }
}
