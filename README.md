# Repeated-line pruner for DeepSeek Harness

When a long-running command prints the same status hundreds of times, head-and-tail pruning can hide the single error in the middle. This community plugin first tries to keep a lossless representation of the complete output. It encodes consecutive equal lines as JSON pairs of repetition count and exact text. Rich blocks keep their positions.

The plugin mounts as the Harness `toolResultPruner` service. The stock service still handles session replacement, token-meter accounting and replay. The entire encoding has to fit within the stock result's character count. Unique timestamped lines generally take the stock path. Results below the configured threshold pass through.

## Install

Tested with DeepSeek Harness pruner `0.2.3-alpha.3`. Install in the Node package directory used by your Harness plugin composition.

```sh
npm install 'git+https://github.com/snehp2307/dsh-repeat-pruner.git#v0.1.0' @deepseek-ai/dsh-compaction-tool-result-pruner@0.2.3-alpha.3
```

In the composition that mounts compaction, replace the stock pruner entry with `dsh-repeat-pruner`. Both implement the same service, so only one pruner entry belongs in this scope. Keep your existing projection registry and token meter. A composition with these services already available uses the following order.

```yaml
- name: '@deepseek-ai/dsh-token-meter'
- name: dsh-repeat-pruner
- name: '@deepseek-ai/dsh-compaction-basic'
```

The upstream `thresholdChars`, `headChars` and `tailChars` settings still apply. [Upstream composition and configuration](https://github.com/deepseek-ai/deepseek-harness/tree/841f76d3c51966375ebed9b25512ebce4ac02079/packages/compaction/compaction-tool-result-pruner)

## Benchmark

A deterministic 321-line log contains 160 identical heartbeats, one error, and 160 more heartbeats. The stock result drops the error. The plugin keeps it and reconstructs the entire input, including the number and positions of heartbeats.

| Fixture | DeepSeek V3 stock → plugin | o200k_base stock → plugin |
| --- | ---: | ---: |
| Repeated heartbeats with one error | 1,033 → 55 (94.7% fewer) | 1,033 → 52 (95.0% fewer) |
| 321 distinct lines | 1,155 → 1,155 | 1,155 → 1,155 |

These are tool-result token counts for two synthetic logs. Full-session costs and outcomes on production workloads were outside this benchmark. [Machine-readable results](benchmark/results.json)

## Reproduce

Use Node 22.23 or newer, npm and Python. Run from the repository root.

```sh
npm ci --ignore-scripts
npm test
curl -fL https://huggingface.co/deepseek-ai/DeepSeek-V3-0324/resolve/main/tokenizer.json -o tokenizer.json
python -m pip install tokenizers==0.23.3 tiktoken==0.14.0
python benchmark/count.py tokenizer.json
```

The integration test mounts the plugin in Cordis, prunes a real Harness session, checks the original event and its token charge, and replays the model-visible replacement.
