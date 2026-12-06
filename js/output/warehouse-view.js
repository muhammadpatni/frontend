/* ===================== Warehouse Optimization Output View ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { CURRENCY, utils } = LR;
  const { icon, escapeHtml, formatNumber, pct, isOk } = utils;

  function meter(label, used, max, percent, unit, extraSub = "") {
    const p = Math.min(100, Number(percent) || 0);
    return `
      <div class="meter">
        <div class="row"><span>${escapeHtml(label)}</span><em>${pct(percent)}</em></div>
        <div class="bar ${p >= 90 ? "hot" : ""}"><i style="width:${p}%"></i></div>
        <div class="sub"><span>Used ${formatNumber(used)} ${unit}${extraSub ? " (" + extraSub + ")" : ""}</span><span>Max ${formatNumber(max)} ${unit}</span></div>
      </div>`;
  }

  function renderWarehouseView(w) {
    const allocRoot = document.getElementById("wh-alloc-root");
    const relocRoot = document.getElementById("wh-reloc-root");
    const anaRoot = document.getElementById("wh-analysis-root");
    if (!allocRoot) return;

    if (!w) {
      allocRoot.innerHTML = `<div class="card empty"><b>Warehouse Optimization Pending</b><p>Waiting for Warehouse DP optimization results.</p></div>`;
      if (relocRoot) relocRoot.innerHTML = "";
      if (anaRoot) anaRoot.innerHTML = "";
      return;
    }

    const ok = isOk(w);
    const allocs = w.WarehouseAllocations || [];
    const relocs = w.Relocations || [];
    const unalloc = w.UnallocatedProductIds || [];
    const ana = w.WarehouseAnalysis || {};
    const whCaps = ana.WarehouseCapacities || [];
    const execMs = ana.ExecutionMilliseconds ?? 0;

    // Group incoming allocations by warehouse
    const allocsByWh = new Map();
    allocs.forEach((a) => {
      if (!allocsByWh.has(a.WarehouseID)) allocsByWh.set(a.WarehouseID, []);
      allocsByWh.get(a.WarehouseID).push(a);
    });

    const warehousesToShow = whCaps.length
      ? whCaps
      : (w.Warehouses || []).map((wh) => ({
          WarehouseID: wh.WarehouseID,
          WarehouseName: wh.WarehouseName,
          MaxWeight: wh.MaxWeight,
          MaxVolume: wh.MaxVolume,
          BeforeWeight: 0,
          BeforeVolume: 0,
          AfterWeight: (allocsByWh.get(wh.WarehouseID) || []).reduce((s, a) => s + Number(a.Weight || 0), 0),
          AfterVolume: (allocsByWh.get(wh.WarehouseID) || []).reduce((s, a) => s + Number(a.Volume || 0), 0),
          WeightUtilizationPercent: 0,
          VolumeUtilizationPercent: 0,
          IncomingAssignedCount: (allocsByWh.get(wh.WarehouseID) || []).length,
          RelocatedOutCount: relocs.filter((r) => r.SourceWarehouseID === wh.WarehouseID).length,
          RelocatedInCount: relocs.filter((r) => r.DestinationWarehouseID === wh.WarehouseID).length
        }));

    allocRoot.innerHTML = `
      ${!ok ? `<div class="alert-banner">${escapeHtml(w.Message || "No feasible warehouse allocation found.")}</div>` : ""}
      <div class="wh-overview card">
        <div class="wh-overview-copy"><span class="wh-eyebrow">WAREHOUSE PLAN</span><h2>${ok ? "Allocation overview" : "Allocation needs attention"}</h2><p>${ok ? "Incoming products are assigned against each warehouse's available capacity." : escapeHtml(w.Message || "Some products could not be allocated.")}</p></div>
        <div class="wh-overview-status ${ok ? "is-ok" : "is-fail"}"><span class="wh-status-dot"></span>${escapeHtml(ana.Status || (ok ? "Plan ready" : "Failed"))}</div>
      </div>
      <div class="kpis">
        <div class="kpi"><div class="ico">${icon("boxCheck")}</div><div><small>Products assigned</small><b>${formatNumber(allocs.length, 0)}</b></div></div>
        <div class="kpi"><div class="ico">${icon("route")}</div><div><small>Items relocated</small><b>${formatNumber(relocs.length, 0)}</b></div></div>
        <div class="kpi"><div class="ico">${icon("warehouse")}</div><div><small>Warehouses used</small><b>${formatNumber(allocsByWh.size, 0)} <small>of ${formatNumber(warehousesToShow.length, 0)}</small></b></div></div>
        <div class="kpi"><div class="ico">${icon("weight")}</div><div><small>Balanced utilization</small><b>${pct(ana.BalancedUtilizationPercent ?? Math.min(Number(ana.WeightUtilizationPercent ?? w.WeightUtilizationPercent ?? 0), Number(ana.VolumeUtilizationPercent ?? w.VolumeUtilizationPercent ?? 0)))}</b></div></div>
      </div>

      <div class="cols">
        <div class="trucks">
          ${warehousesToShow.map((wh) => {
            const whProds = allocsByWh.get(wh.WarehouseID) || [];
            const wPct = wh.WeightUtilizationPercent || (wh.MaxWeight ? (wh.AfterWeight / wh.MaxWeight) * 100 : 0);
            const vPct = wh.VolumeUtilizationPercent || (wh.MaxVolume ? (wh.AfterVolume / wh.MaxVolume) * 100 : 0);
            return `
              <article class="card truck">
                <div class="truck-head" data-collapse-card>
                  <div class="t">
                    ${icon("warehouse")}
                    <span>${escapeHtml(wh.WarehouseName || ("Warehouse #" + wh.WarehouseID))}</span>
                    <small class="t-count">#${escapeHtml(wh.WarehouseID)} &middot; ${whProds.length} incoming</small>
                  </div>
                  <div class="val">
                    <span>Products ${whProds.length}</span><span>Moves ${wh.RelocatedOutCount ?? 0} out · ${wh.RelocatedInCount ?? 0} in</span>
                    <span class="chev">${icon("chevron")}</span>
                  </div>
                </div>
                <div class="meters">
                  ${meter("Weight (After DP)", wh.AfterWeight, wh.MaxWeight, wPct, "kg", `before ${formatNumber(wh.BeforeWeight)} kg`)}
                  ${meter("Volume (After DP)", wh.AfterVolume, wh.MaxVolume, vPct, "m\u00B3", `before ${formatNumber(wh.BeforeVolume, 3)} m\u00B3`)}
                </div>
                <div class="tbl-wrap">
                  <table>
                    <thead><tr><th>Incoming Product</th><th>Company</th><th>Source Truck</th><th class="n">Weight</th><th class="n">Volume</th><th class="n">Value</th><th>Type</th></tr></thead>
                    <tbody>
                      ${whProds.length ? whProds.map((a) => `
                        <tr>
                          <td class="name">${escapeHtml(a.ProductName)} <small style="color:var(--muted)">#${escapeHtml(a.ProductID)}</small></td>
                          <td>Company #${escapeHtml(a.CompanyID)}</td>
                          <td><span class="chip c">Container #${escapeHtml(a.TruckID || "-")}</span></td>
                          <td class="n">${formatNumber(a.Weight)} kg</td>
                          <td class="n">${formatNumber(a.Volume, 3)} m\u00B3</td>
                          <td class="n rs">${CURRENCY} ${formatNumber(a.Value)}</td>
                          <td><span class="tag ${a.IsMandatory ? "m" : ""}">${a.IsMandatory ? "Mandatory" : "Optional"}</span></td>
                        </tr>`).join("")
                      : `<tr><td colspan="7" style="text-align:center;color:var(--muted)">No new incoming products assigned to this warehouse.</td></tr>`}
                    </tbody>
                  </table>
                </div>
                <div class="truck-foot">
                  <span>Remaining Weight: <b>${formatNumber(wh.RemainingWeight ?? Math.max(0, wh.MaxWeight - wh.AfterWeight))} kg</b></span>
                  <span>Remaining Volume: <b>${formatNumber(wh.RemainingVolume ?? Math.max(0, wh.MaxVolume - wh.AfterVolume), 3)} m\u00B3</b></span>
                  <span>Balanced Util: <b>${pct(Math.min(wPct, vPct))}</b></span>
                </div>
              </article>`;
          }).join("")}
        </div>

        <aside class="side">
          <div class="card">
            <div class="h">${icon("box")}<span>Unallocated Products</span></div>
            ${unalloc.length
              ? `<div class="chips">${unalloc.map((id) => `<span class="chip">Product #${escapeHtml(id)}</span>`).join("")}</div>`
              : `<p class="pill-ok">All incoming products allocated successfully.</p>`}
          </div>

        </aside>
      </div>`;

    if (relocRoot) {
      relocRoot.innerHTML = `
        <div class="card card--pad">
          <div class="h">${icon("route")}<span>Warehouse-to-Warehouse Product Relocations (${relocs.length})</span></div>
          <div class="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Company</th>
                  <th class="n">Qty</th>
                  <th class="n">Weight / Vol</th>
                  <th>From &rarr; To</th>
                  <th>Possible Destinations</th>
                  <th>Assigned Container</th>
                  <th>Floyd-Warshall Path &amp; Cost</th>
                </tr>
              </thead>
              <tbody>
                ${relocs.length ? relocs.map((r) => `
                  <tr>
                    <td class="name">${escapeHtml(r.ProductName)} <small style="color:var(--muted)">#${escapeHtml(r.ProductID)}</small><div class="reloc-value">${CURRENCY} ${formatNumber(r.Value)}</div></td>
                    <td>Company #${escapeHtml(r.CompanyID)}</td>
                    <td class="n"><b>${formatNumber(r.Quantity, 0)}</b></td>
                    <td class="n">${formatNumber(r.Weight)} kg / ${formatNumber(r.Volume, 3)} m\u00B3</td>
                    <td><span class="tag rel">${escapeHtml(r.SourceWarehouseName || ("WH #" + r.SourceWarehouseID))} &rarr; ${escapeHtml(r.DestinationWarehouseName || ("WH #" + r.DestinationWarehouseID))}</span></td>
                    <td>${(r.PossibleDestinationWarehouseIDs || []).map((id) => `<span class="chip">WH #${escapeHtml(id)}</span>`).join(" ") || "-"}</td>
                    <td><b>Container #${escapeHtml(r.TruckID)}</b></td>
                    <td>${(r.PathWarehouseIDs || []).map((id) => "WH #" + id).join(" &rarr; ")} (${formatNumber(r.ShortestPathCost)} KM)</td>
                  </tr>`).join("")
                : `<tr><td colspan="8" style="text-align:center;color:var(--muted)">No existing warehouse inventory relocation was required.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (anaRoot) {
      anaRoot.innerHTML = `
        <div class="analysis-grid">
          <div class="card card--pad">
            <div class="h">${icon("cpu")}<span>Warehouse DP Complexity Details</span></div>
            <div class="kv"><span>Problem Classification</span><b>${escapeHtml(ana.ProblemClassification || "-")}</b></div>
            <div class="kv"><span>Growth Category</span><b>${escapeHtml(ana.GrowthCategory || "Exponential")}</b></div>
            <div class="kv"><span>Brute-Force Growth Rate</span><b>${escapeHtml(ana.GrowthRate || "-")}</b></div>
            <div class="kv"><span>DP Time Complexity</span><b>${escapeHtml(ana.TimeComplexity || "O(P * S_max * W)")}</b></div>
            <div class="kv"><span>DP Space Complexity</span><b>${escapeHtml(ana.SpaceComplexity || "O(S_max * (W + C))")}</b></div>
            <div class="kv"><span>Log10 Possible Assignments</span><b>${formatNumber(ana.Log10PossibleAssignments, 3)}</b></div>
            <div class="kv"><span>Approximate Assignments</span><b>${escapeHtml(ana.ApproximatePossibleAssignments || "-")}</b></div>
            <div class="formula">${escapeHtml(ana.GrowthFormula || "-")}</div>
          </div>
          <div class="card card--pad">
            <div class="h">${icon("clock")}<span>Warehouse Execution &amp; Utilization Metrics</span></div>
            <div class="kv"><span>Execution Time</span><b>${formatNumber(execMs, 0)} ms</b></div>
            <div class="kv"><span>Processed Incoming Products</span><b>${formatNumber(ana.ProcessedProducts ?? allocs.length, 0)} / ${formatNumber(ana.TotalIncomingProducts ?? allocs.length, 0)}</b></div>
            <div class="kv"><span>Warehouses Evaluated</span><b>${formatNumber(ana.TotalWarehouses ?? warehousesToShow.length, 0)}</b></div>
            <div class="kv"><span>Relocations Planned</span><b>${formatNumber(ana.RelocationCount ?? relocs.length, 0)}</b></div>
            <div class="kv"><span>Generated DP Transitions</span><b>${formatNumber(ana.GeneratedTransitions ?? w.GeneratedTransitions, 0)}</b></div>
            <div class="kv"><span>Peak DP States in Layer</span><b>${formatNumber(ana.MaxStatesInLayer ?? w.MaxStatesInLayer, 0)}</b></div>
            <div class="kv"><span>Final Layer State Count</span><b>${formatNumber(ana.FinalStateCount, 0)}</b></div>
            <div class="kv"><span>Balanced Warehouse Utilization</span><b>${pct(ana.BalancedUtilizationPercent ?? w.BalancedUtilizationPercent)}</b></div>
          </div>
        </div>`;
    }
  }

  LR.renderWarehouseView = renderWarehouseView;
})(window.LogiRoute);
