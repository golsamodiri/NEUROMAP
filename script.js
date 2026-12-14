const $ = id => document.getElementById(id);

// Coordinates are in the SVG viewBox (448 x 409.4), which has exactly the same
// aspect ratio as rat_skull_clean.png (1312 x 1199), so scale = 448/1312 = 0.3415.
const P = {
  // Reference landmarks (centres of the two suture-junction dots in the image)
  bregma: { x: 223.9, y: 183.9 },
  lambda: { x: 223.9, y: 291.3 },

  // CA1 / CA3 targets (midline x = 223.9)
  ca1Right: { x: 207.9, y: 226.5 },
  ca1Left:  { x: 242.4, y: 226.5 },

  ca3Right: { x: 193.4, y: 230 },
  ca3Left:  { x: 253.4, y: 230 },

  // Lateral ventricle targets: above CA1, below the upper suture, symmetric about the midline
  ventRight: { x: 200.65, y: 195.35 },
  ventLeft:  { x: 247.15, y: 195.35 }
};

let step = 1;
let vals = {};
let computed = null;
let currentMode = null;
let dvVals = {};   // typed DV inputs, kept so shared fields (DV zero) survive page switches


// ========================================
// MODES (one entry per page in the left menu)
// To add a new page later (e.g. entorhinal): add an entry here,
// then remove "disabled" from its button in index.html.
// ========================================

const MODES = {

  ca: {
    title: 'CA1 <span>&amp;</span> CA3',
    legend: [["c1", "CA1"], ["c3", "CA3"]],
    csv: "NeuroMap_CA1_CA3.csv",

    markers: [
      { name: "CA1", p: P.ca1Right, color: "#0c9d9b", anchor: "end",   dx: -7, dy: -5 },
      { name: "CA1", p: P.ca1Left,  color: "#0c9d9b", anchor: "start", dx:  7, dy: -5 },
      { name: "CA3", p: P.ca3Right, color: "#d79535", anchor: "end",   dx: -7, dy: 13 },
      { name: "CA3", p: P.ca3Left,  color: "#d79535", anchor: "start", dx:  7, dy: 13 }
    ],

    calc(v, diff) {

      // Original CA1 equations
      const ca1 = {
        name: "CA1",
        ap:  v.bAP - ((diff * 2.8) / 9),
        mlR: v.bML - ((diff * 1.8) / 9),
        mlL: v.bML + ((diff * 1.8) / 9)
      };

      // Original CA3 equations
      const ca3 = {
        name: "CA3",
        ap:  v.bAP - ((diff * 3.1) / 9),
        mlR: v.bML - ((diff * 3.1) / 9),
        mlL: v.bML + ((diff * 3.1) / 9)
      };

      return [ca1, ca3];
    },

    dvFields: [
      ["dvZero",   "DV zero"],
      ["dvLambda", "DV lambda"],
      ["dvCA1",    "CA1 DV from dura"],
      ["dvCA3",    "CA3 DV from dura"]
    ],

    calcDV(d) {

      const diff2 = d.dvLambda - d.dvZero;

      return {
        "CA1": d.dvCA1 - ((diff2 * 2.3) / 10),
        "CA3": d.dvCA3 - ((diff2 * 2.7) / 10)
      };
    }
  },

  ventricle: {
    title: 'Lateral <span>Ventricles</span>',
    legend: [["v", "Lateral ventricle"]],
    csv: "NeuroMap_Lateral_Ventricles.csv",

    markers: [
      { name: "LV", p: P.ventRight, color: "#3f6fe0", anchor: "end",   dx: -7, dy: -5 },
      { name: "LV", p: P.ventLeft,  color: "#3f6fe0", anchor: "start", dx:  7, dy: -5 }
    ],

    calc(v, diff) {

      // Ventricle equations (from the original Python script)
      const lv = {
        name: "Lateral ventricle",
        ap:  v.bAP - ((diff * 0.72) / 9.1),
        mlR: v.bML - ((diff * 1.8) / 9.1),
        mlL: v.bML + ((diff * 1.8) / 9.1)
      };

      return [lv];
    },

    dvFields: [
      ["dvZero",    "DV zero"],
      ["dvBregma",  "DV bregma"],
      ["dvVent",    "Ventricle DV on skull"]
    ],

    calcDV(d) {

      const diff = d.dvBregma - d.dvZero;

      return {
        "Lateral ventricle": d.dvVent - ((diff * 2.7) / 9.8)
      };
    }
  }

};


// ========================================
// CURSOR ANIMATION
// ========================================

function moveCursor(key) {

  const p = P[key];

  const g = $("cursor");
  const line = $("arrow");
  const head = $("arrowHead");
  const ring = $("focusRing");
  const dot = $("focusDot");

  g.classList.remove("hide");

  const sx = Number(dot.getAttribute("cx"));
  const sy = Number(dot.getAttribute("cy"));

  const ex = p.x;
  const ey = p.y;

  const begin = performance.now();
  const duration = 800;

  function tick(now) {

    let t = Math.min(1, (now - begin) / duration);

    let e = 1 - Math.pow(1 - t, 3);

    let x = sx + (ex - sx) * e;
    let y = sy + (ey - sy) * e;

    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);

    ring.setAttribute("cx", x);
    ring.setAttribute("cy", y);

    // Arrow points toward the selected landmark
    const startX = Math.min(390, x + 125);
    const startY = y - 48;

    line.setAttribute(
      "d",
      `M ${startX} ${startY} L ${x + 5} ${y - 2}`
    );

    head.setAttribute(
      "d",
      `M ${x + 5} ${y - 2}
       L ${x + 17} ${y - 10}
       L ${x + 18} ${y + 3} Z`
    );

    if (t < 1) {
      requestAnimationFrame(tick);
    }
  }

  requestAnimationFrame(tick);
}


// ========================================
// MODE SWITCHING (left menu)
// ========================================

function renderLegend() {

  const items = [["b", "Bregma"], ["l", "Lambda"]].concat(MODES[currentMode].legend);

  $("legend").innerHTML = items
    .map(([cls, name]) => `<span><i class="${cls}"></i>${name}</span>`)
    .join("");
}


function renderDvForm() {

  const m = MODES[currentMode];

  $("dvFields").innerHTML = m.dvFields.map(([key, label]) => `

    <label for="dv_${key}">
      ${label} <em>mm</em>
    </label>

    <input
      id="dv_${key}"
      data-key="${key}"
      type="number"
      step="any"
      placeholder="0.00"
      value="${dvVals[key] ?? ""}"
    >

  `).join("");
}


function setMode(key) {

  if (!MODES[key] || key === currentMode) return;

  currentMode = key;

  document.querySelectorAll(".menu-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mode === key);
  });

  const m = MODES[key];

  $("title").innerHTML = m.title;

  renderLegend();

  renderDvForm();

  // Clear previous results; typed input values are kept so the same
  // bregma / lambda numbers can be reused on the next page.
  computed = null;
  $("targetLayer").innerHTML = "";

  showStep(1);
}


$("menu").addEventListener("click", e => {

  const btn = e.target.closest(".menu-item");

  if (!btn || btn.disabled) return;

  setMode(btn.dataset.mode);

});


// ========================================
// STEP MANAGEMENT
// ========================================

function showStep(n) {

  step = n;

  $("panelTitle").textContent =
    n === 1 ? "Bregma" : "Lambda";

  $("bregmaInputs").classList.toggle("hide", n !== 1);

  $("lambdaInputs").classList.toggle("hide", n !== 2);

  $("back").classList.toggle("hide", n === 1);

  $("next").innerHTML =
    n === 1
      ? 'CONTINUE <b>→</b>'
      : 'CALCULATE <b>→</b>';

  $("entryPanel").classList.remove("hide");

  $("resultPanel").classList.add("hide");

  moveCursor(n === 1 ? "bregma" : "lambda");
}


// ========================================
// COORDINATE CALCULATION
// ========================================

function f(n) {
  return Number(n).toFixed(2);
}


function calculate() {

  const diff = vals.bAP - vals.lAP;

  if (!Number.isFinite(diff) || diff === 0) {

    alert(
      "Bregma AP and Lambda AP must be different values."
    );

    return;
  }

  const m = MODES[currentMode];

  computed = {
    mode: currentMode,
    cards: m.calc(vals, diff)
  };


  // Switch to results

  $("entryPanel").classList.add("hide");

  $("resultPanel").classList.remove("hide");

  drawTargets();

  renderResults();
}


// ========================================
// DISPLAY TARGETS ON THE SKULL
// ========================================

function drawTargets() {

  const g = $("targetLayer");

  g.innerHTML = "";

  MODES[computed.mode].markers.forEach(target => {

    const circle =
      document.createElementNS(
        "http://www.w3.org/2000/svg",
        "circle"
      );

    circle.setAttribute("cx", target.p.x);
    circle.setAttribute("cy", target.p.y);
    circle.setAttribute("r", 3.1);
    circle.setAttribute("fill", target.color);
    circle.setAttribute("class", "target");


    const label =
      document.createElementNS(
        "http://www.w3.org/2000/svg",
        "text"
      );

    label.setAttribute("x", target.p.x + target.dx);
    label.setAttribute("y", target.p.y + target.dy);
    label.setAttribute("text-anchor", target.anchor);
    label.setAttribute("class", "target-label");

    label.textContent = target.name;

    g.append(circle, label);

  });

}


// ========================================
// DISPLAY NUMERICAL RESULTS
// ========================================

function renderResults() {

  $("results").innerHTML = computed.cards.map(c => `

    <div class="res-card">

      <div class="res-head">
        <b>${c.name}</b>
      </div>

      <div class="res-line">
        AP:
        <strong>${f(c.ap)} mm</strong>
      </div>

      <div class="res-line">
        Right ML:
        <strong>${f(c.mlR)} mm</strong>
      </div>

      <div class="res-line">
        Left ML:
        <strong>${f(c.mlL)} mm</strong>
      </div>

      ${c.dv !== undefined ? `
      <div class="res-line">
        DV:
        <strong>${f(c.dv)} mm</strong>
      </div>` : ""}

    </div>

  `).join("");

}


// ========================================
// FORM SUBMISSION
// ========================================

$("form").addEventListener("submit", e => {

  e.preventDefault();


  // STEP 1: BREGMA

  if (step === 1) {

    const ap = $("bAP").value;

    const ml = $("bML").value;


    if (ap.trim() === "" || ml.trim() === "") {

      alert(
        "Please enter both Bregma AP and ML values."
      );

      return;
    }


    vals.bAP = Number(ap);

    vals.bML = Number(ml);


    if (
      !Number.isFinite(vals.bAP) ||
      !Number.isFinite(vals.bML)
    ) {
      alert("Please enter valid numerical values.");
      return;
    }


    showStep(2);

    return;
  }


  // STEP 2: LAMBDA

  if (step === 2) {

    const ap = $("lAP").value;


    if (ap.trim() === "") {

      alert(
        "Please enter Lambda AP."
      );

      return;
    }


    vals.lAP = Number(ap);


    if (!Number.isFinite(vals.lAP)) {

      alert("Please enter a valid numerical value.");

      return;
    }


    calculate();

  }

});


// ========================================
// DV CALCULATION (after the targets are displayed)
// ========================================

$("dvFields").addEventListener("input", e => {

  if (e.target.dataset.key) {
    dvVals[e.target.dataset.key] = e.target.value;
  }

});


$("dvForm").addEventListener("submit", e => {

  e.preventDefault();

  if (!computed) return;

  const m = MODES[computed.mode];

  const d = {};

  for (const [key, label] of m.dvFields) {

    const raw = $("dv_" + key).value.trim();

    if (raw === "" || !Number.isFinite(Number(raw))) {

      alert(`Please enter a valid value for "${label}".`);

      return;
    }

    d[key] = Number(raw);
  }

  const dv = m.calcDV(d);

  computed.cards.forEach(c => {
    c.dv = dv[c.name];
  });

  renderResults();

});


// ========================================
// BACK BUTTON
// ========================================

$("back").addEventListener("click", () => {

  showStep(1);

});


// ========================================
// RESTART
// ========================================

$("restart").addEventListener("click", () => {

  vals = {};

  computed = null;

  ["bAP", "bML", "lAP"].forEach(id => {

    $(id).value = "";

  });

  dvVals = {};

  renderDvForm();

  $("targetLayer").innerHTML = "";

  showStep(1);

});


// ========================================
// EXPORT CSV
// ========================================

$("csv").addEventListener("click", () => {

  const rows = [["Structure", "Hemisphere", "AP (mm)", "ML (mm)", "DV (mm)"]];

  computed.cards.forEach(c => {

    const dvText = c.dv === undefined ? "" : f(c.dv);

    rows.push([c.name, "Right", f(c.ap), f(c.mlR), dvText]);

    rows.push([c.name, "Left", f(c.ap), f(c.mlL), dvText]);

  });


  const blob = new Blob(

    [
      rows.map(row => row.join(",")).join("\n")
    ],

    {
      type: "text/csv;charset=utf-8"
    }

  );


  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;

  a.download = MODES[computed.mode].csv;

  a.click();

  URL.revokeObjectURL(url);

});


// ========================================
// INITIALIZE APPLICATION
// ========================================

setMode("ca");
