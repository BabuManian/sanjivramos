#!/data/data/com.termux/files/usr/bin/bash
# runs jobs3 two at a time (the phone is short on memory)
cd "$(dirname "$0")"
grep -v '^$' jobs3b.txt | xargs -d '\n' -P 2 -I{} bash gen3.sh "{}"
echo ALLDONE
