#!/data/data/com.termux/files/usr/bin/bash
# usage: gen.sh "who|id|name|emoji|hint"
IFS='|' read -r who id name emoji hint <<< "$1"
P="You are writing prompts for BIG WORD, a party word game: players answer a prompt with ONE answer, and LONGER answers (more letters) score higher, so prompts must allow many valid answers including long ones (10+ letters).
Topic: $name ($hint).
Write 18 different prompts for this topic. Every prompt starts with \"Name a\", \"Name an\" or \"Name something\" and is broad enough to have at least 40 correct answers.
For each prompt give 45-90 correct answers: common real spellings, lowercase, only letters, spaces and hyphens, no duplicates, no explanations. Include plenty of long answers (8+ letters) and some very long ones.
Output ONLY valid JSON, no markdown fences, in exactly this shape:
[{\"q\":\"Name a ...\",\"a\":[\"answer\",\"answer\"]}]"
if [ "$who" = claude ]; then
  echo "$P" | timeout 600 claude -p --output-format json --tools '' --no-session-persistence --strict-mcp-config --model sonnet > out/$id.raw 2> out/$id.err
else
  echo "$P" | timeout 600 codex exec --json --skip-git-repo-check --sandbox read-only -c model_reasoning_effort=low -C ~ - > out/$id.raw 2> out/$id.err
fi
echo "done $id ($who) $(wc -c < out/$id.raw)"
