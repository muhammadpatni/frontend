/* ===================== LogiRoute API Client ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const configuredBase = window.LOGIROUTE_API_BASE || document.querySelector('meta[name="logiroute-api-base"]')?.content || "http://localhost:5227/Datasouce";
  const API_BASE = configuredBase.replace(/\/$/, "");

  async function postJson(url, payload) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();
    let parsed;
    try {
      parsed = responseText ? JSON.parse(responseText) : {};
    } catch {
      parsed = { Message: responseText };
    }

    if (!response.ok) {
      const error = new Error(parsed.Message || parsed.message || parsed.Error || parsed.error || `HTTP Error: ${response.status}`);
      error.status = response.status;
      error.body = parsed;
      throw error;
    }

    return parsed;
  }

  LR.api = {
    API_BASE,
    getData(params) {
      return postJson(API_BASE, params);
    },
    optimizeContainer(payload) {
      return postJson(`${API_BASE}/Optimize`, payload);
    },
    optimizeWarehouse(containerResult) {
      return postJson(`${API_BASE}/Warehouse`, containerResult);
    },
    commitAndRoute(warehouseResult) {
      return postJson(`${API_BASE}/Commit`, warehouseResult);
    }
  };
})(window.LogiRoute);
