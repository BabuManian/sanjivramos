import json, re, sys, os, subprocess
G = os.path.dirname(os.path.abspath(__file__))
jobs = [l.strip().split('|') for f in ('jobs.txt', 'jobs2.txt') if os.path.exists(os.path.join(G, f)) for l in open(os.path.join(G, f)) if l.strip()]
# existing prompts (to skip duplicates)
bank = open(os.path.expanduser('~/games/sj-bigword/bank.js')).read()
existing = set(m.lower() for m in re.findall(r"\['(Name[^']*)'", bank))
def text_of(raw, who):
    if who == 'claude':
        try: return json.loads(raw).get('result', '')
        except Exception: return ''
    t = ''
    for line in raw.splitlines():
        try:
            e = json.loads(line)
            if e.get('type') == 'item.completed' and (e.get('item') or {}).get('type') == 'agent_message': t = e['item'].get('text', '') or t
        except Exception: pass
    return t
topics, total_q, total_a = [], 0, 0
seen_q = set()
report = []
for who, tid, name, emoji, hint in jobs:
    p = os.path.join(G, 'out', tid + '.raw')
    raw = open(p).read() if os.path.exists(p) else ''
    t = text_of(raw, who)
    a, b = t.find('['), t.rfind(']')
    try: data = json.loads(t[a:b + 1]) if a >= 0 else []
    except Exception: data = []
    qs = []
    for item in data:
        q = str(item.get('q', '')).strip().rstrip('.?!')
        if not re.match(r'^Name (a|an|something|some)\b', q) or len(q) > 90: continue
        if q.lower() in existing or q.lower() in seen_q: continue
        ans, seen = [], set()
        for x in item.get('a', []):
            x = re.sub(r'\s+', ' ', str(x).lower().strip())
            if not re.fullmatch(r"[a-z][a-z '\-]*[a-z]", x) or len(x) > 40: continue
            if x in seen: continue
            seen.add(x); ans.append(x)
        if len(ans) < 25: continue
        seen_q.add(q.lower()); qs.append([q, '|'.join(ans)]); total_a += len(ans)
    report.append(f'{tid:12} {who:6} {len(qs):3} prompts')
    if qs: topics.append({'id': tid, 'name': name, 'emoji': emoji, 'by': 'Claude' if who == 'claude' else 'Codex', 'qs': qs}); total_q += len(qs)
print('\n'.join(report)); print('TOTAL', total_q, 'prompts', total_a, 'answers')
out = '/* Big Word — extra topics written by Claude and Codex (2026-12-08), cleaned and de-duplicated. */\nwindow.BW_TOPICS = (window.BW_TOPICS || []).concat(' + json.dumps(topics, ensure_ascii=False, separators=(',', ':')) + ');\n'
open(os.path.expanduser('~/games/sj-bigword/bank2.js'), 'w').write(out)
