# Builds the plain (no JavaScript) SafeStay pages from the published hospital table.
# Run from the repository root:  python3 tools/build_static.py
# It writes hospitals/<CMS id>.html, states/*.html, developers.html, css/static.css and sitemap.xml.
# Rules: figures come only from data/safestay_hospitals_v1.0.csv; state lists are alphabetical (no ranking).
import csv, json, os, re, html

SRC = os.environ.get("SAFESTAY_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://rajatgoel.me/readmission-risk-site/"
TODAY = "2026-12-23"
DOI = "10.5281/zenodo.25546614"
CITE = ("Goel R. SafeStay hospital table: 30-day readmission ratios for 2,833 U.S. hospitals "
        "(CMS HRRP fiscal year 2026). Zenodo; 2026. doi:" + DOI)

STATES = {"AK":"Alaska","AL":"Alabama","AR":"Arkansas","AZ":"Arizona","CA":"California","CO":"Colorado",
"CT":"Connecticut","DC":"District of Columbia","DE":"Delaware","FL":"Florida","GA":"Georgia","HI":"Hawaii",
"IA":"Iowa","ID":"Idaho","IL":"Illinois","IN":"Indiana","KS":"Kansas","KY":"Kentucky","LA":"Louisiana",
"MA":"Massachusetts","MD":"Maryland","ME":"Maine","MI":"Michigan","MN":"Minnesota","MO":"Missouri",
"MS":"Mississippi","MT":"Montana","NC":"North Carolina","ND":"North Dakota","NE":"Nebraska",
"NH":"New Hampshire","NJ":"New Jersey","NM":"New Mexico","NV":"Nevada","NY":"New York","OH":"Ohio",
"OK":"Oklahoma","OR":"Oregon","PA":"Pennsylvania","RI":"Rhode Island","SC":"South Carolina",
"SD":"South Dakota","TN":"Tennessee","TX":"Texas","UT":"Utah","VA":"Virginia","VT":"Vermont",
"WA":"Washington","WI":"Wisconsin","WV":"West Virginia","WY":"Wyoming"}
CONDS = [("ratio_ami","Heart attack"),("ratio_hf","Heart failure"),("ratio_pn","Pneumonia"),
         ("ratio_copd","COPD (chronic lung disease)"),("ratio_cabg","Heart bypass surgery"),
         ("ratio_hip_knee","Hip or knee replacement")]
SHORT = ["Heart attack","Heart failure","Pneumonia","COPD","Bypass surgery","Hip or knee"]

e = lambda s: html.escape(str(s), quote=True)

def title_case(s):  # the interactive tool's rule, plus a capital after a hyphen, slash or bracket
    t = re.sub(r"(^|[\s\-/(])([a-z])", lambda m: m.group(1) + m.group(2).upper(), str(s).lower())
    return re.sub(r"\b(Hca|Ucla|Ucsf|Nyu|Va|Llc|Ii|Iii|Iv)\b", lambda m: m.group(0).upper(), t)

def slug_for(name, zp, st):
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", (str(name or "") + "-" + str(zp or st or "")).lower()))

rows = list(csv.DictReader(open(SRC + "/data/safestay_hospitals_v1.0.csv", encoding="utf-8-sig")))
fac = json.load(open(SRC + "/data/facilities.json", encoding="utf-8"))
seen, pool = {}, {}
for f in fac:  # reproduce the tool's slugs, including its numbering of duplicates
    s = slug_for(f.get("name"), f.get("zip"), f.get("state"))
    if s in seen:
        seen[s] += 1; s = s + "-" + str(seen[s])
    else:
        seen[s] = 1
    pool.setdefault((f.get("name"), f.get("state"), str(f.get("zip") or "")), []).append(s)
nolink = 0
for r in rows:
    k = (r["hospital_name"], r["state"], r["zip"])
    r["_slug"] = pool[k].pop(0) if pool.get(k) else ""
    nolink += 0 if r["_slug"] else 1
    r["_name"] = title_case(r["hospital_name"])
    r["_id"] = r["cms_facility_id"]
assert len({r["_id"] for r in rows}) == len(rows) == 2833
by_state = {}
for r in rows:
    by_state.setdefault(r["state"], []).append(r)
for st in by_state:
    by_state[st].sort(key=lambda r: (r["_name"], r["city"]))
assert set(by_state) == set(STATES)

CSS = """:root{--navy:#0b1f3a;--teal-d:#0f7f90;--ink:#1a2433;--muted:#5b6b7f;--line:#e3e9f0;--bg:#f6f9fc;--card:#fff}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:var(--bg);line-height:1.55}
a{color:var(--teal-d)}header{background:var(--navy);color:#fff}header .in,main,footer .in{max-width:1040px;margin:0 auto;padding:0 18px}
header .in{display:flex;flex-wrap:wrap;align-items:center;gap:8px 22px;padding-top:12px;padding-bottom:12px}
header a{color:#fff;text-decoration:none}header .brand{font-weight:700;font-size:1.05rem}header nav a{opacity:.9;margin-right:16px;font-size:.95rem}
main{padding-top:18px;padding-bottom:36px}.crumb{font-size:.9rem;color:var(--muted);margin:0 0 10px}
h1{font-size:1.7rem;line-height:1.25;margin:.2em 0 .4em;color:var(--navy)}h2{font-size:1.2rem;margin:1.5em 0 .5em;color:var(--navy)}
.lead{font-size:1.08rem}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:14px 0}
table{border-collapse:collapse;width:100%;background:var(--card)}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:.86rem;color:var(--muted);font-weight:600}td.n,th.n{text-align:right;white-space:nowrap}.wrap{overflow-x:auto;border:1px solid var(--line);border-radius:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;padding:0;list-style:none}.grid li{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.btns a{display:inline-block;margin:4px 8px 4px 0;padding:8px 12px;border:1px solid var(--teal-d);border-radius:8px;text-decoration:none}
.note{color:var(--muted);font-size:.93rem}code{background:#eef3f8;padding:1px 5px;border-radius:4px;font-size:.92em}
footer{border-top:1px solid var(--line);background:var(--card);color:var(--muted);font-size:.9rem}footer .in{padding-top:16px;padding-bottom:22px}
@media(max-width:600px){h1{font-size:1.4rem}th,td{padding:7px 8px}}
"""

def page(path, title, desc, crumbs, body, ld, up):
    url = BASE + path
    crumb_html = " &rsaquo; ".join(('<a href="%s">%s</a>' % (e(h), e(t))) if h else e(t) for t, h in crumbs)
    bl = {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": t, "item": (BASE + ab) if ab is not None else url}
        for i, (t, ab) in enumerate(ld.pop("_crumbs"))]}
    graph = {"@context": "https://schema.org", "@graph": [ld, bl]}
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}"/>
<link rel="canonical" href="{e(url)}"/>
<meta name="robots" content="index,follow"/>
<meta property="og:type" content="website"/>
<meta property="og:site_name" content="SafeStay Hospital Check"/>
<meta property="og:title" content="{e(title)}"/>
<meta property="og:description" content="{e(desc)}"/>
<meta property="og:url" content="{e(url)}"/>
<meta name="twitter:card" content="summary"/>
<meta name="theme-color" content="#ffffff"/>
<link rel="icon" type="image/png" sizes="32x32" href="{up}icons/favicon-32.png"/>
<link rel="stylesheet" href="{up}css/static.css"/>
<script type="application/ld+json">{json.dumps(graph, ensure_ascii=False, separators=(",", ":"))}</script>
<script data-goatcounter="https://readmissionrisk.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head>
<body>
<header><div class="in"><a class="brand" href="{up}">SafeStay Hospital Check</a>
<nav><a href="{up}">Search hospitals</a><a href="{up}states/">By state</a><a href="{up}developers.html">Data</a></nav></div></header>
<main>
<p class="crumb">{crumb_html}</p>
{body}
</main>
<footer><div class="in">
<p><strong>Important:</strong> this page is general information to help you compare hospitals. It is not medical advice. The figures describe a hospital's average results in public Medicare data and do not predict what will happen to any one person. Talk to your own doctor or care team about your care.</p>
<p>Source: Centers for Medicare &amp; Medicaid Services (CMS), Hospital Readmissions Reduction Program, fiscal year 2026. SafeStay Hospital Check version 1.0, December 2026, by <a href="https://rajatgoel.me/">Rajat Goel</a>. Page updated {TODAY}.</p>
<p>How to cite: {e(CITE)}. <a href="https://doi.org/{DOI}">https://doi.org/{DOI}</a></p>
</div></footer>
</body>
</html>
"""

def fmt(v):
    return ("%.3f" % float(v)) if v not in ("", None) else ""

def reading(v):
    if v == "": return "Not reported"
    x = float(v)
    return "More readmissions than expected" if x > 1 else ("Fewer readmissions than expected" if x < 1 else "As many as expected")

HOWTO = ("A ratio of 1.00 means the hospital had as many 30-day readmissions as Medicare expected for its mix of patients. "
         "Below 1.00 means fewer than expected, and above 1.00 means more.")

def hospital_page(r):
    st, sn, nm, cid = r["state"], STATES[r["state"]], r["_name"], r["_id"]
    path = "hospitals/%s.html" % cid
    where = (r["city"] + ", " + sn) if r["city"] else sn
    n = int(r["conditions_reported"])
    title = "%s readmission ratios, %s | SafeStay" % (nm, (r["city"] + " " + st) if r["city"] else st)
    desc = ("%s in %s: 30-day readmission ratios from Medicare's fiscal year 2026 data, overall and for %d reported condition%s."
            % (nm, where, n, "" if n == 1 else "s"))[:158]
    trs = "".join('<tr><td>%s</td><td class="n">%s</td><td>%s</td></tr>' % (e(lab), fmt(r[k]) or "n/r", reading(r[k])) for k, lab in CONDS)
    star = (r["cms_star_rating"] + " of 5") if r["cms_star_rating"] else "Not available"
    facts = [("CMS facility ID (CCN)", cid), ("Hospital type", r["hospital_type"] or "Not available"),
             ("Ownership", r["ownership"] or "Not available"), ("CMS overall star rating", star),
             ("Location", ", ".join(x for x in [r["city"], st + (" " + r["zip"] if r["zip"] else "")] if x)),
             ("County", r["county_name"] or "Not available")]
    if r["county_median_household_income_usd"]:
        facts += [("County median household income", "$" + format(int(float(r["county_median_household_income_usd"])), ",")),
                  ("County residents without health insurance", r["county_uninsured_pct"] + "%"),
                  ("County population living in rural areas", r["county_rural_pct"] + "%")]
    ftr = "".join("<tr><th scope=\"row\">%s</th><td>%s</td></tr>" % (e(a), e(b)) for a, b in facts)
    tool = ("../?h=" + r["_slug"]) if r["_slug"] else ("../?state=" + st)
    body = f"""<h1>{e(nm)}: 30-day readmission ratios</h1>
<p class="lead">{e(nm)} is a hospital in {e(where)}. In Medicare's fiscal year 2026 readmissions data its overall ratio is <strong>{fmt(r["readmission_ratio_overall"])}</strong> across {n} reported condition{"" if n == 1 else "s"}. SafeStay labels that &ldquo;{e(r["overall_band"])}&rdquo;.</p>
<p>{HOWTO} The overall figure is the average of the conditions Medicare reported for this hospital.</p>
<h2>Ratio for each condition</h2>
<div class="wrap"><table>
<thead><tr><th scope="col">Condition</th><th scope="col" class="n">Ratio</th><th scope="col">What it means</th></tr></thead>
<tbody>{trs}</tbody></table></div>
<p class="note">n/r means not reported. Medicare reports a ratio only when a hospital had enough eligible cases for that condition. &ldquo;Better than expected&rdquo; means an overall ratio below 0.97, &ldquo;Worse than expected&rdquo; above 1.03, and &ldquo;About average&rdquo; in between.</p>
<h2>About this hospital</h2>
<div class="wrap"><table><tbody>{ftr}</tbody></table></div>
<p class="note">County figures are public statistics for the county the hospital is in. They give context and are not part of Medicare's ratio.</p>
<p class="btns"><a href="{e(tool)}">Open this hospital in the SafeStay tool</a><a href="../states/{st.lower()}.html">All {e(sn)} hospitals</a><a href="https://www.medicare.gov/care-compare/details/hospital/{e(cid)}" rel="noopener">See it on Medicare Care Compare</a><a href="../data/safestay_hospitals_v1.0.csv">Download the full table (CSV)</a></p>
"""
    about = {"@type": "Hospital", "name": nm,
             "identifier": {"@type": "PropertyValue", "propertyID": "CMS Certification Number", "value": cid},
             "address": {k: v for k, v in {"@type": "PostalAddress", "addressLocality": r["city"], "addressRegion": st,
                                             "postalCode": r["zip"], "addressCountry": "US"}.items() if v}}
    ld = {"@type": "WebPage", "@id": BASE + path, "url": BASE + path, "name": title, "description": desc,
          "inLanguage": "en", "dateModified": TODAY, "about": about,
          "isPartOf": {"@type": "WebSite", "name": "SafeStay Hospital Check", "url": BASE},
          "author": {"@type": "Person", "name": "Rajat Goel", "url": "https://rajatgoel.me/"},
          "_crumbs": [("SafeStay Hospital Check", ""), ("Hospitals by state", "states/"), (sn, "states/%s.html" % st.lower()), (nm, None)]}
    crumbs = [("SafeStay Hospital Check", "../"), ("Hospitals by state", "../states/"), (sn, "../states/%s.html" % st.lower()), (nm, None)]
    return path, page(path, title, desc, crumbs, body, ld, "../")

def state_page(st, link_static):
    sn, hs = STATES[st], by_state[st]
    path = "states/%s.html" % st.lower()
    title = "%s hospital readmission ratios (Medicare FY2026) | SafeStay" % sn
    desc = ("30-day readmission ratios for %d %s hospitals from Medicare's fiscal year 2026 data, overall and by condition, in alphabetical order." % (len(hs), sn))[:158]
    def href(r):
        if link_static: return "../hospitals/%s.html" % r["_id"]
        return ("../?h=" + r["_slug"]) if r["_slug"] else ("../?state=" + st)
    trs = "".join('<tr><td><a href="%s">%s</a></td><td>%s</td><td class="n"><strong>%s</strong></td>%s</tr>' % (
        e(href(r)), e(r["_name"]), e(r["city"]), fmt(r["readmission_ratio_overall"]),
        "".join('<td class="n">%s</td>' % (fmt(r[k]) or "n/r") for k, _ in CONDS)) for r in hs)
    ths = "".join('<th scope="col" class="n">%s</th>' % e(s) for s in SHORT)
    body = f"""<h1>{e(sn)} hospitals: 30-day readmission ratios</h1>
<p class="lead">{len(hs)} {e(sn)} hospital{"" if len(hs) == 1 else "s"} with a readmission ratio in Medicare's fiscal year 2026 data, in alphabetical order. Choose a hospital to see its figures.</p>
<p>{HOWTO} &ldquo;Overall&rdquo; is the average of the conditions Medicare reported for that hospital.</p>
<p class="btns"><a href="../?state={st}">Open {e(sn)} in the SafeStay tool</a><a href="./">All states</a><a href="../data/safestay_hospitals_v1.0.csv">Download the full table (CSV)</a></p>
<div class="wrap"><table>
<thead><tr><th scope="col">Hospital</th><th scope="col">City</th><th scope="col" class="n">Overall</th>{ths}</tr></thead>
<tbody>{trs}</tbody></table></div>
<p class="note">n/r means not reported. Medicare reports a ratio only when a hospital had enough eligible cases for that condition.</p>
"""
    ld = {"@type": "CollectionPage", "@id": BASE + path, "url": BASE + path, "name": title, "description": desc,
          "inLanguage": "en", "dateModified": TODAY,
          "about": {"@type": "State", "name": sn} if st != "DC" else {"@type": "AdministrativeArea", "name": sn},
          "isPartOf": {"@type": "WebSite", "name": "SafeStay Hospital Check", "url": BASE},
          "_crumbs": [("SafeStay Hospital Check", ""), ("Hospitals by state", "states/"), (sn, None)]}
    crumbs = [("SafeStay Hospital Check", "../"), ("Hospitals by state", "./"), (sn, None)]
    return path, page(path, title, desc, crumbs, body, ld, "../")

def states_index():
    path = "states/"
    title = "Hospital readmission ratios by state (Medicare FY2026) | SafeStay"
    desc = "Browse 30-day readmission ratios for 2,833 U.S. hospitals by state, from Medicare's fiscal year 2026 data. Free, no sign-up."
    lis = "".join('<li><a href="%s.html">%s</a><br/><span class="note">%d hospital%s</span></li>' % (
        st.lower(), e(STATES[st]), len(by_state[st]), "" if len(by_state[st]) == 1 else "s")
        for st in sorted(STATES, key=lambda s: STATES[s]))
    body = f"""<h1>Hospital readmission ratios by state</h1>
<p class="lead">2,833 U.S. hospitals in 50 states and the District of Columbia, with the 30-day readmission ratios Medicare published for fiscal year 2026.</p>
<p>{HOWTO}</p>
<ul class="grid">{lis}</ul>
<p class="btns"><a href="../">Search by hospital name or ZIP code</a><a href="../data/safestay_hospitals_v1.0.csv">Download the full table (CSV)</a><a href="../developers.html">Data notes for developers and AI agents</a></p>
"""
    ld = {"@type": "CollectionPage", "@id": BASE + path, "url": BASE + path, "name": title, "description": desc,
          "inLanguage": "en", "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "SafeStay Hospital Check", "url": BASE},
          "_crumbs": [("SafeStay Hospital Check", ""), ("Hospitals by state", None)]}
    return "states/index.html", page(path, title, desc, [("SafeStay Hospital Check", "../"), ("Hospitals by state", None)], body, ld, "../")

DICT = [("cms_facility_id", "Medicare's six-character facility ID (CCN). Keep it as text: leading zeros matter."),
 ("hospital_name", "Hospital name as CMS publishes it (capital letters)."), ("city, state, zip", "Location. State is the two-letter code."),
 ("hospital_type, ownership", "As published by CMS."), ("cms_star_rating", "CMS overall star rating, 1 to 5. Blank when CMS gives none."),
 ("readmission_ratio_overall", "Average of the condition ratios that CMS reported for the hospital."),
 ("overall_band", "Better than expected (overall below 0.97), Worse than expected (above 1.03), or About average."),
 ("conditions_reported", "How many of the six conditions have a ratio."),
 ("ratio_ami, ratio_hf, ratio_pn, ratio_copd, ratio_cabg, ratio_hip_knee", "CMS excess readmission ratio for heart attack, heart failure, pneumonia, COPD, heart bypass surgery, and hip or knee replacement. Blank when CMS reports none."),
 ("county_name", "County the hospital is in."),
 ("county_median_household_income_usd, county_uninsured_pct, county_rural_pct", "Public county statistics, for context only.")]

def developers_page(with_hospitals):
    path = "developers.html"
    title = "SafeStay data for developers and AI agents"
    desc = "Where the SafeStay hospital readmission table lives, what each column means, page address patterns, licence and how to cite."
    drows = "".join("<tr><td><code>%s</code></td><td>%s</td></tr>" % (e(a), e(b)) for a, b in DICT)
    hosp = ('<li>One hospital: <code>%shospitals/{cms_facility_id}.html</code>, for example <a href="hospitals/330101.html">hospitals/330101.html</a>.</li>' % BASE) if with_hospitals else ""
    body = f"""<h1>SafeStay data for developers and AI agents</h1>
<p class="lead">SafeStay Hospital Check publishes the 30-day readmission ratios that Medicare released for 2,833 U.S. hospitals (Hospital Readmissions Reduction Program, fiscal year 2026). Everything here is free to read, fetch and reuse with credit.</p>
<h2>Get the data</h2>
<ul>
<li>Full table, one row per hospital (CSV, about 0.5 MB): <a href="data/safestay_hospitals_v1.0.csv">{BASE}data/safestay_hospitals_v1.0.csv</a></li>
<li>Archived copy with a DOI: <a href="https://doi.org/{DOI}">https://doi.org/{DOI}</a> (Zenodo)</li>
<li>Kaggle copy: <a href="https://www.kaggle.com/datasets/rajatgoel19/safestay-us-hospital-readmission-ratios-fy2026">kaggle.com/datasets/rajatgoel19/safestay-us-hospital-readmission-ratios-fy2026</a></li>
<li>Methods (PDF): <a href="docs/SafeStay_methods_v1.0.pdf">{BASE}docs/SafeStay_methods_v1.0.pdf</a></li>
</ul>
<h2>Pages you can read without JavaScript</h2>
<ul>
<li>All states: <a href="states/">{BASE}states/</a></li>
<li>One state: <code>{BASE}states/{{two-letter code in lower case}}.html</code>, for example <a href="states/ny.html">states/ny.html</a>. Each state page lists every hospital with its overall ratio and its ratio for each condition.</li>
{hosp}
<li>The search tool on the home page needs JavaScript. It accepts links such as <code>{BASE}?state=NY</code> and <code>{BASE}?state=NY&amp;cond=HF</code>.</li>
</ul>
<h2>What each column means</h2>
<div class="wrap"><table><thead><tr><th scope="col">Column</th><th scope="col">Meaning</th></tr></thead><tbody>{drows}</tbody></table></div>
<h2>How to read a ratio</h2>
<p>{HOWTO} Ratios are CMS's own figures and are copied without change. The overall figure and the three labels are SafeStay's summary of them. A ratio describes a hospital's average result in Medicare data. It does not predict what will happen to any one patient, and this site is not medical advice.</p>
<h2>Licence and credit</h2>
<p>The table and the site's text are under the Creative Commons Attribution 4.0 licence (CC BY 4.0). The code is under the MIT licence. Please credit: {e(CITE)}.</p>
<h2>Crawlers</h2>
<p>All crawlers are welcome, including AI crawlers. There is no rate limit, but the CSV is the quickest way to get every hospital in one request. A site summary for language models is at <a href="https://rajatgoel.me/llms.txt">https://rajatgoel.me/llms.txt</a>.</p>
<h2>Contact</h2>
<p>Rajat Goel, <a href="https://rajatgoel.me/">rajatgoel.me</a>. If you use the table, the <a href="./#pro">Cite and data</a> section of the home page has a short form to tell us how.</p>
"""
    ld = {"@type": "WebPage", "@id": BASE + path, "url": BASE + path, "name": title, "description": desc,
          "inLanguage": "en", "dateModified": TODAY,
          "isPartOf": {"@type": "WebSite", "name": "SafeStay Hospital Check", "url": BASE},
          "author": {"@type": "Person", "name": "Rajat Goel", "url": "https://rajatgoel.me/"},
          "_crumbs": [("SafeStay Hospital Check", ""), ("Data for developers and AI agents", None)]}
    return path, page(path, title, desc, [("SafeStay Hospital Check", "./"), ("Data for developers and AI agents", None)], body, ld, "")

def write(root, path, text):
    p = os.path.join(root, path); os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w", encoding="utf-8", newline="\n").write(text)

def sitemap(urls):
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
            "".join("  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n" % (BASE + u, TODAY) for u in urls) + "</urlset>\n")

state_urls = ["states/"] + ["states/%s.html" % s.lower() for s in sorted(STATES)]
core = ["", "changelog.html", "docs/SafeStay_methods_v1.0.pdf"] + state_urls + ["developers.html"]
R = SRC
write(R, "css/static.css", CSS)
write(R, *states_index())
write(R, *developers_page(True))
for st in STATES: write(R, *state_page(st, True))
for r in rows: write(R, *hospital_page(r))
write(R, "sitemap.xml", sitemap(core + ["hospitals/%s.html" % r["_id"] for r in rows]))
print("hospitals", len(rows), "| states", len(STATES), "| sitemap", len(core) + len(rows))
