"""Count model-visible tool result text from the Node benchmark; see README.md."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import tiktoken
from tokenizers import Tokenizer

parser = argparse.ArgumentParser()
parser.add_argument("tokenizer", type=Path)

args = parser.parse_args()
digest = hashlib.sha256(args.tokenizer.read_bytes()).hexdigest()
if digest != "621ac2e32d0dba658404412318818aaa8ce8cda492e59830109d8da6b517fb41":
    raise ValueError("Expected the DeepSeek-V3-0324 tokenizer; see README.md")
deepseek = Tokenizer.from_file(str(args.tokenizer))
openai = tiktoken.get_encoding("o200k_base")
script = Path(__file__).with_name("run.js")
cases = json.loads(subprocess.check_output(["node", str(script)]))
report = []
for case in cases:
    row = {"fixture": case["label"]}
    for key in ("before", "after"):
        value = case[key]
        row[key] = {
            "DeepSeek-V3-0324": len(deepseek.encode(value, add_special_tokens=False).ids),
            "o200k_base": len(openai.encode_ordinary(value)),
        }
    report.append(row)
print(json.dumps(report, indent=2))
