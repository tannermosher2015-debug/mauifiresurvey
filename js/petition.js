(function () {
  var API = "/api/petition";
  var DONE_KEY = "petition_step_done";
  var form = document.getElementById("pt-form");
  var err = document.getElementById("pt-error");
  var btn = document.getElementById("pt-submit");
  var done = document.getElementById("pt-done");

  function pct(n, total) { return total ? "(" + Math.round((n / total) * 100) + "%)" : ""; }

  function render(t) {
    var total = t.total || 0;
    var pie = document.getElementById("pt-pie");
    var yesDeg = total ? (t.yes / total) * 360 : 0;
    // conic-gradient draws 100% and 0% cleanly, unlike an SVG arc.
    pie.style.background = total
      ? "conic-gradient(var(--yes) 0deg " + yesDeg + "deg, var(--no) " + yesDeg + "deg 360deg)"
      : "";
    pie.setAttribute("aria-label", total
      ? "Pie chart: " + t.yes + " Yes and " + t.no + " No out of " + total + " signatures"
      : "Pie chart: no signatures yet");
    document.getElementById("pt-yes").textContent = t.yes;
    document.getElementById("pt-no").textContent = t.no;
    document.getElementById("pt-yes-pct").textContent = pct(t.yes, total);
    document.getElementById("pt-no-pct").textContent = pct(t.no, total);
    document.getElementById("pt-status").textContent = total
      ? total + (total === 1 ? " signature so far." : " signatures so far.")
      : "No signatures yet. Be the first.";
    var list = document.getElementById("pt-supporters");
    list.textContent = "";
    (t.supporters || []).forEach(function (name) {
      var li = document.createElement("li");
      li.textContent = name; // textContent, never innerHTML: names are user input
      list.appendChild(li);
    });
  }

  function load() {
    fetch(API, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(render)
      .catch(function () {
        document.getElementById("pt-status").textContent = "The tally could not load. Refresh the page to try again.";
      });
  }

  function showDone() {
    form.hidden = true;
    done.hidden = false;
    done.focus();
  }

  if (localStorage.getItem(DONE_KEY)) showDone();

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.textContent = "";
    var first = form.first.value.trim();
    var last = form.last.value.trim();
    var picked = form.querySelector('input[name="answer"]:checked');
    if (!first || !last) { err.textContent = "Please enter your first and last name."; return; }
    if (!picked) { err.textContent = "Please pick Yes or No."; return; }
    btn.disabled = true;
    btn.textContent = "Signing...";
    fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ first: first, last: last, answer: picked.value })
    })
      .then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.body.error || "Could not save your signature. Please try again.");
        localStorage.setItem(DONE_KEY, "1");
        render(res.body);
        showDone();
        if (res.body.already) {
          done.querySelector("h3").textContent = "That name already signed.";
          done.querySelector("p").textContent = "Each name counts one time. Your first signature stands.";
        }
      })
      .catch(function (e2) {
        err.textContent = e2.message;
        btn.disabled = false;
        btn.textContent = "Sign the petition";
      });
  });

  load();
  setInterval(load, 30000);
})();
