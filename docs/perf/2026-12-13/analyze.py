"""Recompute the committed DevTools v5 summaries; no browser automation."""
import gzip
import hashlib
import json
from pathlib import Path

out = Path(__file__).resolve().parent
manifest = json.loads((out / 'manifest.json').read_text())
summary = {}
for p in sorted(out.glob('*.json.gz')):
 raw = gzip.decompress(p.read_bytes())
 name = p.name.removesuffix('.json.gz')
 assert hashlib.sha256(raw).hexdigest() == manifest['exports'][name]['sha256']
 d = json.loads(raw)
 rows = []
 for root in d['dataForRoots']:
  names={i:x['displayName'] or '' for i,x in root['snapshots']}
  for op in root['operations']:
   at=3;end=at+op[2];strings=['']
   while at<end:
    length=op[at];at+=1;strings.append(''.join(chr(c) for c in op[at:at+length]));at+=length
   while at<len(op):
    kind=op[at]
    if kind==1:
     node,typ,parent,owner,name,key,compiled=op[at+1:at+8];assert typ!=11
     names[node]=strings[name];at+=8
    elif kind==2:at+=2+op[at+1]
    elif kind==3:at+=3+op[at+2]
    elif kind==4:at+=3
    else:raise ValueError(('unhandled operation',kind,p.name,at))
  cards={i for i,name in names.items() if 'OfferCard' in name}
  for c in root['commitData']:
   card_durations=[duration for i,duration in c['fiberActualDurations'] if i in cards]
   rows.append({'duration':c['duration'],'cardRenders':len(card_durations),'cardDuration':round(sum(card_durations),3)})
 summary[p.name.removesuffix('.json.gz')]={'commits':rows,'totalDuration':round(sum(r['duration'] for r in rows),3),'cardRenders':sum(r['cardRenders'] for r in rows),'cardDuration':round(sum(r['cardDuration'] for r in rows),3)}
expected = json.loads((out / 'summary.json').read_text())
assert summary == expected, 'Summary differs from raw exports'
for name, row in summary.items():
 print(name, row['totalDuration'], row['cardRenders'], row['cardDuration'])
