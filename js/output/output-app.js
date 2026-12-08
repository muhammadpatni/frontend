/* ===================== Shipment Output App Controller ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  function initTabs() {
    // Master tabs: Container | Warehouse | Shipment
    document.querySelectorAll(".master-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.masterTab;
        document.querySelectorAll(".master-tab").forEach((t) => {
          const active = t === btn;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll(".master-view").forEach((v) => {
          const show = v.id === `master-${target}`;
          v.classList.toggle("active", show);
          v.hidden = !show;
        });

        if (target === "shipment") {
          LR.renderShipmentGraph();
        } else {
          LR.stopShipmentGraph();
        }
      });
    });

    // Subtabs inside Container & Warehouse
    document.querySelectorAll(".subtabs").forEach((group) => {
      const parentMaster = group.closest(".master-view");
      group.querySelectorAll(".tab").forEach((btn) => {
        btn.addEventListener("click", () => {
          const target = btn.dataset.tab;
          group.querySelectorAll(".tab").forEach((t) => {
            const active = t === btn;
            t.classList.toggle("active", active);
            t.setAttribute("aria-selected", String(active));
          });
          parentMaster.querySelectorAll(".view").forEach((v) => {
            const show = v.id === `view-${target}`;
            v.classList.toggle("active", show);
            v.hidden = !show;
          });
        });
      });
    });

    // Collapsible cards (trucks & warehouses)
    document.addEventListener("click", (event) => {
      const head = event.target.closest("[data-collapse-card]");
      if (!head) return;
      const card = head.closest(".truck");
      if (card) {
        const collapsed = card.classList.toggle("is-collapsed");
        head.setAttribute("aria-expanded", String(!collapsed));
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTabs();
    LR.outputState.load();
    LR.renderContainerView(LR.outputState.containerData);
    LR.renderWarehouseView(LR.outputState.getBestData() || LR.outputState.warehouseData);
    LR.renderShipmentGraph();
  });
})(window.LogiRoute);
