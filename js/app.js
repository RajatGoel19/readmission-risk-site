/* SafeStay Hospital Check, patient-facing front-end
   Helps patients compare hospitals on avoidable 30-day readmissions, overall
   and by condition, using official CMS data. Plus a browser-side educational
   risk calculator. No data leaves the device. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const fmt = (x, d = 3) => (x == null || isNaN(x) ? "…" : Number(x).toFixed(d));
  $("#yr").textContent = "2026";

  const CONDITIONS = [
    { key: "ALL", label: "All conditions", ico: "🏥" },
    { key: "HF", label: "Heart failure", ico: "🫀" },
    { key: "PN", label: "Pneumonia", ico: "🫁" },
    { key: "COPD", label: "COPD / lung", ico: "🌬️" },
    { key: "AMI", label: "Heart attack", ico: "💔" },
    { key: "CABG", label: "Bypass surgery", ico: "🩺" },
    { key: "HIP_KNEE", label: "Hip / knee replacement", ico: "🦴" },
  ];
  let selectedCond = "ALL";
  let FAC = [];
  let nearMe = null;   // {lat, lon} once the user opts into geolocation
  // Anonymous engagement counters (never include search text or hospital names)
  const flags = {};
  const T = (n) => { try { if (window.track) window.track(n); } catch (e) {} };

  // Full state name -> 2-letter code, so "florida" and "FL" both work
  const STATE_CODES = { alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR",
    california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE", "district of columbia": "DC",
    florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN",
    iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD",
    massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO",
    montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
    "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH",
    oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
    "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA",
    washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "puerto rico": "PR" };

  function matchHospital(f, q) {
    const code = STATE_CODES[q];
    if (code) return f.state && f.state.toUpperCase() === code;       // full state name
    if (/^\d{3,5}$/.test(q)) return f.zip && f.zip.startsWith(q);      // ZIP, whole or prefix
    if (q.length === 2) return f.state && f.state.toLowerCase() === q; // 2-letter state code
    // Name or city. People search the place they live far more often than the
    // state they live in, and city was the single biggest gap in the old matcher.
    return (f.name && f.name.toLowerCase().includes(q))
        || (f.city && f.city.toLowerCase().includes(q));
  }

  // Great-circle distance in miles, for "near me". Runs on ZIP-centroid
  // coordinates shipped with the data, so no location ever leaves the browser.
  function milesBetween(lat1, lon1, lat2, lon2) {
    const R = 3958.8, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2
            + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  /* ---------- recent searches (localStorage, never any hospital data) ---------- */
  const RECENT_KEY = "recentSearches";
  function recentGet() {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").slice(0, 5); }
    catch (e) { return []; }
  }
  function recentAdd(q) {
    if (!q || q.length < 3) return;
    try {
      const list = recentGet().filter((x) => x.toLowerCase() !== q.toLowerCase());
      list.unshift(q);
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 5)));
    } catch (e) { /* private browsing, ignore */ }
  }

  // Reuse this script's ?v= tag to cache-bust the data files too, so a deploy
  // that changes facilities.json/results.json is picked up immediately.
  const _V = (((document.querySelector('script[src*="app.js"]') || {}).src) || "").match(/[?&]v=([^&]+)/);
  const load = (p) => fetch(p + (_V ? "?v=" + _V[1] : "")).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([load("data/results.json"), load("data/web_model.json"), load("data/facilities.json")])
    .then(([res, model, facilities]) => {
      if (res) renderEvidence(res);
      if (model) buildCalculator(model);
      if (facilities) { facilities.forEach((f, i) => (f._id = i)); FAC = facilities; wireLookup(); wireCompare(); fillHeroPreview(facilities); buildStateViz(facilities); }
    });

  function titleCase(s) {
    return String(s).toLowerCase().split(" ")
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ")
      .replace(/\b(Hca|Ucla|Ucsf|Nyu|Va|Llc|Ii|Iii|Iv)\b/g, (m) => m.toUpperCase());
  }
  function fillHeroPreview(facs) {
    const el = document.getElementById("hero-preview");
    if (!el) return;
    const MARQUEE = ["MAYO CLINIC HOSPITAL", "CLEVELAND CLINIC", "MASSACHUSETTS GENERAL", "STANFORD", "UCLA",
      "NYU LANGONE", "CEDARS-SINAI", "JOHNS HOPKINS", "DUKE UNIVERSITY", "NORTHWESTERN MEMORIAL", "HOUSTON METHODIST", "UCSF"];
    let pick = null;
    for (const m of MARQUEE) {
      const f = facs.find((x) => x.name && x.name.includes(m) && x.mean_err != null && x.mean_err < 0.99 && x.cond && Object.keys(x.cond).length >= 4);
      if (f) { pick = f; break; }
    }
    if (!pick) pick = facs.find((x) => x.mean_err != null && x.mean_err < 0.92 && x.cond && Object.keys(x.cond).length >= 4);
    if (!pick) return;
    const [bcls, blbl] = ratingBand(pick.mean_err);
    const order = [["HF", "Heart failure"], ["PN", "Pneumonia"], ["COPD", "COPD / lung"], ["HIP_KNEE", "Hip / knee"], ["AMI", "Heart attack"], ["CABG", "Bypass"]];
    const conds = order.filter(([k]) => pick.cond && pick.cond[k] != null).slice(0, 3);
    const bars = conds.map(([k, lbl]) => {
      const v = pick.cond[k], cls = ratingBand(v)[0];
      const w = Math.max(14, Math.min(100, Math.round((1.25 - v) / 0.45 * 100)));
      return `<div class="fc-cond"><span class="lbl">${lbl}</span><span class="fc-bar"><i class="${cls}" style="width:${w}%"></i></span><span class="fc-ratio">${v.toFixed(2)}</span></div>`;
    }).join("");
    el.innerHTML = `<div class="fc-head"><div><div class="fc-name">${titleCase(pick.name)}</div>
      <div class="fc-loc">${pick.state}${pick.star && pick.star !== "NA" ? " · ★" + pick.star : ""}</div></div>
      <span class="badge ${bcls}">${blbl}</span></div>
      <div class="fc-conds">${bars}</div>
      <div class="fc-foot"><span class="live-dot"></span> Official CMS Medicare data</div>`;
    el.removeAttribute("aria-hidden");
  }

  // ---- compare state ----
  const cmp = new Map();
  const CMP_NAMES = { OVERALL: "Overall", HF: "Heart failure", PN: "Pneumonia", COPD: "COPD / lung", AMI: "Heart attack", CABG: "Bypass surgery", HIP_KNEE: "Hip / knee replacement" };

  /* ---------- evidence / how-it-works numbers ---------- */
  function renderEvidence(res) {
    const robust = res.robust_cv || {};
    const overall = res.overall_model || {};
    const auc = robust.roc_auc_mean != null ? robust.roc_auc_mean : overall.cv_roc_auc;
    const ci = robust.ci95;
    const nh = res.n_hospitals;
    setText("h-nhosp", nh ? nh.toLocaleString() + "+" : "2,800+");
    setText("r-n", nh ? nh.toLocaleString() : "2,833");
    setText("r-auc", fmt(auc, 3));
    if (ci) setText("r-ci", `(95% CI ${fmt(ci[0], 2)}-${fmt(ci[1], 2)})`);
    const star = res.star_only_auc != null ? res.star_only_auc : 0.70;
    setText("r-star", fmt(star, 3));
    if (res.data_vintage) setText("foot-vintage", "Source: " + res.data_vintage);
  }
  function setText(id, t) { const e = document.getElementById(id); if (e) e.textContent = t; }

  /* ---------- hospital lookup (the patient centerpiece) ---------- */
  function ratingBand(ratio) {
    if (ratio == null || isNaN(ratio)) return ["na", "Not reported"];
    // Band the value AS DISPLAYED (2dp), not the raw one. The cutoffs sit at two
    // decimals, so deciding on the raw value let two hospitals both showing 1.03
    // carry opposite verdicts. Use the SAME toFixed(2) the cards print with, not
    // Math.round, or binary floating point reintroduces the mismatch on edge
    // values. Errs toward "About average" at the boundary.
    const r = Number(ratio.toFixed(2));
    if (r < 0.97) return ["better", "Better than expected"];
    if (r > 1.03) return ["worse", "Worse than expected"];
    return ["avg", "About average"];
  }
  function ratioFor(f, cond) {
    if (cond === "ALL") return f.mean_err;
    return f.cond && f.cond[cond] != null ? f.cond[cond] : null;
  }

  function wireLookup() {
    // condition selector
    const bar = $("#condbar");
    bar.innerHTML = CONDITIONS.map((c) =>
      `<button class="condbtn${c.key === "ALL" ? " active" : ""}" data-k="${c.key}"><span class="cbi">${c.ico}</span>${c.label}</button>`
    ).join("");
    bar.querySelectorAll(".condbtn").forEach((b) =>
      b.addEventListener("click", () => {
        selectedCond = b.dataset.k;
        bar.querySelectorAll(".condbtn").forEach((x) => x.classList.toggle("active", x === b));
        run();
      })
    );
    const inp = $("#search");
    const clr = $("#search-clear");
    let recentTimer = null;
    inp.addEventListener("input", () => {
      if (clr) clr.hidden = !inp.value;
      run();
      // Only remember a query once the user has stopped typing, otherwise every
      // keystroke becomes a "recent search".
      clearTimeout(recentTimer);
      recentTimer = setTimeout(() => recentAdd(inp.value.trim()), 1500);
    });
    if (clr) clr.addEventListener("click", () => { inp.value = ""; clr.hidden = true; nearMe = null; inp.focus(); run(); });

    // "Near me": browser geolocation, matched against ZIP-centroid coordinates
    // already in the data. Nothing is sent anywhere.
    const near = $("#near-me");
    if (near) near.addEventListener("click", () => {
      if (!navigator.geolocation) { near.textContent = "Location unavailable"; return; }
      const original = near.innerHTML;
      near.disabled = true; near.textContent = "Locating…";
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          nearMe = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          inp.value = ""; if (clr) clr.hidden = true;
          near.disabled = false; near.innerHTML = original;
          T("nearme"); run();
        },
        () => { near.disabled = false; near.innerHTML = original;
                alert("We could not get your location. You can search by city or ZIP code instead."); },
        { timeout: 10000, maximumAge: 300000 }
      );
    });
    // clickable example searches in the empty state
    $("#lookup-results").addEventListener("click", (e) => {
      if (e.target.closest("#near-clear")) { nearMe = null; run(); return; }
      const chip = e.target.closest(".qchip");
      if (!chip) return;
      nearMe = null;
      inp.value = chip.dataset.q; if (clr) clr.hidden = false;
      recentAdd(chip.dataset.q);
      run(); inp.focus();
    });
    run(); // render the empty state on load
  }

  function emptyState() {
    const chips = ["Cleveland Clinic", "Mayo Clinic", "Albany", "Chicago", "10021", "Texas"];
    const recent = recentGet();
    return `<div class="empty-state">
      <div class="empty-ico" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
      </div>
      <div class="empty-title">Search 2,800+ U.S. hospitals</div>
      <div class="empty-sub">Search by hospital name, city, ZIP code or state, or try one of these:</div>
      <div class="quick-chips">${chips.map((c) => `<button type="button" class="qchip" data-q="${c}">${c}</button>`).join("")}</div>
      ${recent.length ? `<div class="empty-sub recent-lbl">Recent searches</div>
      <div class="quick-chips">${recent.map((c) => `<button type="button" class="qchip recent" data-q="${c}">${c}</button>`).join("")}</div>` : ""}
      <details class="why-missing">
        <summary>Can't find your hospital?</summary>
        <p>This site covers the ${'2,833'} hospitals that report 30-day readmissions to Medicare. A hospital
        will not appear if it does not report them, which usually means one of these:</p>
        <ul>
          <li><strong>Too few Medicare cases.</strong> Medicare only publishes a measure when a hospital
            treats enough patients for the figure to be reliable, generally at least 25 in the period.
            Smaller and rural hospitals often fall below that for some or all conditions.</li>
          <li><strong>Children's hospitals</strong>, which treat few Medicare patients.</li>
          <li><strong>Psychiatric, rehabilitation and long-term care hospitals</strong>, which are measured
            under separate Medicare programmes.</li>
          <li><strong>Critical access hospitals</strong>, which are exempt from this reporting requirement.</li>
          <li><strong>Military and Veterans Affairs hospitals</strong>, which report quality separately.</li>
        </ul>
        <p>A hospital missing from this site is <strong>not</strong> a sign that it performs badly. It means
        Medicare has not published a readmission figure we can show you. You can check it directly on
        <a href="https://www.medicare.gov/care-compare/" target="_blank" rel="noopener">Medicare Care Compare</a>.</p>
      </details>
    </div>`;
  }

  function run() {
    const out = $("#lookup-results");
    const q = $("#search").value.trim().toLowerCase();
    if (q.length < 2 && !nearMe) {
      out.innerHTML = emptyState();
      return;
    }
    if (!flags.search) { flags.search = 1; T("search"); }
    let hits, nearNote = "";
    if (nearMe && q.length < 2) {
      // Nearest first, within 100 miles. Hospitals without coordinates (about
      // 4%, mostly newer ZIPs absent from the census file) cannot be placed.
      hits = FAC.filter((f) => f.lat != null)
                .map((f) => ({ f, d: milesBetween(nearMe.lat, nearMe.lon, f.lat, f.lon) }))
                .filter((x) => x.d <= 100)
                .sort((a, b) => a.d - b.d)
                .slice(0, 40)
                .map((x) => { x.f._mi = Math.round(x.d); return x.f; });
      nearNote = `<div class="near-note">Showing the ${hits.length} closest hospitals within 100 miles.
        Your location stayed in your browser. <button type="button" class="linkbtn" id="near-clear">Clear</button></div>`;
      if (!hits.length) {
        out.innerHTML = `<div class="row muted"><span>No hospitals with reported readmissions within 100 miles. Try searching by state.</span></div>`;
        return;
      }
    } else {
      hits = FAC.filter((f) => matchHospital(f, q));
      if (!hits.length) {
        out.innerHTML = `<div class="row muted"><span>No hospitals match “${q}”. Try a hospital name, city, ZIP code, or your state's 2-letter code.</span></div>`;
        return;
      }
    }
    // sort safest-first by the selected condition; un-reported sink to the bottom
    const byDistance = !!(nearMe && q.length < 2);
    hits = hits.map((f) => ({ f, r: ratioFor(f, selectedCond) }));
    if (!byDistance) {
      hits = hits.sort((a, b) => {
        if (a.r == null && b.r == null) return 0;
        if (a.r == null) return 1;
        if (b.r == null) return -1;
        return a.r - b.r;
      });
    }
    hits = hits.slice(0, 40);

    const condLabel = CONDITIONS.find((c) => c.key === selectedCond).label;
    out.innerHTML = nearNote + hits
      .map(({ f, r }) => {
        const [cls, lbl] = ratingBand(r);
        const star = f.star && f.star !== "NA" ? "★" + String(f.star) : "no star rating";
        const place = f.city ? `${f.city}, ${f.state}` : f.state;
        const dist = f._mi != null ? ` · ${f._mi} mi away` : "";
        const ratioTxt = r == null
          ? (selectedCond === "ALL" ? "" : `not reported for ${condLabel.toLowerCase()}`)
          : `readmission ratio ${r.toFixed(2)}${r > 1 ? " (above 1.0)" : ""}`;
        const ai = f.risk_prob != null ? `<div class="aiscore">AI risk score ${Math.round(f.risk_prob * 100)}%</div>` : "";
        // Nursing credentials shown for EVERY hospital, right in the top lines
        const credLine = `<div class="hosp-meta hosp-creds">`
          + `<span class="cred-mini magnet ${f.magnet ? "yes" : "no"}" title="${f.magnet ? "ANCC Magnet recognized for nursing excellence" : "Not Magnet recognized"}">${f.magnet ? "✦ Magnet" : "✗ Magnet"}</span>`
          + `<span class="cred-mini pathway ${f.pathway ? "yes" : "no"}" title="${f.pathway ? "ANCC Pathway to Excellence" : "Not Pathway certified"}">${f.pathway ? "✓ Pathway" : "✗ Pathway"}</span>`
          + `</div>`;
        return `<details class="hosp">
          <summary>
            <div><strong>${f.name}</strong>
              <div class="hosp-meta">${place} · ${f.type || ""} · ${star}${dist}</div>
              <div class="hosp-meta">${ratioTxt}</div>
              ${credLine}
            </div>
            <div style="text-align:right"><span class="badge ${cls}">${lbl}</span>${ai}
              <button type="button" class="cmp-btn${cmp.has(f._id) ? " on" : ""}" data-k="${f._id}">${cmp.has(f._id) ? "✓ Comparing" : "+ Compare"}</button>
              <div class="expand-hint">by condition ▾</div></div>
          </summary>
          <div class="cond-grid">${condBreakdown(f)}</div>
        </details>`;
      })
      .join("");
  }

  // Per-condition mini-breakdown shown when a hospital row is expanded
  function condBreakdown(f) {
    const NAMES = { HF: "Heart failure", PN: "Pneumonia", COPD: "COPD / lung", AMI: "Heart attack", CABG: "Bypass surgery", HIP_KNEE: "Hip / knee replacement" };
    const rows = Object.keys(NAMES).map((k) => {
      const v = f.cond && f.cond[k] != null ? f.cond[k] : null;
      const [cls, lbl] = ratingBand(v);
      const val = v == null ? "not reported" : `ratio ${v.toFixed(2)}`;
      return `<div class="cond-item"><span class="cond-name">${NAMES[k]}</span>
        <span class="cond-right"><span class="cond-val">${val}</span><span class="badge ${cls}">${lbl}</span></span></div>`;
    }).join("");
    let ctx = "";
    if (f.ctx && (f.ctx.income != null || f.ctx.uninsured != null)) {
      const bits = [];
      if (f.ctx.income != null) bits.push(`median income $${f.ctx.income.toLocaleString()}`);
      if (f.ctx.uninsured != null) bits.push(`${f.ctx.uninsured}% uninsured`);
      if (f.ctx.rural != null) bits.push(`${f.ctx.rural}% rural`);
      ctx = `<div class="cond-ctx">Community it serves: ${bits.join(" · ")}</div>`;
    }
    // County-level designation aggregates were removed at ANCC's request
    // (the public directory we match against is known to be incomplete,
    // so we do not publish shares derived from it).
    const cty = "";
    return rows + ctx + cty;
  }

  /* ---------- interactive national state heatmap ---------- */
  const STATE_NAMES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico" };

  function lerpColor(t) {
    // 0 -> blue, 0.5 -> slate, 1 -> burnt orange (colour-blind safe, all dark enough for white text)
    const stops = [[14, 90, 138], [90, 112, 136], [168, 72, 15]];
    t = Math.max(0, Math.min(1, t));
    const seg = t < 0.5 ? 0 : 1, lt = t < 0.5 ? t / 0.5 : (t - 0.5) / 0.5;
    const a = stops[seg], b = stops[seg + 1];
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * lt)).join(",")})`;
  }

  function buildStateViz(facs) {
    const grid = document.getElementById("state-grid");
    if (!grid) return;
    const by = {};
    facs.forEach((f) => { if (f.state) (by[f.state] = by[f.state] || []).push(f); });
    let stats = Object.entries(by).map(([st, list]) => {
      const risks = list.map((f) => f.risk_prob).filter((x) => x != null);
      const errs = list.map((f) => f.mean_err).filter((x) => x != null);
      return {
        st, n: list.length,
        avg: risks.length ? risks.reduce((a, b) => a + b, 0) / risks.length : 0.5,
        worseShare: errs.length ? errs.filter((e) => e >= 1).length / errs.length : 0,
        magnet: list.filter((f) => f.magnet).length,
        pathway: list.filter((f) => f.pathway).length,
      };
    }).filter((s) => s.n >= 3 && STATE_NAMES[s.st]);
    // Order and colour by the SAME quantity the tile prints, otherwise the grid
    // reads as unsorted: a state labelled 82% would sit behind one labelled 68%.
    const vals = stats.map((s) => s.worseShare);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    stats.sort((a, b) => b.worseShare - a.worseShare);
    const detail = document.getElementById("state-detail");
    const show = (s) => {
      if (detail) detail.innerHTML = `<b>${STATE_NAMES[s.st]}</b>: ${s.n} hospitals · `
        + `<b>${Math.round(s.worseShare * 100)}%</b> readmit worse than expected · `
        + `model risk index <b>${Math.round(s.avg * 100)}</b> · `
        + `Tap to see its hospitals.`;
    };
    grid.innerHTML = stats.map((s) => {
      const t = hi > lo ? (s.worseShare - lo) / (hi - lo) : 0.5;
      return `<button class="state-tile" data-st="${s.st}" style="background:${lerpColor(t)}"
        aria-label="${STATE_NAMES[s.st]}, ${Math.round(s.worseShare * 100)} percent worse than expected">
        <span class="st-code">${s.st}</span><span class="st-val">${Math.round(s.worseShare * 100)}%</span></button>`;
    }).join("");
    grid.querySelectorAll(".state-tile").forEach((b) => {
      const s = stats.find((x) => x.st === b.dataset.st);
      b.addEventListener("mouseenter", () => show(s));
      b.addEventListener("focus", () => show(s));
      b.addEventListener("click", () => {
        const inp = document.getElementById("search");
        inp.value = b.dataset.st; inp.dispatchEvent(new Event("input"));
        const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
        document.getElementById("find").scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
        if (window.track) window.track("state-" + b.dataset.st);
      });
    });
    if (stats.length && detail) show(stats[Math.floor(stats.length / 2)]);
  }

  /* ---------- educational "what makes a hospital safer" calculator ---------- */
  function buildCalculator(model) {
    const wrap = $("#calc-fields");
    if (!wrap) return;
    const META = {
      hcahps_discharge_info: { label: "How well the hospital explains discharge &amp; home care", min: 72, max: 94, def: 86, step: 1 },
      hcahps_recommend: { label: "Share of patients who would recommend the hospital", min: 72, max: 96, def: 87, step: 1 },
      mort_hwm: { label: "Hospital-wide death rate (lower is better)", min: 2.8, max: 5.8, def: 4.1, step: 0.1 },
      log_volume: { label: "How many patients the hospital treats", kind: "volume", min: 50, max: 5000, def: 660, step: 50 },
    };
    const state = {};
    model.numeric.forEach((f) => {
      const m = META[f.name] || { label: f.name, min: 0, max: 100, def: f.median, step: 1 };
      state[f.name] = m.def;
      const id = "f_" + f.name;
      const el = document.createElement("div");
      el.className = "field";
      el.innerHTML = `<label>${m.label}: <span class="rangeval" id="${id}_v"></span></label>
        <input type="range" id="${id}" min="${m.min}" max="${m.max}" step="${m.step}" value="${m.def}"/>`;
      wrap.appendChild(el);
      const input = el.querySelector("input");
      const show = () => { document.getElementById(id + "_v").textContent = m.step < 1 ? state[f.name].toFixed(2) : Math.round(state[f.name]).toLocaleString(); };
      input.addEventListener("input", () => { if (!flags.calc) { flags.calc = 1; T("calculator"); } state[f.name] = parseFloat(input.value); show(); compute(); });
      show();
    });
    model.categorical.forEach((c) => {
      if (c.name !== "ownership") return;
      const field = document.createElement("div");
      field.className = "field";
      const opts = Object.keys(c.levels);
      const def = opts.includes("Voluntary non-profit - Private") ? "Voluntary non-profit - Private" : opts[0];
      state[c.name] = def;
      field.innerHTML = `<label>Hospital ownership type</label><select id="sel_${c.name}">${opts.map((o) => `<option ${o === def ? "selected" : ""}>${o}</option>`).join("")}</select>`;
      wrap.appendChild(field);
      field.querySelector("select").addEventListener("change", (e) => { state[c.name] = e.target.value; compute(); });
    });

    function compute() {
      let z = model.intercept;
      model.numeric.forEach((f) => {
        let v = state[f.name];
        if (f.name === "log_volume") v = Math.log1p(v);
        z += f.coef * ((v - f.mean) / f.scale);
      });
      model.categorical.forEach((c) => { if (state[c.name] != null) z += c.levels[state[c.name]] || 0; });
      renderGauge(1 / (1 + Math.exp(-z)));
    }
    compute();
  }

  /* ---------- compare hospitals ---------- */
  function wireCompare() {
    // toggle a hospital in/out of the compare set (without expanding the row)
    $("#lookup-results").addEventListener("click", (e) => {
      const btn = e.target.closest(".cmp-btn");
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      const id = +btn.dataset.k;
      if (cmp.has(id)) cmp.delete(id);
      else {
        if (cmp.size >= 4) { flash("You can compare up to 4 hospitals."); return; }
        cmp.set(id, FAC[id]);
      }
      btn.classList.toggle("on", cmp.has(id));
      btn.textContent = cmp.has(id) ? "✓ Comparing" : "+ Compare";
      updateBar();
    });
    $("#compare-view").addEventListener("click", showCompare);
    $("#compare-clear").addEventListener("click", () => {
      cmp.clear();
      document.querySelectorAll(".cmp-btn.on").forEach((b) => { b.classList.remove("on"); b.textContent = "+ Compare"; });
      updateBar();
    });
    $("#compare-close").addEventListener("click", () => ($("#compare-modal").hidden = true));
    $("#compare-modal").addEventListener("click", (e) => { if (e.target.id === "compare-modal") e.target.hidden = true; });
  }

  function updateBar() {
    const bar = $("#compare-bar");
    if (!bar) return;
    bar.hidden = cmp.size === 0;
    $("#compare-count").textContent = `${cmp.size} hospital${cmp.size === 1 ? "" : "s"} selected`;
    $("#compare-view").disabled = cmp.size < 2;
  }

  function showCompare() {
    if (cmp.size < 2) return;
    T("compare");
    const hs = [...cmp.values()];
    const rowFor = (key) => {
      const cells = hs.map((f) => {
        const v = key === "OVERALL" ? f.mean_err : (f.cond && f.cond[key] != null ? f.cond[key] : null);
        const [cls, lbl] = ratingBand(v);
        const val = v == null ? "" : `<div class="cond-val">ratio ${v.toFixed(2)}</div>`;
        return `<td><span class="badge ${cls}">${lbl}</span>${val}</td>`;
      }).join("");
      return `<tr><th>${CMP_NAMES[key]}</th>${cells}</tr>`;
    };
    const head = hs.map((f) => `<th>${f.name}<div class="hosp-meta">${f.state} · ${f.star && f.star !== "NA" ? "★" + f.star : "no star"}</div></th>`).join("");
    const body = ["OVERALL", "HF", "PN", "COPD", "AMI", "CABG", "HIP_KNEE"].map(rowFor).join("");
    $("#compare-content").innerHTML = `<table class="cmp-table"><thead><tr><th>Readmissions</th>${head}</tr></thead><tbody>${body}</tbody></table>
      <p class="muted" style="font-size:.8rem;margin-top:12px">Lower is better. "Ratio" is the official Medicare Excess Readmission Ratio; below 1.0 means fewer readmissions than expected. Blank cells were not reported.</p>`;
    $("#compare-modal").hidden = false;
  }

  let flashT;
  function flash(msg) {
    let el = $("#flash");
    if (!el) { el = document.createElement("div"); el.id = "flash"; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add("show");
    clearTimeout(flashT); flashT = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function renderGauge(p) {
    const pct = Math.round(p * 100);
    setText("g-pct", pct + "%");
    const arc = $("#g-arc");
    if (arc) {
      const L = arc.getTotalLength();
      arc.style.strokeDasharray = L;
      arc.style.strokeDashoffset = L * (1 - Math.max(0, Math.min(1, p)));
      const t = Math.max(0, Math.min(1, (p - 0.35) / 0.35)); // 0.35..0.70 -> 0..1
      const pair = t < 0.5 ? [[14, 90, 138], [90, 112, 136]] : [[90, 112, 136], [168, 72, 15]];
      const lt = t < 0.5 ? t / 0.5 : (t - 0.5) / 0.5;
      arc.style.stroke = `rgb(${pair[0].map((v, i) => Math.round(v + (pair[1][i] - v) * lt)).join(",")})`;
    }
    const band = $("#g-band");
    if (band) {
      band.classList.remove("risklow", "riskmod", "riskhigh");
      if (p < 0.45) { band.textContent = "Lower risk"; band.classList.add("risklow"); }
      else if (p < 0.6) { band.textContent = "Moderate risk"; band.classList.add("riskmod"); }
      else { band.textContent = "Higher risk"; band.classList.add("riskhigh"); }
    }
  }
})();
