function initGlobalUi() {
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const lookupBtn = document.getElementById("lookupBtn");
  if (lookupBtn) lookupBtn.addEventListener("click", lookup);

  const input = document.getElementById("phoneInput");
  if (input) {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") lookup();
    });
  }

  loadRecent();
}

document.addEventListener("DOMContentLoaded", initGlobalUi);

let currentNumber = "";

function normalizeNumber(value) {
  return (value || "").replace(/[^\d+]/g, "").trim();
}

function cacheKey(number) {
  return "lookup_" + number;
}

function setAffiliateLinks(number) {
  const url = AFFILIATE_BASE + encodeURIComponent(number);
  ["affiliateLink", "moneyLink"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.href = url;
  });
}

function riskLabel(reportCount) {
  if (reportCount >= 8) return "High";
  if (reportCount >= 4) return "Medium";
  return "Low";
}

function statusMessage(reportCount) {
  if (reportCount >= 8) return "This number has a strong spam signal based on community reporting.";
  if (reportCount >= 4) return "This number shows some warning signs. Use caution before calling back.";
  if (reportCount >= 1) return "This number has at least one community report. Stay alert.";
  return "No community reports yet. This does not guarantee the number is safe.";
}

function seoSummary(number, reportCount, country, provider) {
  return `The number ${number} currently shows ${reportCount} community report${reportCount === 1 ? "" : "s"}. Country: ${country || "Unknown"}. Provider: ${provider || "Unknown"}. If you received an unexpected call from this number, be cautious before calling back or sharing personal information.`;
}

function displayResult(number, reportCount, country, provider) {
  currentNumber = number;
  const spamScore = Math.min(100, reportCount * 10);
  const risk = riskLabel(reportCount);

  const resultTitle = document.getElementById("resultTitle");
  if (resultTitle) resultTitle.textContent = `Results for ${number}`;
  const spamScoreEl = document.getElementById("spamScore");
  const countryEl = document.getElementById("country");
  const providerEl = document.getElementById("provider");
  const reportsEl = document.getElementById("reports");
  const riskEl = document.getElementById("riskLevel");
  const statusEl = document.getElementById("statusText");
  const textEl = document.getElementById("dynamicText");
  const fillEl = document.getElementById("scoreFill");
  const sectionEl = document.getElementById("resultSection");

  if (spamScoreEl) spamScoreEl.textContent = spamScore + "%";
  if (countryEl) countryEl.textContent = country || "Unknown";
  if (providerEl) providerEl.textContent = provider || "Unknown";
  if (reportsEl) reportsEl.textContent = String(reportCount);
  if (riskEl) riskEl.textContent = risk;
  if (statusEl) statusEl.textContent = statusMessage(reportCount);
  if (textEl) textEl.textContent = seoSummary(number, reportCount, country, provider);
  if (fillEl) fillEl.style.width = spamScore + "%";
  if (sectionEl) sectionEl.classList.remove("hidden");

  setAffiliateLinks(number);
  generateRelated(number);
}

async function fetchLookupFromApi(number) {
  const res = await fetch(`https://apilayer.net/api/validate?access_key=${API_KEY}&number=${encodeURIComponent(number)}`);
  const data = await res.json();
  return {
    country: data.country_name || "Unknown",
    provider: data.carrier || "Unknown"
  };
}

async function fetchReportCount(number) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/reports?phone=eq.${encodeURIComponent(number)}&select=id`, {
    headers: {
      "apikey": SUPABASE_ANON_KEY,
      "Authorization": "Bearer " + SUPABASE_ANON_KEY
    }
  });
  const data = await res.json();
  return Array.isArray(data) ? data.length : 0;
}

async function lookup() {
  const input = document.getElementById("phoneInput");
  const number = normalizeNumber(input ? input.value : "");
  if (!number) {
    alert("Enter a phone number");
    return;
  }

  saveSearch(number);

  const cachedRaw = localStorage.getItem(cacheKey(number));
  if (cachedRaw) {
    try {
      const cached = JSON.parse(cachedRaw);
      displayResult(number, cached.reportCount, cached.country, cached.provider);
      return;
    } catch (_) {}
  }

  let country = "Unknown";
  let provider = "Unknown";

  try {
    const apiData = await fetchLookupFromApi(number);
    country = apiData.country;
    provider = apiData.provider;
  } catch (_) {}

  let reportCount = 0;
  try {
    reportCount = await fetchReportCount(number);
  } catch (_) {}

  localStorage.setItem(cacheKey(number), JSON.stringify({ country, provider, reportCount, savedAt: Date.now() }));
  displayResult(number, reportCount, country, provider);
}

async function lookupNumber(number) {
  const clean = normalizeNumber(number);
  if (!clean) return;
  currentNumber = clean;

  const cachedRaw = localStorage.getItem(cacheKey(clean));
  if (cachedRaw) {
    try {
      const cached = JSON.parse(cachedRaw);
      displayResult(clean, cached.reportCount, cached.country, cached.provider);
      return;
    } catch (_) {}
  }

  let country = "Unknown";
  let provider = "Unknown";
  let reportCount = 0;

  try {
    const apiData = await fetchLookupFromApi(clean);
    country = apiData.country;
    provider = apiData.provider;
  } catch (_) {}

  try {
    reportCount = await fetchReportCount(clean);
  } catch (_) {}

  localStorage.setItem(cacheKey(clean), JSON.stringify({ country, provider, reportCount, savedAt: Date.now() }));
  displayResult(clean, reportCount, country, provider);
}

async function reportSpam() {
  if (!currentNumber) return;

  await fetch(`${SUPABASE_URL}/rest/v1/reports`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_ANON_KEY,
      "Authorization": "Bearer " + SUPABASE_ANON_KEY
    },
    body: JSON.stringify({ phone: currentNumber })
  });

  localStorage.removeItem(cacheKey(currentNumber));
  await lookupNumber(currentNumber);
}

function generateRelated(number) {
  const related = document.getElementById("related");
  if (!related) return;

  const core = String(number).replace(/\D/g, "");
  const base = core.slice(0, Math.max(0, core.length - 2));
  const seen = new Set();
  let html = "";

  while (seen.size < 8 && base.length) {
    const tail = String(Math.floor(Math.random() * 100)).padStart(2, "0");
    const candidate = base + tail;
    if (!seen.has(candidate) && candidate !== core) {
      seen.add(candidate);
      html += `<li><a href="/number/${candidate}.html">${candidate}</a></li>`;
    }
  }

  related.innerHTML = html || "<li>No related numbers yet.</li>";
}

function saveSearch(number) {
  const key = "searches";
  let history = [];
  try {
    history = JSON.parse(localStorage.getItem(key) || "[]");
  } catch (_) {}

  history = [number, ...history.filter((item) => item !== number)].slice(0, 10);
  localStorage.setItem(key, JSON.stringify(history));
  loadRecent();
}

function loadRecent() {
  const recent = document.getElementById("recent");
  if (!recent) return;

  let history = [];
  try {
    history = JSON.parse(localStorage.getItem("searches") || "[]");
  } catch (_) {}

  if (!history.length) {
    recent.innerHTML = "<li>No recent searches yet.</li>";
    return;
  }

  recent.innerHTML = history.map((num) => `<li><a href="/number/${num}.html">${num}</a></li>`).join("");
}

async function loadTopSpam() {
  const list = document.getElementById("topSpam");
  if (!list) return;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/reports?select=phone`, {
      headers: {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": "Bearer " + SUPABASE_ANON_KEY
      }
    });
    const data = await res.json();
    const counts = {};
    (Array.isArray(data) ? data : []).forEach((row) => {
      counts[row.phone] = (counts[row.phone] || 0) + 1;
    });

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25);
    if (!sorted.length) {
      list.innerHTML = "<li>No reports yet.</li>";
      return;
    }

    list.innerHTML = sorted.map(([phone, count]) =>
      `<li><a href="/number/${phone}.html">${phone}</a> <span style="color:#9fb3c8">(${count} report${count === 1 ? "" : "s"})</span></li>`
    ).join("");
  } catch (_) {
    list.innerHTML = "<li>Unable to load data right now.</li>";
  }
}
