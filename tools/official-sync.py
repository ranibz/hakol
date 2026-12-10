#!/usr/bin/env python3
# tools/official-sync.py · v1.0.1 · 2026-12-10 · הכול בכף
# v1.0.1 · המפתח מנוקה מרווחים וירידת שורה (ההרצה הראשונה נכשלה: Invalid header value).
# מסנכרן את "החומר הרשמי" לטבלת official_sources בסופרבייס (פרויקט matalot, שבו נמצא האגרון):
#   ⬛ zone   — הטקסט של דפי הזירות (zirot/zira1…9.html, ziratal1.html)
#   ⬛ dict   — הסברי המושגים של הזירות (zirot/dictionary.js)
#   ⬛ twomin — דפי "שתי דקות על" (2min/<id>/index.html)
# רץ לבד ב-GitHub Actions בכל שינוי ב-zirot/ או ב-2min/ (.github/workflows/official-sync.yml).
# מחולל דפי העבודה ב-RanLMS קורא מהטבלה. שורה של דף שנמחק — נמחקת.
# דורש: SUPABASE_URL ו-SUPABASE_SERVICE_KEY (סוד בגיטהאב, לא בקוד).
# הרצה מקומית לבדיקה בלי כתיבה: python3 tools/official-sync.py --dry
import sys, re, json, html, os, hashlib, urllib.request, urllib.error

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SITE = 'https://hakolbakaf.co.il/'
ICONS = r'\b(arrow_forward|psychology|psychology_alt|smartphone|settings|notifications|loop|touch_app|menu_book|help_outline|lightbulb|campaign|public|gavel|balance|event|memory|share|stars|language|analytics|close|search|expand_more|info|quiz|school|warning|check|star|groups|hub|tune|bolt|flag|visibility|edit|history|link|people|person|movie|tv|radio|newspaper|forum|chat)\b'

def text_of(s):
    s = re.sub(r'(?s)<!--.*?-->', '', s)
    s = re.sub(r'(?s)<(script|style|nav|footer|header|button)[^>]*>.*?</\1>', '', s)
    s = re.sub(r'(?i)<br\s*/?>', '\n', s)
    s = re.sub(r'(?i)</(p|div|li|h\d|section|tr|summary|details)>', '\n', s)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', s))
    t = re.sub(r'(?<![A-Za-z])[a-z]+(_[a-z]+)+(?![A-Za-z])', ' ', t)
    t = re.sub(ICONS, ' ', t).replace('**', '')
    t = re.sub(r'[ \t ]+', ' ', t)
    lines = [l.strip() for l in t.split('\n')]
    return '\n'.join(l for l in lines if len(l) > 1 and not re.fullmatch(r'[\W\d]+', l))

def rows():
    out = []
    for z in ['1','2','3','4','5','6','7','8','9','al']:
        name = 'ziratal1' if z == 'al' else 'zira' + z
        f = os.path.join(ROOT, 'zirot', name + '.html')
        if not os.path.exists(f): continue
        t = re.sub(r'המשך קריאה ⬇️|לחצו להסבר מלא', '', text_of(open(f, encoding='utf8').read()))
        m = re.search(r'<title>([^<]*)', open(f, encoding='utf8').read())
        out.append({'id':'zone:'+z, 'kind':'zone', 'zone':z, 'title':(m.group(1).strip() if m else name), 'url':SITE+'zirot/'+name, 'text':t})
    d = open(os.path.join(ROOT, 'zirot', 'dictionary.js'), encoding='utf8').read()
    for m in re.finditer(r'"([^"\n]{2,80})"\s*:\s*`(.*?)`', d, re.S):
        k = m.group(1).strip()
        out.append({'id':'dict:'+hashlib.md5(k.encode()).hexdigest()[:12], 'kind':'dict', 'zone':'', 'title':k, 'url':SITE+'zirot/', 'text':text_of(m.group(2))})
    idx = open(os.path.join(ROOT, '2min', 'index.html'), encoding='utf8').read()
    seen = set()
    for m in re.finditer(r'\{\s*id:\s*"([^"]+)",\s*title:\s*"([^"]+)"([^}]*)\}', idx):
        i, title, rest = m.group(1), m.group(2), m.group(3)
        if i in seen: continue
        zm = re.search(r'zone:\s*"([^"]+)"', rest)
        for f, u in [(os.path.join(ROOT, '2min', i, 'index.html'), '2min/'+i+'/'), (os.path.join(ROOT, '2min', i + '.html'), '2min/'+i+'.html')]:
            if os.path.exists(f):
                t = re.sub(r'^.*?חזרה לפורטל\s*', '', text_of(open(f, encoding='utf8').read()), flags=re.S)
                if len(t) > 200:
                    out.append({'id':'2min:'+i, 'kind':'twomin', 'zone':zm.group(1) if zm else '', 'title':title, 'url':SITE+u, 'text':t[:9000]})
                    seen.add(i)
                break
    return out

def api(method, path, body=None, prefer=None):
    url = os.environ['SUPABASE_URL'].strip().rstrip('/') + '/rest/v1/' + path
    key = os.environ['SUPABASE_SERVICE_KEY'].strip()   # v1.0.1 · הסוד נשמר עם ירידת שורה בסוף
    h = {'apikey': key, 'Content-Type': 'application/json'}
    if not key.startswith('sb_'): h['Authorization'] = 'Bearer ' + key   # מפתח JWT ישן (service_role)
    if prefer: h['Prefer'] = prefer
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r: t = r.read().decode()
    except urllib.error.HTTPError as e:
        sys.exit('שגיאה מסופרבייס ' + str(e.code) + ': ' + e.read().decode()[:400])
    return json.loads(t) if t.strip() else []

R = rows()
print('zones', sum(r['kind']=='zone' for r in R), 'dict', sum(r['kind']=='dict' for r in R), 'twomin', sum(r['kind']=='twomin' for r in R))
if '--dry' in sys.argv: sys.exit(0)
for i in range(0, len(R), 40):
    api('POST', 'official_sources?on_conflict=id', R[i:i+40], 'resolution=merge-duplicates,return=minimal')
have = {x['id'] for x in api('GET', 'official_sources?select=id')}
gone = sorted(have - {r['id'] for r in R})
for g in gone:
    api('DELETE', 'official_sources?id=eq.' + urllib.request.quote(g, safe=''))
print('עודכנו', len(R), 'שורות · נמחקו', len(gone))
