const PRIORITY_ITEMS = [
  "Rank-for-Rank Recall policy",
  "Promotional process",
  "Temporary assignments (TA)",
  "Hazard / specialty pay",
  "Sick leave",
  "Vacation / time off",
  "PPE and equipment",
  "Working hours / shift schedule",
  "Wages and step progression",
  "Staffing levels and minimum manning"
];

const RANKED_SECTIONS = [
  { title: "Assignments", groups: [{ field:"rank", label:"Rank" },{ field:"apparatus", label:"Apparatus Assignment" },{ field:"workedEngine", label:"Previously worked on engine company?" }] },
  { title: "R4R Experience", groups: [{ field:"reached288", label:"Reached 288-hour guarantee?" },{ field:"hoursWorked", label:"Hours worked this fiscal year" },{ field:"shortfallReason", label:"Reasons for shortfall", isMulti:true }] },
  { title: "The Apparatus Restriction", groups: [{ field:"awareRestriction", label:"Aware of apparatus restriction?" },{ field:"restrictionImpact", label:"How much the restriction limited R4R access" },{ field:"shiftsMissed", label:"Shifts missed — Hazmat / Rescue / Ladder / BC Aid" }] },
  { title: "The Double Standard", groups: [{ field:"awareTA", label:"Aware of cross-apparatus TA / Relocation?" },{ field:"taConsistency", label:"Same cross-apparatus logic should apply to R4R?" }] },
  { title: "Proposed Changes", groups: [{ field:"supportChange", label:"Support R4R across non-cert apparatus types?" },{ field:"priority", label:"Priority level for fixing the restriction" }] },
  { title: "Open Feedback — Ranked Members", isText:true, groups: [{ field:"biggestChange", label:"What change would make the biggest difference?" },{ field:"otherComments", label:"Additional comments" }] }
];

const FF1_SECTIONS = [
  { title: "Background", groups: [{ field:"yearsOnDept", label:"Years with MFD" },{ field:"apparatus", label:"Apparatus Assignment" },{ field:"hasTAd", label:"Have you TA'd to FF III?" }] },
  { title: "The R4R Policy & You", groups: [{ field:"r4rAwareness", label:"Familiarity with R4R program" },{ field:"everRelocated", label:"Ever relocated due to R4R?" },{ field:"relocationTime", label:"If relocated — was it around 7:30pm?" }] },
  { title: "Safety, Burden & Hardship", groups: [{ field:"crewSafety", label:"Feel safe with ranked member from different apparatus on your truck?" },{ field:"back12Burden", label:"Back-12 R4R increases burden on FF I personnel?" },{ field:"easierShifts", label:"Ranked members take back-12 because it's easier, adding FF I workload?" },{ field:"negativeImpact", label:"Negatively impacted by the current R4R policy?" }] },
  { title: "The Double Standard", groups: [{ field:"awareTAPolicy", label:"Aware FF Is can TA to FF III on any apparatus?" },{ field:"taExperience", label:"Have TA'd to FF III on different apparatus?" },{ field:"taDoubleStandard", label:"Ranked members should have same cross-apparatus freedom for R4R?" }] },
  { title: "Fairness & Voice", groups: [{ field:"policyFairness", label:"R4R policy accounts for FF I impact?" },{ field:"voiceWeight", label:"Junior member voice carries equal weight on policy?" },{ field:"comfortSpeakingUp", label:"Comfortable raising R4R concerns as junior member?" }] },
  { title: "Open Feedback — Firefighter Is", isText:true, groups: [{ field:"ff1Change", label:"What change would make the biggest difference for FF Is?" },{ field:"ff1Comments", label:"Additional comments" }] }
];

let rankedAgg = null, ff1Agg = null;

document.addEventListener("DOMContentLoaded", () => { loadResults(); setInterval(loadResults, 60000); });

async function loadResults() {
  try {
    const res = await fetch("/api/r4r-results.php", { cache: "no-store" });
    if (!res.ok) throw new Error("failed");
    const data = await res.json();
    rankedAgg = data.ranked; ff1Agg = data.ff1;
    renderAll();
    document.getElementById("last-updated").textContent = "Last updated: " + new Date().toLocaleTimeString();
  } catch {
    document.getElementById("results-container").innerHTML = `<div class="card"><p style="color:var(--red)">Could not load results. Try again in a minute.</p></div>`;
  }
}

function emptyCard() {
  return `<div class="card empty-results">
    <h2>No answers yet</h2>
    <p>Results show up here as soon as members answer. Be the first.</p>
    <a class="btn btn-primary" href="survey.html">Ranked survey</a>
    <a class="btn btn-teal" href="ff1-survey.html">Firefighter I survey</a>
  </div>`;
}

function renderAll() {
  document.getElementById("count-ranked").textContent = rankedAgg.n;
  document.getElementById("count-ff1").textContent    = ff1Agg.n;
  document.getElementById("count-total").textContent  = rankedAgg.n + ff1Agg.n;
  if (rankedAgg.n + ff1Agg.n === 0) { document.getElementById("results-container").innerHTML = emptyCard(); return; }
  document.getElementById("results-container").innerHTML = [
    rankedAgg.priorities.n3 + ff1Agg.priorities.n3 > 0 ? renderPriorityComparison() : "",
    rankedAgg.n ? renderSurveyBlocks("Ranked Member Results", RANKED_SECTIONS, rankedAgg, false) : "",
    ff1Agg.n ? renderSurveyBlocks("Firefighter I Results", FF1_SECTIONS, ff1Agg, true) : "",
  ].join("");
}

// ── Priority Top-3 Comparison ─────────────────────────────────────────────────
function rankCounts(agg, item) { return (agg.priorities.items || {})[item] || [0, 0, 0]; }
function top3Count(agg, item) { return rankCounts(agg, item).reduce((a, b) => a + b, 0); }

function renderPriorityComparison() {
  const rN = rankedAgg.priorities.n3, fN = ff1Agg.priorities.n3;
  const sorted = [...PRIORITY_ITEMS].sort((a, b) => (top3Count(rankedAgg, b) + top3Count(ff1Agg, b)) - (top3Count(rankedAgg, a) + top3Count(ff1Agg, a)));

  const rows = sorted.map(item => {
    const rCount = top3Count(rankedAgg, item), fCount = top3Count(ff1Agg, item);
    const rPct = rN > 0 ? Math.round((rCount / rN) * 100) : 0;
    const fPct = fN > 0 ? Math.round((fCount / fN) * 100) : 0;
    const [r1, r2, r3] = rankCounts(rankedAgg, item), [f1, f2, f3] = rankCounts(ff1Agg, item);
    const rankBreakdownR = rCount > 0 ? `<span style="font-size:11px;color:var(--light);font-weight:500;margin-left:8px">#1:${r1} #2:${r2} #3:${r3}</span>` : "";
    const rankBreakdownF = fCount > 0 ? `<span style="font-size:11px;color:var(--light);font-weight:500;margin-left:8px">#1:${f1} #2:${f2} #3:${f3}</span>` : "";
    return `
      <div class="priority-row">
        <div class="priority-name">${item}</div>
        <div class="priority-bar-row">
          <span class="priority-bar-label ranked-label">Ranked</span>
          <div class="priority-bar-track"><div class="priority-bar-fill bar-fill-navy" style="width:${rPct}%"></div></div>
          <span class="priority-pct ranked-pct">${rCount > 0 ? `${rPct}%${rankBreakdownR}` : "—"}</span>
        </div>
        <div class="priority-bar-row">
          <span class="priority-bar-label ff1-label">FF I</span>
          <div class="priority-bar-track"><div class="priority-bar-fill bar-fill-teal" style="width:${fPct}%"></div></div>
          <span class="priority-pct ff1-pct">${fCount > 0 ? `${fPct}%${rankBreakdownF}` : "—"}</span>
        </div>
      </div>`;
  }).join("");

  return `
    <div class="comparison-block">
      <div class="comparison-title">Top 3 Priority Comparison — Ranked vs. FF I</div>
      <div class="comparison-legend">
        <div class="legend-item"><div class="legend-dot legend-dot-navy"></div>Ranked Members (n=${rN})</div>
        <div class="legend-item"><div class="legend-dot legend-dot-teal"></div>Firefighter Is (n=${fN})</div>
      </div>
      <div style="font-size:12px;color:var(--light);font-style:italic;margin-bottom:18px">
        % who included each issue in their top 3. Sorted by combined selection. Shows rank breakdown (#1, #2, #3) per issue.
      </div>
      ${rows}
    </div>`;
}

// ── Survey Blocks ─────────────────────────────────────────────────────────────
function renderSurveyBlocks(header, sections, agg, isFF1) {
  const color = isFF1 ? "var(--teal)" : "var(--navy)";
  const fillCls = isFF1 ? "bar-fill-teal" : "bar-fill-navy";
  const blocks = sections.filter(sec => !sec.isText).map(sec =>
    `<div class="results-block"><div class="block-title" style="color:${color}">${sec.title}</div>${sec.groups.map(g => renderBarGroup(g, agg, fillCls)).join("")}</div>`
  ).join("");
  return `<div style="margin-bottom:4px">
    <div style="background:${color};color:#fff;padding:10px 18px;font-size:13px;font-weight:800;border-radius:10px 10px 0 0;margin-bottom:2px">
      ${header}<span style="font-weight:400;opacity:0.92;font-size:12px"> — ${agg.n} response${agg.n !== 1 ? "s" : ""}</span>
    </div></div>${blocks}`;
}

function renderBarGroup(g, agg, fillCls) {
  const counts = Object.entries((agg.fields || {})[g.field] || {}).sort((a, b) => b[1] - a[1]);
  const base = g.isMulti ? ((agg.answered || {})[g.field] || 0) : agg.n;
  const multiNote = g.isMulti ? `<span class="multi-note"> — select all that apply, % of ${base} respondents</span>` : "";
  const bars = counts.length === 0 ? `<p class="no-data">No responses yet</p>`
    : counts.map(([lbl, count]) => { const p = base > 0 ? Math.round((count/base)*100) : 0;
      return `<div class="result-row"><div class="result-row-top"><span class="result-row-option">${escHtml(lbl)}</span><span class="result-row-count">${count} <span class="pct">(${p}%)</span></span></div><div class="bar-bg"><div class="bar-fill ${fillCls}" style="width:${p}%"></div></div></div>`;
    }).join("");
  return `<div class="result-group"><div class="result-label">${g.label}${multiNote}</div>${bars}</div>`;
}

function escHtml(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
