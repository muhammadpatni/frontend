/* ===================== LogiRoute Processing Page (Deterministic 3-Hit Pipeline) =====================
   1. runContainerHit() -> POST /Datasouce/Optimize
   2. runWarehouseHit() -> POST /Datasouce/Warehouse
   3. runCommitHit()    -> POST /Datasouce/Commit (Floyd-Warshall + DB Commit)
==================================================================================================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { STORAGE_KEYS, PAGES } = LR;

  let containerResult = null;
  let warehouseResult = null;
  let commitResult = null;
  let shipment = null;

  function updatePipe(stepId, state, subText, timeText) {
    const el = document.getElementById(stepId);
    if (!el) return;
    el.classList.remove("is-active", "is-done", "is-fail");
    if (state) el.classList.add(state);
    const sub = el.querySelector(".pipe-sub");
    const time = el.querySelector(".pipe-time");
    if (sub && subText !== undefined) sub.textContent = subText;
    if (time && timeText !== undefined) time.textContent = timeText;
  }

  function saveResults() {
    try {
      if (containerResult) {
        sessionStorage.setItem(STORAGE_KEYS.CONTAINER_RESULT, JSON.stringify(containerResult));
      }
      if (warehouseResult) {
        sessionStorage.setItem(STORAGE_KEYS.WAREHOUSE_RESULT, JSON.stringify(warehouseResult));
      }
      if (commitResult) {
        sessionStorage.setItem(STORAGE_KEYS.COMMIT_RESULT, JSON.stringify(commitResult));
      }
    } catch (error) {
      console.error("Could not save optimizer responses:", error);
    }
  }

  function responseFailure(err, status, fallback) {
    const body = err?.body;
    if (body && typeof body === "object") {
      return {
        ...body,
        Success: body.Success ?? body.success ?? false,
        Status: body.Status ?? body.status ?? status,
        Message: body.Message ?? body.message ?? body.Error ?? body.error ?? err.message ?? fallback
      };
    }
    return { Success: false, Status: status, Message: err?.message || fallback };
  }

  async function runContainerHit() {
    const t0 = performance.now();
    updatePipe("pipe-1", "is-active", "Running Container DP...", "Running...");
    try {
      shipment = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.REQUEST) || "null");
      if (!shipment) throw new Error("Shipment request was not found.");

      containerResult = await LR.api.optimizeContainer(shipment);
      const ok = Boolean(containerResult?.Success ?? containerResult?.success);
      const ms = containerResult?.ExecutionMilliseconds ?? containerResult?.executionMilliseconds ?? Math.round(performance.now() - t0);

      updatePipe(
        "pipe-1",
        ok ? "is-done" : "is-fail",
        ok ? "Container packing optimal" : (containerResult?.Message || containerResult?.message || "Failed"),
        `${ms} ms`
      );
      saveResults();
      return { ok, result: containerResult };
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      containerResult = responseFailure(err, "ContainerOptimizationFailed", "Container optimization failed.");
      updatePipe("pipe-1", "is-fail", containerResult.Message, `${ms} ms`);
      saveResults();
      return { ok: false, result: containerResult };
    }
  }

  async function runWarehouseHit() {
    const t0 = performance.now();
    updatePipe("pipe-2", "is-active", "Running Warehouse DP & Relocation...", "Running...");
    try {
      if (!containerResult) throw new Error("Container result missing.");

      warehouseResult = await LR.api.optimizeWarehouse(containerResult);
      const ok = Boolean(warehouseResult?.Success ?? warehouseResult?.success);
      const analysis = warehouseResult?.WarehouseAnalysis ?? warehouseResult?.warehouseAnalysis;
      const ms = analysis?.ExecutionMilliseconds ?? analysis?.executionMilliseconds ?? Math.round(performance.now() - t0);

      updatePipe(
        "pipe-2",
        ok ? "is-done" : "is-fail",
        ok ? "Warehouse allocation ready" : (warehouseResult?.Message || warehouseResult?.message || "Failed"),
        `${ms} ms`
      );
      saveResults();
      return { ok, result: warehouseResult };
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      warehouseResult = {
        ...responseFailure(err, "WarehouseOptimizationFailed", "Warehouse allocation failed."),
        Warehouses: containerResult?.Warehouses || containerResult?.warehouses || [],
        Trucks: containerResult?.Trucks || containerResult?.trucks || []
      };
      updatePipe("pipe-2", "is-fail", warehouseResult.Message, `${ms} ms`);
      saveResults();
      return { ok: false, result: warehouseResult };
    }
  }

  async function runCommitHit() {
    if (!warehouseResult) {
      return { ok: false, result: { Success: false, Status: "WarehouseResultMissing", Message: "Warehouse result missing." } };
    }

    const t0 = performance.now();
    updatePipe("pipe-3", "is-active", "Committing shipment and calculating routes...", "Running...");
    try {
      commitResult = await LR.api.commitAndRoute(warehouseResult);
      const ok = Boolean(commitResult?.Success ?? commitResult?.success);
      if (!ok) throw Object.assign(
        new Error(commitResult?.Message || commitResult?.message || "The database did not confirm the shipment commit."),
        { body: commitResult }
      );

      const ms = commitResult?.ExecutionMilliseconds ?? commitResult?.executionMilliseconds ?? Math.round(performance.now() - t0);
      updatePipe("pipe-3", "is-done", "Shipment committed; shortest routes are ready", `${ms} ms`);
      saveResults();
      return { ok: true, result: commitResult };
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      commitResult = responseFailure(err, "CommitFailed", "Shipment commit failed.");
      updatePipe("pipe-3", "is-fail", commitResult.Message, `${ms} ms`);
      saveResults();
      return { ok: false, result: commitResult };
    }
  }

  function finishAndRedirect() {
    saveResults();
    window.location.replace(PAGES["shipment-output"].url);
  }

  LR.processingPipeline = {
    runContainerHit,
    runWarehouseHit,
    runCommitHit,
    finishAndRedirect
  };
})(window.LogiRoute);
