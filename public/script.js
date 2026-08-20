// =========================
// SOIL ANALYSIS BOX — script.js
// =========================
let lastSensorData = null;

// ---- Map / sample points ----
let miniMap = null;
let miniMarker = null;
let samples = [];
let selectedSampleId = null;

document.addEventListener('DOMContentLoaded', () => {
  // ===================== MENU =====================
  const menuToggle = document.getElementById("mobile-menu");
  const navLinks = document.querySelector(".nav-links");

  menuToggle.addEventListener("click", () => {
    navLinks.classList.toggle("open");
  });

  document.querySelectorAll(".nav-links a").forEach((item) => {
    item.addEventListener("click", () => {
      navLinks.classList.remove("open");
    });
  });

  // ===================== SIDEBAR + BOXES (Show More / Show Less) =====================
  const sidebarLinks = document.querySelectorAll(".sidebar .menu a");
  const parameterSection = document.getElementById("parameter");
  const boxes = document.querySelectorAll(".parameter .box");
  const toggleViewBtn = document.getElementById("toggleViewBtn");

  let singleView = true;

  // Apply current state to ALL boxes — set both class AND inline style
  // so it doesn't fully depend on CSS load order (avoids "won't collapse back" bug).
  function applyBoxVisibility(activeId) {
    boxes.forEach(box => {
      const title = box.querySelector("h3.title");
      const isTarget = title && title.id === activeId;

      if (singleView) {
        box.classList.toggle("active", isTarget);
        box.style.display = isTarget ? "flex" : "none";
      } else {
        box.classList.remove("active");
        box.style.display = "flex";
      }
    });
  }

  function showBoxById(id) {
    if (singleView) {
      applyBoxVisibility(id);
    } else {
      boxes.forEach(box => {
        const title = box.querySelector("h3.title");
        if (title && title.id === id) {
          title.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    }
  }

  sidebarLinks.forEach(link => {
    link.addEventListener("click", e => {
      e.preventDefault();
      const id = link.getAttribute("href").substring(1);
      showBoxById(id);
    });
  });

  if (toggleViewBtn) {
    toggleViewBtn.addEventListener("click", () => {
      singleView = !singleView;
      parameterSection.classList.toggle("single-view", singleView);
      const text = toggleViewBtn.querySelector(".text");
      const icon = toggleViewBtn.querySelector(".icon");

      if (singleView) {
        text.textContent = "Show More";
        icon.textContent = "▼";
        const firstId = boxes[0]?.querySelector("h3.title")?.id;
        applyBoxVisibility(firstId);
        // Smoothly scroll back to the top of the sensor section so the collapse is visible
        parameterSection.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        text.textContent = "Show Less";
        icon.textContent = "▲";
        applyBoxVisibility(null);
      }
    });
  }

  // Initial state: collapsed, only show the first box
  parameterSection?.classList.add("single-view");
  const initialId = boxes[0]?.querySelector("h3.title")?.id;
  applyBoxVisibility(initialId);

  // ===================== SOIL SENSORS =====================

  // --- Chart helper ---
  function createChart(canvasId, label, color, min, max) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    return new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [{
          label,
          data: [],
          borderColor: color,
          backgroundColor: color.replace('1)', '0.2)'),
          fill: true,
          tension: 0.3,
          pointRadius: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { min, max } }
      }
    });
  }

  // --- Format UTC+0 → UTC+7 ---
  function formatTimeUTC7(utcString) {
    const d = new Date(utcString);
    d.setHours(d.getHours() + 7);
    const day = d.toLocaleDateString("en-US", { weekday: "short" });
    const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `${day}, ${time}`;
  }

  // --- Create charts (NPK + soil only) ---
  const charts = {
    N: createChart("chartN", "Nitrogen (mg/kg)", "rgba(75,192,192,1)", 0, 200),
    P: createChart("chartP", "Phosphorus (mg/kg)", "rgba(153,102,255,1)", 0, 100),
    K: createChart("chartK", "Potassium (mg/kg)", "rgba(255,159,64,1)", 0, 100),
    "soil-temperature": createChart("chartSoilTemp", "Soil Temperature (°C)", "rgba(255,99,71,1)", 0, 50),
    "soil-moisture": createChart("chartSoilMoisture", "Soil Moisture (%)", "rgba(60,179,113,1)", 0, 100),
  };

  let lastTimestamp = null;

  // --- Load history ---
  async function loadHistory() {
    try {
      const res = await fetch("/api/data/history");
      const rows = await res.json();
      rows.reverse().forEach(r => {
        const time = formatTimeUTC7(r.timestamp);
        for (let key in charts) {
          if (charts[key]) {
            charts[key].data.labels.push(time);
            charts[key].data.datasets[0].data.push(r[key]);
          }
        }
      });
      for (let key in charts) charts[key]?.update();
      if (rows.length) lastTimestamp = rows[rows.length - 1].timestamp;
    } catch (err) {
      console.error("History load error:", err);
    }
  }

  // --- Realtime update via polling (no socket.io) ---
  async function fetchLatest() {
    try {
      const res = await fetch("/api/data/latest");
      const data = await res.json();
      if (!data) return;
      if (data.timestamp !== lastTimestamp) {
        updateChartsAndUI(data);
        lastTimestamp = data.timestamp;
      }
    } catch (err) {
      console.error("Fetch latest error:", err);
    }
  }

  // --- Update UI + charts ---
  function updateChartsAndUI(data) {
    if (!data) return;

    const time = formatTimeUTC7(data.timestamp);
    document.getElementById("NValue").textContent = data.N + " mg/Kg";
    document.getElementById("PValue").textContent = data.P + " mg/Kg";
    document.getElementById("KValue").textContent = data.K + " mg/Kg";
    document.getElementById("soilTempValue").textContent = data["soil-temperature"] + " °C";
    document.getElementById("soilMoistureValue").textContent = data["soil-moisture"] + " %";

    for (let key in charts) {
      if (charts[key]) {
        charts[key].data.labels.push(time);
        charts[key].data.datasets[0].data.push(data[key]);
        if (charts[key].data.labels.length > 10) {
          charts[key].data.labels.shift();
          charts[key].data.datasets[0].data.shift();
        }
        charts[key].update();
      }
    }
  }
  loadHistory();
  setInterval(fetchLatest, 5000);

  // ===================== GENERIC THRESHOLDS (not plant-specific) =====================
  const GENERIC_THRESHOLDS = {
    "soil-temperature": [
      { min: -Infinity, max: 15, text: "Too low", color: "#ff3860", code: 3, recommendation: "Soil temperature is quite low, may affect nutrient uptake by roots" },
      { min: 15, max: 18, text: "Slightly low", color: "#ffdd57", code: 1, recommendation: "Keep monitoring; consider covering soil to retain warmth" },
      { min: 18, max: 30, text: "Normal", color: "#48c774", code: 0, recommendation: "Soil temperature is favorable for most crops" },
      { min: 30, max: 35, text: "Slightly high", color: "#ff9f43", code: 2, recommendation: "Consider shading and cooling irrigation around midday" },
      { min: 35, max: Infinity, text: "Too high", color: "#b71c1c", code: 4, recommendation: "Soil temperature is too high, apply shading and cooling irrigation now" }
    ],
    "soil-moisture": [
      { min: -Infinity, max: 40, text: "Dry", color: "#ff3860", code: 3, recommendation: "Soil is dry, additional irrigation is recommended soon" },
      { min: 40, max: 55, text: "Slightly dry", color: "#ffdd57", code: 1, recommendation: "Consider increasing irrigation frequency" },
      { min: 55, max: 75, text: "Normal", color: "#48c774", code: 0, recommendation: "Soil moisture is suitable for most crops" },
      { min: 75, max: 85, text: "Slightly wet", color: "#ff9f43", code: 2, recommendation: "Reduce irrigation, check drainage" },
      { min: 85, max: Infinity, text: "Too wet", color: "#b71c1c", code: 4, recommendation: "Soil is too wet, improve drainage to prevent root rot" }
    ],
    N: [
      { min: -Infinity, max: 15, text: "Low", color: "#ffdd57", code: 1, recommendation: "Nitrogen level is low, consider adding nitrogen fertilizer" },
      { min: 15, max: 60, text: "Medium - Good", color: "#48c774", code: 0, recommendation: "Nitrogen level is suitable for most crops" },
      { min: 60, max: Infinity, text: "High", color: "#ff9f43", code: 2, recommendation: "Nitrogen level is quite high, limit further fertilizing to avoid excess" }
    ],
    P: [
      { min: -Infinity, max: 10, text: "Low", color: "#ffdd57", code: 1, recommendation: "Phosphorus level is low, consider adding phosphorus fertilizer" },
      { min: 10, max: 45, text: "Medium - Good", color: "#48c774", code: 0, recommendation: "Phosphorus level is suitable" },
      { min: 45, max: Infinity, text: "High", color: "#ff9f43", code: 2, recommendation: "Phosphorus level is quite high, limit further fertilizing" }
    ],
    K: [
      { min: -Infinity, max: 10, text: "Low", color: "#ffdd57", code: 1, recommendation: "Potassium level is low, consider adding potassium fertilizer" },
      { min: 10, max: 45, text: "Medium - Good", color: "#48c774", code: 0, recommendation: "Potassium level is suitable" },
      { min: 45, max: Infinity, text: "High", color: "#ff9f43", code: 2, recommendation: "Potassium level is quite high, limit further fertilizing" }
    ]
  };

  function evaluateThreshold(value, rules) {
    return rules.find(r => value >= r.min && value < r.max) || null;
  }

  function updateWarnings(data) {
    Object.keys(data).forEach(sensor => {
      const rules = GENERIC_THRESHOLDS[sensor];
      if (!rules) return;
      const result = evaluateThreshold(data[sensor], rules);
      if (!result) return;
      const el = document.querySelector(`#status${capitalizeId(sensor)}`);
      const box = el?.closest(".warning");
      if (el) el.textContent = result.text;
      if (box) box.style.backgroundColor = result.color;
    });
  }

  const oldUpdateChartsAndUI = updateChartsAndUI;
  updateChartsAndUI = function (data) {
    oldUpdateChartsAndUI(data);
    lastSensorData = data;
    updateWarnings(data);
  };

  function capitalizeId(id) {
    const map = { "soil-temperature": "SoilTemp", "soil-moisture": "SoilMoisture" };
    return map[id] || id.charAt(0).toUpperCase() + id.slice(1);
  }

  // ===================== INIT SAMPLE POINTS =====================
  loadSamples();
  loadHomeRecommendation();
});

// =========================================================================
// ===================== MODAL: MAP / SAMPLE POINTS =====================
// =========================================================================
function openMapModal() {
  document.getElementById("mapModal").style.display = "flex";
  renderSampleList();
  setTimeout(initMiniMap, 100);
}

function closeMapModal(e) {
  if (e && e.target !== document.getElementById("mapModal")) return;
  document.getElementById("mapModal").style.display = "none";
}

function initMiniMap() {
  if (miniMap) {
    miniMap.invalidateSize();
    return;
  }
  miniMap = L.map("miniSampleMap", { zoomControl: true, attributionControl: false })
    .setView([21.0285, 105.8542], 13);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19
  }).addTo(miniMap);

  miniMap.on("click", (e) => {
    const lat = +e.latlng.lat.toFixed(6);
    const lng = +e.latlng.lng.toFixed(6);
    document.getElementById("sampleLat").value = lat;
    document.getElementById("sampleLng").value = lng;

    if (miniMarker) miniMap.removeLayer(miniMarker);
    miniMarker = L.marker([lat, lng]).addTo(miniMap).bindPopup(`📍 ${lat}, ${lng}`).openPopup();
  });
}

async function loadSamples() {
  try {
    const res = await fetch("/api/samples");
    samples = await res.json();
    renderSampleList();
    renderAiSampleOptions();
  } catch (err) {
    console.error("Load samples error:", err);
  }
}

function renderSampleList() {
  const el = document.getElementById("sampleList");
  if (!el) return;

  if (!samples.length) {
    el.innerHTML = `<p class="loading">No sample points yet. Add your first one on the left ↙</p>`;
    return;
  }

  el.innerHTML = samples.map(s => `
    <div class="loc-item ${selectedSampleId === s.id ? "active" : ""}" data-id="${s.id}">
      <svg class="loc-drop" width="26" height="32" viewBox="0 0 26 32" fill="none">
        <path d="M13,2 C8,10 2,15 2,20 A11,11 0 0,0 24,20 C24,15 18,10 13,2 Z"
          fill="#188c3c" stroke="#0f4e1f" stroke-width="0.8"/>
        <circle cx="13" cy="19" r="4" fill="white" opacity="0.7"/>
      </svg>
      <div class="loc-info">
        <div class="loc-name">${escHtml(s.name)}</div>
        <div class="loc-coord">${(+s.lat).toFixed(4)}°N &nbsp;${(+s.lng).toFixed(4)}°E</div>
        ${s.note ? `<div class="loc-note">${escHtml(s.note)}</div>` : ""}
      </div>
      <button class="btn-select" onclick="selectSample(${s.id})">Select</button>
      <button class="btn-del-loc" onclick="deleteSample(${s.id})" title="Delete sample">🗑</button>
    </div>`).join("");
}

function renderAiSampleOptions() {
  const select = document.getElementById("aiSampleSelect");
  if (!select) return;
  const current = select.value;
  select.innerHTML = `<option value="">-- Use current sensor data --</option>`;
  samples.forEach(s => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.name;
    select.appendChild(opt);
  });
  if ([...select.options].some(o => o.value === current)) select.value = current;
}

// Select the sample currently being viewed — updates both the list in the modal
// AND the name shown on the navbar, so you always know which sample you're viewing.
function selectSample(id) {
  selectedSampleId = id;
  renderSampleList();

  const select = document.getElementById("aiSampleSelect");
  if (select) select.value = id;

  const sample = samples.find(s => s.id === id);
  const headerEl = document.getElementById("headerSampleName");
  if (headerEl) headerEl.textContent = sample ? sample.name : "Select Sample";

  closeMapModal();
}

async function addSample() {
  const name = document.getElementById("sampleName").value.trim();
  const lat = parseFloat(document.getElementById("sampleLat").value);
  const lng = parseFloat(document.getElementById("sampleLng").value);
  const note = document.getElementById("sampleNote").value.trim();

  if (!name) { setSampleMsg("Please enter a sample name!", "err"); return; }
  if (isNaN(lat) || isNaN(lng)) { setSampleMsg("Please select a location on the map!", "err"); return; }

  try {
    const res = await fetch("/api/samples", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, lat, lng, note })
    });
    if (!res.ok) throw new Error("Request failed");
    const created = await res.json();

    setSampleMsg("✓ Saved: " + name, "ok");
    document.getElementById("sampleName").value = "";
    document.getElementById("sampleLat").value = "";
    document.getElementById("sampleLng").value = "";
    document.getElementById("sampleNote").value = "";
    if (miniMarker) { miniMap.removeLayer(miniMarker); miniMarker = null; }

    await loadSamples();
    if (created?.id) selectSample(created.id); // auto-select the newly added sample
  } catch (err) {
    console.error("Save sample error:", err);
    setSampleMsg("Could not connect to server", "err");
  }
}

async function deleteSample(id) {
  if (!confirm("Delete this sample point?")) return;
  try {
    await fetch(`/api/samples/${id}`, { method: "DELETE" });
    if (selectedSampleId === id) {
      selectedSampleId = null;
      const headerEl = document.getElementById("headerSampleName");
      if (headerEl) headerEl.textContent = "Select Sample";
    }
    await loadSamples();
  } catch (err) {
    console.error("Delete sample error:", err);
  }
}

function setSampleMsg(text, type) {
  const el = document.getElementById("sampleFormMsg");
  el.textContent = text;
  el.className = "add-msg " + type;
  if (type === "ok") setTimeout(() => { el.textContent = ""; el.className = "add-msg"; }, 3000);
}

// =========================================================================
// ===================== MODAL: AI ANALYSIS =====================
// =========================================================================
function openAiModal() {
  document.getElementById("aiModal").style.display = "flex";
  renderAiSampleOptions();
  loadAnalysisHistory();
}

function closeAiModal(e) {
  if (e && e.target !== document.getElementById("aiModal")) return;
  document.getElementById("aiModal").style.display = "none";
}

function simpleMarkdownToHtml(text) {
  const escaped = escHtml(text);
  const lines = escaped.split("\n");
  let html = "";
  let inList = false;

  lines.forEach(rawLine => {
    let line = rawLine.trim();
    line = line.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

    if (/^[-*]\s+/.test(line)) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${line.replace(/^[-*]\s+/, "")}</li>`;
      return;
    }
    if (inList) { html += "</ul>"; inList = false; }

    if (/^#{1,3}\s+/.test(line)) {
      const level = line.match(/^#+/)[0].length;
      html += `<h${level + 1}>${line.replace(/^#{1,3}\s+/, "")}</h${level + 1}>`;
      return;
    }
    if (line === "") { html += "<br>"; return; }
    html += `<p>${line}</p>`;
  });

  if (inList) html += "</ul>";
  return html;
}

async function runAnalysis() {
  const content = document.getElementById("analysisContent");
  const sampleId = document.getElementById("aiSampleSelect").value || null;

  if (!lastSensorData && !sampleId) {
    content.innerHTML = "⚠️ No sensor data available yet. Please wait for new data or select a sample point.";
    return;
  }

  content.innerHTML = "⏳ Loading AI analysis...";

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sampleId,
        data: lastSensorData
      })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Analyze failed");

    content.innerHTML = simpleMarkdownToHtml(result.analysis || "📭 No result.");
    loadAnalysisHistory();
    renderHomeRecommendation(result.analysis); // keep home box in sync with the modal
  } catch (err) {
    console.error("AI analyze error:", err);
    content.innerHTML = "❌ Could not get the analysis result. Please try again later.";
  }
}

// =========================================================================
// ===================== AI RECOMMENDATION (home page box) =====================
// =========================================================================
function renderHomeRecommendation(text) {
  const el = document.getElementById("recommendText");
  if (el) el.innerHTML = simpleMarkdownToHtml(text || "📭 No result.");
}

// Show the most recently saved AI analysis (if any) when the page first loads.
async function loadHomeRecommendation() {
  const el = document.getElementById("recommendText");
  if (!el) return;

  try {
    const res = await fetch("/api/analyze/history?limit=1");
    const rows = await res.json();

    if (rows.length) {
      renderHomeRecommendation(rows[0].analysis);
    } else {
      el.innerHTML = `Click "Get New AI Recommendation" below to have AI suggest crops based on the current soil data.`;
    }
  } catch (err) {
    console.error("Load home recommendation error:", err);
    el.innerHTML = `Click "Get New AI Recommendation" below to have AI suggest crops based on the current soil data.`;
  }
}

// Triggered by the button on the home page — runs a fresh AI analysis
// (using the currently selected sample, or the latest sensor reading).
async function refreshHomeRecommendation() {
  const el = document.getElementById("recommendText");
  if (!el) return;

  if (!lastSensorData && !selectedSampleId) {
    el.innerHTML = "⚠️ No sensor data available yet. Please wait for new data or select a sample point.";
    return;
  }

  el.innerHTML = "⏳ Loading AI analysis...";

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sampleId: selectedSampleId || null,
        data: lastSensorData
      })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || "Analyze failed");

    renderHomeRecommendation(result.analysis);
    loadAnalysisHistory(); // no-op if the AI modal isn't open / doesn't exist yet
  } catch (err) {
    console.error("Home recommendation error:", err);
    el.innerHTML = "❌ Could not get the analysis result. Please try again later.";
  }
}

// =========================================================================
// ===================== AI ANALYSIS HISTORY (saved on server) =====================
// =========================================================================
async function loadAnalysisHistory() {
  const el = document.getElementById("historyList");
  if (!el) return;

  try {
    const res = await fetch("/api/analyze/history?limit=20");
    const rows = await res.json();

    if (!rows.length) {
      el.innerHTML = `<p class="history-empty">No saved analyses yet.</p>`;
      return;
    }

    el.innerHTML = rows.map(r => `
      <div class="history-item" data-id="${r.id}" onclick="viewAnalysisHistory(${r.id})">
        <div class="h-info">
          <div class="h-name">${escHtml(r.sample_name || "Current sensor data")}</div>
          <div class="h-date">${fmtHistoryDate(r.created_at)}</div>
        </div>
        <button class="btn-del-loc" onclick="event.stopPropagation(); deleteAnalysisHistory(${r.id})" title="Delete">🗑</button>
      </div>`).join("");
  } catch (err) {
    console.error("Load analysis history error:", err);
    el.innerHTML = `<p class="history-empty">Could not load history.</p>`;
  }
}

async function viewAnalysisHistory(id) {
  const content = document.getElementById("analysisContent");
  content.innerHTML = "⏳ Loading...";
  try {
    const res = await fetch(`/api/analyze/history/${id}`);
    const row = await res.json();
    if (!res.ok) throw new Error(row.error || "Not found");
    content.innerHTML = simpleMarkdownToHtml(row.analysis || "📭 No content.");
  } catch (err) {
    console.error("View analysis history error:", err);
    content.innerHTML = "❌ Could not reload this analysis result.";
  }
}

async function deleteAnalysisHistory(id) {
  if (!confirm("Delete this analysis from history?")) return;
  try {
    await fetch(`/api/analyze/history/${id}`, { method: "DELETE" });
    loadAnalysisHistory();
  } catch (err) {
    console.error("Delete analysis history error:", err);
  }
}

function fmtHistoryDate(str) {
  if (!str) return "";
  const d = new Date(str.replace(" ", "T"));
  if (isNaN(d)) return str;
  return d.toLocaleString("en-US", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// =========================================================================
// ===================== HELPERS =====================
// =========================================================================
function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}