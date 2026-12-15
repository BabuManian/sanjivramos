"""Build ../bank3.js from out3/*.raw (Claude JSON). Skips prompts the game already has (bank.js, bank2.js) and repeats."""
import json, re, os, subprocess
G = os.path.dirname(os.path.abspath(__file__))
jobs = [l.strip().split('|') for l in open(os.path.join(G, 'jobs3.txt')) if l.strip()]
have = subprocess.run(['node', '-e', "global.window={};require('../bank.js');require('../bank2.js');for(const t of window.BW_TOPICS)for(const [q] of t.qs)console.log(q)"], cwd=G, capture_output=True, text=True).stdout.splitlines()
key = lambda q: re.sub(r'\b(a|an|the|some|something|name|that|you|can|which|of|in|on|for|thing|things|kind|type)\b', ' ', re.sub(r'[^a-z ]', ' ', q.lower())).split()
seen = {' '.join(sorted(set(key(q)))) for q in have}
topics, tq, ta, rep = [], 0, 0, []
for who, tid, name, emoji, hint in jobs:
    p = os.path.join(G, 'out3', tid + '.raw')
    try: r = json.load(open(p)).get('result', '')
    except Exception: r = ''
    a, b = r.find('['), r.rfind(']')
    try: data = json.loads(r[a:b + 1]) if a >= 0 else []
    except Exception: data = []
    qs = []
    for item in data:
        q = re.sub(r'\s+', ' ', str(item.get('q', '')).strip()).rstrip('.?!')
        if not re.match(r'^Name (a|an|something|some)\b', q) or len(q) > 90: continue
        k = ' '.join(sorted(set(key(q))))
        if k in seen: continue
        ans, s2 = [], set()
        for x in item.get('a', []):
            x = re.sub(r'\s+', ' ', str(x).lower().strip())
            if not re.fullmatch(r"[a-z][a-z '\-]*[a-z]", x) or len(x) > 40 or x in s2: continue
            s2.add(x); ans.append(x)
        if len(ans) < 30: continue
        seen.add(k); qs.append([q, '|'.join(ans)]); ta += len(ans)
    rep.append(f'{tid:14} {len(qs):3}')
    if qs: topics.append({'id': tid, 'name': name, 'emoji': emoji, 'by': 'Claude', 'qs': qs}); tq += len(qs)
print(' | '.join(rep)); print('TOTAL', tq, 'new prompts', ta, 'answers')
open(os.path.join(G, '..', 'bank3.js'), 'w').write('/* Big Word — more prompts written by Claude (2026-12-15), checked against the existing ones. */\nwindow.BW_TOPICS = (window.BW_TOPICS || []).concat(' + json.dumps(topics, ensure_ascii=False, separators=(',', ':')) + ');\n')
