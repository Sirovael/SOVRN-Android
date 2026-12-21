#!/usr/bin/env bash
# Update the "Working on" panel of the live preview (tools/preview.sh).
#
#   tools/step.sh task "Title" "Step one" "Step two" ...   start a new task
#   tools/step.sh next ["what happened"]                    finish the current step, start the next
#   tools/step.sh say "what I am doing"                     add a line to Activity
#   tools/step.sh done ["summary"]                          mark every step finished
#   tools/step.sh clear                                     empty the panel
set -euo pipefail
exec python3 - "$(dirname "$0")/preview/status.json" "$@" <<'PY'
import json, sys, time
path, cmd, args = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else ''), sys.argv[3:]
try:
    st = json.load(open(path))
except (OSError, ValueError):
    st = {}
st.setdefault('steps', []); st.setdefault('log', [])
def say(t):
    st['log'].append({'at': time.time(), 'text': t}); st['log'] = st['log'][-40:]
steps = st['steps']
if cmd == 'task':
    st = {'task': args[0], 'steps': [{'text': t, 'state': 'todo'} for t in args[1:]], 'log': []}
    if st['steps']: st['steps'][0]['state'] = 'now'
    steps = st['steps']; say('Started: ' + args[0])
elif cmd == 'next':
    i = next((i for i, s in enumerate(steps) if s['state'] == 'now'), None)
    if i is not None:
        steps[i]['state'] = 'done'; say(args[0] if args else 'Done: ' + steps[i]['text'])
        if i + 1 < len(steps): steps[i + 1]['state'] = 'now'
elif cmd == 'say':
    say(' '.join(args))
elif cmd == 'done':
    for s in steps: s['state'] = 'done'
    say(args[0] if args else 'All done')
elif cmd == 'clear':
    st = {}
else:
    sys.exit(__doc__ or 'usage: step.sh task|next|say|done|clear')
json.dump(st, open(path, 'w'), indent=1)
PY
