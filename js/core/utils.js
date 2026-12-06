/* ===================== LogiRoute Core Utilities & Icons ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const CURRENCY = "Rs";

  const PAGES = {
    "input-shipment": { label: "Input Shipment", url: "index.html", ready: true },
    "processing": { label: "Processing", url: "processing.html", ready: true },
    "shipment-output": { label: "Shipment Output", url: "shipment-output.html", ready: true }
  };

  const STORAGE_KEYS = {
    REQUEST: "logiroute.optimizer-request",
    CONTAINER_RESULT: "logiroute.optimizer-result",
    WAREHOUSE_RESULT: "logiroute.warehouse-result",
    COMMIT_RESULT: "logiroute.commit-result"
  };

  const ICONS = {
    container: '<rect x="2.5" y="6" width="19" height="12" rx="1"/><path d="M6.5 6v12M10.5 6v12M14.5 6v12M18.5 6v12"/>',
    warehouse: '<path d="M3 10l9-6 9 6v10H3z"/><path d="M8 20v-6h8v6M8 17h8"/>',
    weight: '<path d="M6 8h12l2 12H4L6 8z"/><circle cx="12" cy="5.5" r="2.5"/>',
    volume: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    location: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    boxCheck: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="M8.5 12.5l2.5 2.5 4.5-4.5"/>',
    company: '<path d="M4 21V5l8-2v18"/><path d="M12 9l8 2v10"/><path d="M8 8h.01M8 12h.01M8 16h.01"/>',
    price: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v5M12 17.5h.01"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-5.5"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    truck: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7v-6z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    refresh: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'
  };

  function icon(name, cls = "icon") {
    return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  function num(value) {
    const parsed = typeof value === "string" ? parseFloat(value.replace(/,/g, "")) : Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function bool(value) {
    return value === true || value === 1 || String(value).toLowerCase() === "true" || String(value) === "1";
  }

  function pick(row, ...keys) {
    for (const key of keys) {
      if (row && row[key] !== undefined && row[key] !== null) return row[key];
    }
    return undefined;
  }

  function asRows(result) {
    return Array.isArray(result) ? result : (result && (result.data || result.Data)) || [];
  }

  function formatNumber(value, maxDigits = 2) {
    return num(value).toLocaleString("en-US", { maximumFractionDigits: maxDigits });
  }

  function formatWeight(value) {
    return num(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  function formatVolume(value) {
    return num(value).toLocaleString("en-US", { maximumFractionDigits: 3 });
  }

  function formatMoney(value) {
    return `${CURRENCY} ${formatNumber(value)}`;
  }

  function pct(value) {
    return num(value).toFixed(1).replace(/\.0$/, "") + "%";
  }

  function round2(value) {
    return Math.round(num(value) * 100) / 100;
  }

  function round3(value) {
    return Math.round(num(value) * 1000) / 1000;
  }

  function normalizeKeys(val) {
    if (Array.isArray(val)) return val.map(normalizeKeys);
    if (!val || typeof val !== "object") return val;
    return Object.fromEntries(
      Object.entries(val).map(([k, v]) => [
        k ? k[0].toUpperCase() + k.slice(1) : k,
        normalizeKeys(v)
      ])
    );
  }

  function isOk(obj) {
    return Boolean(obj && (obj.Success === true || obj.success === true));
  }

  LR.CURRENCY = CURRENCY;
  LR.PAGES = PAGES;
  LR.STORAGE_KEYS = STORAGE_KEYS;
  LR.ICONS = ICONS;
  LR.utils = {
    icon,
    escapeHtml,
    num,
    bool,
    pick,
    asRows,
    formatNumber,
    formatWeight,
    formatVolume,
    formatMoney,
    pct,
    round2,
    round3,
    normalizeKeys,
    isOk
  };
})(window.LogiRoute);
