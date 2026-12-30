#!/usr/bin/env python3
"""Dedupe + upload guard. Runs BEFORE any upload; this run does no uploading."""
import json, os, re, unicodedata
from pathlib import Path
HERE=Path(__file__).parent
DATA=Path(os.environ.get("SHORTS_V2_DATA_DIR", HERE/'data'))
CAT=DATA/'catalogue.json'; LOG=DATA/'title-rotation-log.json'
def norm(s):
    s=unicodedata.normalize('NFKD',s).lower()
    s=re.sub(r'[^a-z0-9\u0900-\u097f ]',' ',s)
    return re.sub(r'\s+',' ',s).strip()
def tokens(s): return set(norm(s).split())
def check(scene):
    cat=json.loads(CAT.read_text()) if CAT.exists() else {}
    log=json.loads(LOG.read_text()) if LOG.exists() else {}
    ch=scene['channel']; title=scene['title']; nt=norm(title); tt=tokens(title)
    issues=[]; warnings=[]
    for old in cat.get(ch,[]):
        if norm(old)==nt: issues.append(f"EXACT duplicate of catalogue title: {old!r}")
        else:
            ot=tokens(old); jac=len(tt&ot)/max(1,len(tt|ot))
            if jac>=0.6: warnings.append(f"near-duplicate (jaccard {jac:.2f}): {old!r}")
    hist=log.get(ch,[])
    # Same-content re-render (e.g. voice-backend proof) may reuse the format
    # only when it declares rerender_of=<slug that last used it> + same title.
    rerender_ok=bool(hist) and scene.get('rerender_of')==hist[-1].get('slug') and norm(hist[-1].get('title',''))==nt
    if hist and hist[-1].get('format')==scene['title_format'] and hist[-1].get('slug')!=scene['slug'] and not rerender_ok:
        issues.append(f"title format {scene['title_format']!r} used last time - rotate format")
    meta={
      'ai_disclosure': True,
      'made_for_kids': ch=='natkhat-toons',
      'description_required': True,
      'sources_required': ch in ('academic-biohacker','nexus-node'),
      'thumbnail': 'Shorts frame 1 must carry hook text (checked on contact sheet)',
    }
    report={'slug':scene['slug'],'channel':ch,'title':title,'normalized':nt,
            'title_format':scene['title_format'],'catalogue_size':len(cat.get(ch,[])),
            'issues':issues,'warnings':warnings,'metadata_checklist':meta,
            'verdict':'BLOCKED' if issues else 'CLEAR (private test upload only, verify in Studio before scheduling)'}
    return report
def record(scene):
    log=json.loads(LOG.read_text()) if LOG.exists() else {}
    entries=[e for e in log.get(scene['channel'],[]) if e.get('slug')!=scene['slug']]
    entries.append({'slug':scene['slug'],'title':scene['title'],'format':scene['title_format']})
    log[scene['channel']]=entries
    LOG.write_text(json.dumps(log,ensure_ascii=False,indent=1))
