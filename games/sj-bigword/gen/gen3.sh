#!/data/data/com.termux/files/usr/bin/bash
# usage: gen3.sh "who|id|name|emoji|hint"  (avoids the prompts the game already has)
cd "$(dirname "$0")"
IFS='|' read -r who id name emoji hint <<< "$1"
AVOID=$(node -e "global.window={};require('../bank.js');require('../bank2.js');for(const t of window.BW_TOPICS)for(const [q] of t.qs)console.log('- '+q)")
P="You are writing prompts for BIG WORD, a party word game: players answer a prompt with ONE answer, and LONGER answers (more letters) score higher, so prompts must allow many valid answers including long ones (10+ letters).
Topic: $name ($hint).
Write 20 different prompts for this topic. Every prompt starts with \"Name a\", \"Name an\" or \"Name something\" and is broad enough to have at least 40 correct answers. Make them fun and varied (not all the same shape), suitable for kids and adults.
Do NOT repeat or reword any of these prompts the game already has:
$AVOID
For each prompt give 50-100 correct answers: common real spellings, lowercase, only letters, spaces and hyphens, no duplicates, no explanations. Include plenty of long answers (8+ letters) and some very long ones.
Output ONLY valid JSON, no markdown fences, in exactly this shape:
[{\"q\":\"Name a ...\",\"a\":[\"answer\",\"answer\"]}]"
if [ "$who" = claude ]; then
  echo "$P" | timeout 900 claude -p --output-format json --tools '' --no-session-persistence --strict-mcp-config --model sonnet > out3/$id.raw 2> out3/$id.err
else
  echo "$P" | timeout 900 codex exec --json --skip-git-repo-check --sandbox read-only -c model_reasoning_effort=low -C ~ - > out3/$id.raw 2> out3/$id.err
fi
echo "done $id ($who) $(wc -c < out3/$id.raw)"
