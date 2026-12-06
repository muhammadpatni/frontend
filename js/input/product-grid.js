/* ===================== Product Selection Grid & KPIs ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { icon, escapeHtml, formatWeight, formatVolume, formatMoney, round2, round3 } = LR.utils;

  const ProductSection = (() => {
    const selection = new Map();
    let activeCompanyId = null;
    let searchQuery = "";
    let gridEl, metaEl, infoEl, footerEl, searchEl, companySelect;

    const SUMMARY_ITEMS = [
      { key: "count", label: "Total Selected Products", icon: "boxCheck" },
      { key: "weight", label: "Total Weight", icon: "weight" },
      { key: "volume", label: "Total Volume", icon: "volume" },
      { key: "value", label: "Total Product Value", icon: "price" }
    ];

    function getProductsByFilter() {
      const state = LR.inputState;
      let list = activeCompanyId
        ? state.PRODUCTS.filter((p) => p.companyId === activeCompanyId)
        : state.PRODUCTS.slice();

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        list = list.filter((p) => {
          const comp = state.companyOf(p.companyId).name;
          return `${p.name} ${p.id} ${comp}`.toLowerCase().includes(q);
        });
      }
      return list;
    }

    function getSelectedProducts() {
      const state = LR.inputState;
      return [...selection].map(([id, s]) => {
        const p = state.PRODUCT_BY_ID[id];
        return {
          ...p,
          companyName: state.companyOf(p.companyId).name,
          mandatory: s.mandatory
        };
      });
    }

    function calculateTotals() {
      const state = LR.inputState;
      let weightKg = 0, volumeM3 = 0, value = 0;
      selection.forEach((_, id) => {
        const p = state.PRODUCT_BY_ID[id];
        if (!p) return;
        weightKg += p.weightKg;
        volumeM3 += p.volumeM3;
        value += p.price;
      });
      return {
        count: selection.size,
        weightKg: round3(weightKg),
        volumeM3: round3(volumeM3),
        value: round2(value)
      };
    }

    function selectProduct(id) {
      const p = LR.inputState.PRODUCT_BY_ID[id];
      if (!p || selection.has(id)) return;
      selection.set(id, { mandatory: p.isMandatory });
      afterChange(id);
    }

    function deselectProduct(id) {
      if (!selection.delete(id)) return;
      afterChange(id);
    }

    function toggleProduct(id) {
      if (selection.has(id)) deselectProduct(id);
      else selectProduct(id);
    }

    function setMandatory(id, value) {
      const entry = selection.get(id);
      if (!entry) return;
      entry.mandatory = Boolean(value);
      afterChange(id);
    }

    function afterChange(id) {
      updateCard(id);
      renderSummary();
      renderCompanyInfo();
      document.dispatchEvent(new CustomEvent("products:change", {
        detail: { selected: getSelectedProducts(), totals: calculateTotals() }
      }));
    }

    function headHtml() {
      return `<div class="pt-head" role="row">
        <span></span>
        <span>Product</span>
        <span>Company</span>
        <span class="pt-num">Weight</span>
        <span class="pt-num">Volume</span>
        <span class="pt-num">Price</span>
        <span>Mandatory</span>
      </div>`;
    }

    function cardHtml(p) {
      const name = escapeHtml(p.name);
      const company = escapeHtml(LR.inputState.companyOf(p.companyId).name);
      return `<article class="pcard" role="row" data-id="${escapeHtml(p.id)}">
        <span class="pcard__cell">
          <input type="checkbox" class="pcard__check" aria-label="Select ${name}">
        </span>
        <h3 class="pcard__name" title="${name}">
          <span class="pcard__name-text">${name}</span>
          <span class="pcard__badge" hidden>Mandatory</span>
        </h3>
        <span class="pcard__cell pcard__company" title="${company}">${icon("company")}<span>${company}</span></span>
        <span class="pcard__cell pcard__cell--num">${formatWeight(p.weightKg)} kg</span>
        <span class="pcard__cell pcard__cell--num">${formatVolume(p.volumeM3)} m\u00B3</span>
        <span class="pcard__cell pcard__price">${formatMoney(p.price)}</span>
        <span class="pcard__cell">
          <label class="pcard__mandatory">
            <input type="checkbox" role="switch" class="pcard__switch" aria-label="Mark ${name} as mandatory" disabled>
            <span class="pcard__mandatory-text">Mandatory</span>
          </label>
        </span>
      </article>`;
    }

    function applyCardState(card) {
      const entry = selection.get(card.dataset.id);
      const selected = Boolean(entry);
      const mandatory = selected && entry.mandatory;
      const toggle = card.querySelector(".pcard__switch");

      card.classList.toggle("is-selected", selected);
      card.classList.toggle("is-mandatory", mandatory);
      card.querySelector(".pcard__check").checked = selected;
      toggle.disabled = !selected;
      toggle.checked = mandatory;
      card.querySelector(".pcard__badge").hidden = !mandatory;
      card.querySelector(".pcard__mandatory").title = selected
        ? "Mark this product as mandatory"
        : "Select this product first to enable Mandatory";
    }

    function updateCard(id) {
      const card = gridEl?.querySelector(`.pcard[data-id="${CSS.escape(id)}"]`);
      if (card) applyCardState(card);
    }

    function renderGrid() {
      const state = LR.inputState;
      const list = getProductsByFilter();
      gridEl.innerHTML = list.length
        ? headHtml() + list.map(cardHtml).join("")
        : `<p class="ps-empty">No products match your current filter.</p>`;
      gridEl.querySelectorAll(".pcard").forEach((card) => applyCardState(card));
      gridEl.scrollTop = 0;
      metaEl.textContent = `Showing ${list.length} of ${state.PRODUCTS.length} products`;
    }

    function renderCompanyInfo() {
      const state = LR.inputState;
      const company = activeCompanyId ? state.COMPANY_BY_ID[activeCompanyId] : null;
      const list = activeCompanyId
        ? state.PRODUCTS.filter((p) => p.companyId === activeCompanyId)
        : state.PRODUCTS;
      const selectedHere = list.filter((p) => selection.has(p.id)).length;
      const rows = [
        ["Showing", company ? company.name : "All companies", ""],
        ["Company ID", company ? `#${company.id}` : "All", ""],
        ["Products listed", list.length, ""],
        ["Selected here", selectedHere, " company-info__row--accent"]
      ];
      infoEl.innerHTML = rows.map(([label, value, extra]) =>
        `<div class="company-info__row${extra}"><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`
      ).join("");
    }

    function renderSummary() {
      const t = calculateTotals();
      const values = {
        count: String(t.count),
        weight: `${formatWeight(t.weightKg)} kg`,
        volume: `${formatVolume(t.volumeM3)} m\u00B3`,
        value: formatMoney(t.value)
      };
      footerEl.querySelectorAll("[data-total]").forEach((el) => {
        el.textContent = values[el.dataset.total];
      });
    }

    function init() {
      const state = LR.inputState;
      gridEl = document.getElementById("product-grid");
      metaEl = document.getElementById("product-meta");
      infoEl = document.getElementById("company-info");
      footerEl = document.getElementById("summary-footer");
      searchEl = document.getElementById("product-search");
      if (!gridEl || !footerEl) return;

      footerEl.innerHTML = SUMMARY_ITEMS.map((item) => `
        <div class="summary__item">
          <span class="summary__icon">${icon(item.icon)}</span>
          <span class="summary__text">
            <span class="summary__label">${item.label}</span>
            <span class="summary__value" data-total="${item.key}">0</span>
          </span>
        </div>`).join("");

      companySelect = LR.createCompanySelect({
        rootId: "company-select",
        items: state.COMPANIES,
        getProducts: () => state.PRODUCTS,
        getCompanyById: (id) => state.COMPANY_BY_ID[id],
        onChange: (companyId) => {
          activeCompanyId = companyId;
          renderGrid();
          renderCompanyInfo();
        }
      });
      companySelect.init();

      if (searchEl) {
        searchEl.addEventListener("input", () => {
          searchQuery = searchEl.value.trim();
          renderGrid();
        });
      }

      gridEl.addEventListener("click", (event) => {
        if (event.target.closest(".pcard__mandatory")) return;
        const card = event.target.closest(".pcard");
        if (card) toggleProduct(card.dataset.id);
      });

      gridEl.addEventListener("change", (event) => {
        const toggle = event.target.closest(".pcard__switch");
        if (toggle) setMandatory(toggle.closest(".pcard").dataset.id, toggle.checked);
      });

      renderGrid();
      renderCompanyInfo();
      renderSummary();
    }

    return {
      init,
      getSelectedProducts,
      calculateTotals,
      selectProduct,
      deselectProduct,
      setMandatory
    };
  })();

  LR.ProductSection = ProductSection;
})(window.LogiRoute);
