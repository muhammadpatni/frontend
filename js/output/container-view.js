/* ===================== Container Optimization Output View ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { CURRENCY, utils } = LR;
  const { icon, escapeHtml, formatNumber, pct } = utils;

  function meter(label, used, max, percent, unit) {
    const p = Math.min(100, Number(percent) || 0);
    return `
      <div class="meter">
        <div class="row"><span>${escapeHtml(label)}</span><em>${pct(percent)}</em></div>
        <div class="bar ${p >= 90 ? "hot" : ""}"><i style="width:${p}%"></i></div>
        <div class="sub"><span>Used ${formatNumber(used)} ${unit}</span><span>Max ${formatNumber(max)} ${unit}</span></div>
      </div>`;
  }

  function renderContainerView(d) {
    const trucksRoot = document.getElementById("trucks-root");
    if (!trucksRoot) return;

    if (!d || !Array.isArray(d.Trucks) || !d.Trucks.length) {
      trucksRoot.innerHTML = `<div class="card empty"><b>No Container Optimization Data</b><p>${escapeHtml(d?.Message || "Start processing from Input Shipment first.")}</p></div>`;
      return;
    }

    const unassigned = d.UnassignedOptionalProductIds || [];

    trucksRoot.innerHTML = `
      <div class="kpis">
        <div class="kpi"><div class="ico">${icon("price")}</div><div><small>Total Value</small><b>${CURRENCY} ${formatNumber(d.TotalValue)}</b></div></div>
        <div class="kpi"><div class="ico">${icon("weight")}</div><div><small>Weight Utilization</small><b>${pct(d.WeightUtilizationPercent)}</b></div></div>
        <div class="kpi"><div class="ico">${icon("volume")}</div><div><small>Volume Utilization</small><b>${pct(d.VolumeUtilizationPercent)}</b></div></div>
        <div class="kpi"><div class="ico">${icon("checkCircle")}</div><div><small>Balanced Utilization</small><b>${pct(d.BalancedUtilizationPercent)}</b></div></div>
        <div class="kpi"><div class="ico">${icon("container")}</div><div><small>Containers Used</small><b>${d.TotalTrucks ?? d.Trucks.length}</b></div></div>
        <div class="kpi"><div class="ico">${icon("clock")}</div><div><small>Execution Time</small><b>${formatNumber(d.ExecutionMilliseconds, 0)} ms</b></div></div>
      </div>

      <div class="cols">
        <div class="trucks">
          ${d.Trucks.map((t) => `
            <article class="card truck">
              <button class="truck-head" type="button" data-collapse-card aria-expanded="true">
                <span class="t">
                  ${icon("container")}
                  <span>${escapeHtml(t.TruckName || ("Container #" + t.TruckID))}</span>
                  <small class="t-count">${(t.Products || []).length} products</small>
                </span>
                <span class="val">
                  Value<span>${CURRENCY} ${formatNumber(t.TotalValue)}</span>
                  <span class="chev">${icon("chevron")}</span>
                </span>
              </button>
              <div class="meters">
                ${meter("Weight", t.UsedWeight, t.MaxWeight, t.WeightUtilizationPercent, "kg")}
                ${meter("Volume", t.UsedVolume, t.MaxVolume, t.VolumeUtilizationPercent, "m\u00B3")}
              </div>
              <div class="tbl-wrap">
                <table>
                  <thead><tr><th>Product</th><th class="n">Weight</th><th class="n">Volume</th><th class="n">Value</th><th>Type</th></tr></thead>
                  <tbody>
                    ${(t.Products || []).map((p) => `
                      <tr>
                        <td class="name">${escapeHtml(p.ProductName)} <small style="color:var(--muted)">#${escapeHtml(p.ProductID)}</small></td>
                        <td class="n">${formatNumber(p.Weight)} kg</td>
                        <td class="n">${formatNumber(p.Volume, 3)} m\u00B3</td>
                        <td class="n rs">${CURRENCY} ${formatNumber(p.Value)}</td>
                        <td><span class="tag ${p.IsMandatory ? "m" : ""}">${p.IsMandatory ? "Mandatory" : "Optional"}</span></td>
                      </tr>`).join("")}
                  </tbody>
                </table>
              </div>
              <div class="truck-foot">
                <span>Remaining Weight: <b>${formatNumber(t.RemainingWeight)} kg</b></span>
                <span>Remaining Volume: <b>${formatNumber(t.RemainingVolume, 3)} m\u00B3</b></span>
                <span>Products: <b>${(t.Products || []).length}</b></span>
              </div>
            </article>`).join("")}
        </div>

        <aside class="side">
          <div class="card">
            <div class="h">${icon("box")}<span>Unassigned Optional Products</span></div>
            ${unassigned.length
              ? `<div class="chips">${unassigned.map((id) => `<span class="chip">Product #${escapeHtml(id)}</span>`).join("")}</div>`
              : `<p class="pill-ok">All optional products assigned.</p>`}
          </div>

          <div class="card">
            <div class="h">${icon("cpu")}<span>Algorithm Analysis</span></div>
            <div class="kv"><span>Status</span><b>${escapeHtml(d.Status || "Optimal")}</b></div>
            <div class="kv"><span>Classification</span><b>${escapeHtml(d.ProblemClassification || "-")}</b></div>
            <div class="kv"><span>Growth Category</span><b>${escapeHtml(d.GrowthCategory || "-")}</b></div>
            <div class="kv"><span>Growth Rate</span><b>${escapeHtml(d.GrowthRate || "-")}</b></div>
            <div class="kv"><span>Generated Transitions</span><b>${formatNumber(d.GeneratedTransitions, 0)}</b></div>
            <div class="kv"><span>Max States / Layer</span><b>${formatNumber(d.MaxStatesInLayer, 0)}</b></div>
            <div class="kv"><span>Final State Count</span><b>${formatNumber(d.FinalStateCount, 0)}</b></div>
            <div class="kv"><span>Possible Assignments</span><b>${escapeHtml(d.ApproximatePossibleAssignments || "-")}</b></div>
            <div class="formula">${escapeHtml(d.GrowthFormula || "-")}</div>
          </div>
        </aside>
      </div>`;

  }

  LR.renderContainerView = renderContainerView;
})(window.LogiRoute);
