/* ===================== Shipment Summary & Start Processing ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { icon, escapeHtml, num, formatWeight, formatVolume, formatMoney, round3 } = LR.utils;

  const ShipmentSection = (() => {
    let gridEl, statusEl, btnEl, msgEl;

    function collect() {
      const state = LR.inputState;
      const containers = LR.SelectionSection.getSelectedContainers();
      const warehouses = LR.SelectionSection.getSelectedWarehouses();
      const products = LR.ProductSection.getSelectedProducts();
      const totals = LR.ProductSection.calculateTotals();

      const companyMap = new Map();
      products.forEach((p) => {
        const company = state.companyOf(p.companyId);
        const entry = companyMap.get(company.id) || { ...company, selectedProductCount: 0 };
        entry.selectedProductCount += 1;
        companyMap.set(company.id, entry);
      });

      return {
        containers,
        warehouses,
        products,
        companies: [...companyMap.values()],
        totals,
        mandatoryCount: products.filter((p) => p.mandatory).length,
        containerCapacity: {
          count: containers.length,
          weightKg: round3(containers.reduce((s, c) => s + c.weightCapacityKg, 0)),
          volumeM3: round3(containers.reduce((s, c) => s + c.volumeCapacityM3, 0))
        },
        warehouseCapacity: {
          count: warehouses.length,
          weightKg: round3(warehouses.reduce((s, w) => s + w.maxWeightKg, 0)),
          volumeM3: round3(warehouses.reduce((s, w) => s + w.maxVolumeM3, 0))
        }
      };
    }

    function blockHtml(b) {
      const stats = b.stats.map(([label, value]) =>
        `<div class="ss-stat"><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
      const chips = b.chips.length
        ? b.chips.map((c) =>
          `<span class="ss-chip${c.mandatory ? " ss-chip--mandatory" : ""}" title="${escapeHtml(c.title || c.text)}">${escapeHtml(c.text)}</span>`).join("")
        : `<span class="ss-empty">${b.empty}</span>`;
      return `<section class="ss-block">
        <header class="ss-block__head">
          <span class="ss-block__icon">${icon(b.icon)}</span>
          <h3 class="ss-block__title">${b.title}</h3>
          <span class="ss-count">${b.count}</span>
        </header>
        <dl class="ss-stats${b.twoCols ? " ss-stats--2" : ""}">${stats}</dl>
        <div class="ss-chips">${chips}</div>
      </section>`;
    }

    function render() {
      const d = collect();

      gridEl.innerHTML = [
        blockHtml({
          icon: "container", title: "Containers", count: d.containers.length, empty: "No container selected",
          stats: [
            ["Weight capacity", `${formatWeight(d.containerCapacity.weightKg)} kg`],
            ["Volume capacity", `${formatVolume(d.containerCapacity.volumeM3)} m\u00B3`]
          ],
          chips: d.containers.map((c) => ({ text: `#${c.id} \u00B7 ${c.type}` }))
        }),
        blockHtml({
          icon: "warehouse", title: "Warehouses", count: d.warehouses.length, empty: "No warehouse selected",
          stats: [
            ["Max weight", `${formatWeight(d.warehouseCapacity.weightKg)} kg`],
            ["Max volume", `${formatVolume(d.warehouseCapacity.volumeM3)} m\u00B3`]
          ],
          chips: d.warehouses.map((w) => ({
            text: w.name,
            title: `#${w.id} \u00B7 ${w.name} \u00B7 ${formatWeight(w.maxWeightKg)} kg \u00B7 ${formatVolume(w.maxVolumeM3)} m\u00B3`
          }))
        }),
        blockHtml({
          icon: "company", title: "Companies", count: d.companies.length, empty: "No company yet",
          stats: [["Products", String(d.products.length)]],
          chips: d.companies.map((c) => ({
            text: c.name,
            title: `${c.name} \u00B7 ${c.selectedProductCount} selected`
          }))
        }),
        blockHtml({
          icon: "boxCheck", title: "Products", count: d.totals.count, empty: "No product selected", twoCols: true,
          stats: [
            ["Mandatory", String(d.mandatoryCount)],
            ["Weight", `${formatWeight(d.totals.weightKg)} kg`],
            ["Volume", `${formatVolume(d.totals.volumeM3)} m\u00B3`],
            ["Value", formatMoney(d.totals.value)]
          ],
          chips: d.products.map((p) => ({
            text: p.name,
            mandatory: p.mandatory,
            title: `${p.name} (${p.companyName})${p.mandatory ? " \u2013 Mandatory" : ""}`
          }))
        })
      ].join("");

      const nothing = !d.containers.length && !d.warehouses.length && !d.products.length;
      statusEl.textContent = nothing
        ? "Nothing selected yet"
        : "Live from Container, Warehouse and Product selections";
    }

    function showMessage(type, title, lines) {
      msgEl.dataset.type = type;
      msgEl.innerHTML = `<strong class="shipment-msg__title">${icon(type === "ok" ? "checkCircle" : "alert")}<span>${escapeHtml(title)}</span></strong>
        <ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`;
      msgEl.hidden = false;
    }

    function clearMessage() {
      msgEl.hidden = true;
      msgEl.innerHTML = "";
    }

    function validateMandatoryCapacity(d) {
      const mandatory = d.products.filter((product) => product.mandatory === true);
      const mandatoryWeight = round3(mandatory.reduce((sum, product) => sum + num(product.weightKg), 0));
      const mandatoryVolume = round3(mandatory.reduce((sum, product) => sum + num(product.volumeM3), 0));
      const capacityWeight = round3(d.containers.reduce((sum, container) => sum + num(container.weightCapacityKg), 0));
      const capacityVolume = round3(d.containers.reduce((sum, container) => sum + num(container.volumeCapacityM3), 0));
      const messages = [];

      mandatory.forEach((product) => {
        const fitsTruck = d.containers.some((container) =>
          num(product.weightKg) <= num(container.weightCapacityKg)
          && num(product.volumeM3) <= num(container.volumeCapacityM3));
        if (!fitsTruck) {
          messages.push(
            `Mandatory product "${product.name}" (${formatWeight(product.weightKg)} kg, ${formatVolume(product.volumeM3)} m\u00B3) does not fit in any selected truck.`
          );
        }
      });

      if (mandatoryWeight > capacityWeight) {
        messages.push(`Mandatory products exceed selected truck weight capacity by ${formatWeight(round3(mandatoryWeight - capacityWeight))} kg.`);
      }
      if (mandatoryVolume > capacityVolume) {
        messages.push(`Mandatory products exceed selected truck volume capacity by ${formatVolume(round3(mandatoryVolume - capacityVolume))} m\u00B3.`);
      }
      return messages;
    }

    function validate(d) {
      const missing = [];
      if (!d.containers.length) missing.push("No container selected. Select at least one container.");
      if (!d.products.length) missing.push("No product selected. Select at least one product.");
      if (!d.warehouses.length) missing.push("No warehouse selected. Select at least one warehouse.");
      if (missing.length) {
        return { ok: false, type: "error", title: "Cannot start processing", messages: missing };
      }

      const messages = validateMandatoryCapacity(d);
      if (messages.length) {
        return { ok: false, type: "error", title: "Mandatory products do not fit", messages };
      }

      return { ok: true };
    }

    function buildOptimizerRequest(d) {
      const shipmentID = globalThis.crypto?.randomUUID
        ? globalThis.crypto.randomUUID()
        : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
            const random = Math.floor(Math.random() * 16);
            return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
          });
      return {
        shipmentID,
        products: d.products.map((p) => ({
          productID: Number(p.id),
          productName: p.name,
          companyID: Number(p.companyId),
          companyName: p.companyName,
          value: p.price,
          weight: p.weightKg,
          volume: p.volumeM3,
          isMandatory: p.mandatory
        })),
        trucks: d.containers.map((c) => ({
          truckID: Number(c.id),
          truckName: c.type,
          maxWeight: c.weightCapacityKg,
          maxVolume: c.volumeCapacityM3
        })),
        warehouses: d.warehouses.map((w) => ({
          warehouseID: Number(w.id),
          warehouseName: w.name,
          maxWeight: w.maxWeightKg,
          maxVolume: w.maxVolumeM3
        })),
        options: {}
      };
    }

    function start() {
      const d = collect();
      const result = validate(d);
      if (!result.ok) {
        showMessage(result.type, result.title, result.messages);
        return;
      }

      const shipment = buildOptimizerRequest(d);
      try {
        sessionStorage.removeItem(LR.STORAGE_KEYS.CONTAINER_RESULT);
        sessionStorage.removeItem(LR.STORAGE_KEYS.WAREHOUSE_RESULT);
        sessionStorage.removeItem(LR.STORAGE_KEYS.COMMIT_RESULT);
        sessionStorage.setItem(LR.STORAGE_KEYS.REQUEST, JSON.stringify(shipment));
      } catch (error) {
        showMessage("error", "Shipment data could not be saved",
          ["Browser storage is unavailable. Please check browser settings and try again."]);
        return;
      }

      window.location.href = LR.PAGES.processing.url;
    }

    function onSelectionChange() {
      clearMessage();
      render();
    }

    function init() {
      gridEl = document.getElementById("ss-grid");
      statusEl = document.getElementById("ss-status");
      btnEl = document.getElementById("start-btn");
      msgEl = document.getElementById("shipment-msg");
      if (!gridEl || !btnEl) return;

      btnEl.addEventListener("click", start);
      document.addEventListener("selection:change", onSelectionChange);
      document.addEventListener("products:change", onSelectionChange);
      render();
    }

    return { init };
  })();

  LR.ShipmentSection = ShipmentSection;
})(window.LogiRoute);
