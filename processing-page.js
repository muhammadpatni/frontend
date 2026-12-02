/* Optimizer request for the processing page. The animation dispatches
   processing:api-request only after the truck arrives and the driver steps out. */
const PROCESSING_API_URL = "http://localhost:5227/Datasouce/optimize";
const PROCESSING_REQUEST_KEY = "logiroute.optimizer-request";
const PROCESSING_RESULT_KEY = "logiroute.optimizer-result";

try {
  sessionStorage.removeItem("logiroute.shipment");
} catch (error) {
  console.warn("Could not remove duplicate shipment storage:", error);
}

async function finishProcessing(result) {
  try {
    sessionStorage.setItem(PROCESSING_RESULT_KEY, JSON.stringify(result));
  } catch (error) {
    console.error("Could not save optimizer response:", error);
  }
  document.dispatchEvent(new CustomEvent("processing:api-response", {
    detail: { ok: Boolean(result?.Success) }
  }));
  await window.waitForProcessingAnimation();
  window.location.replace("shipment-output.html");
}

async function runProcessingRequest() {
  try {
    const shipment = JSON.parse(sessionStorage.getItem(PROCESSING_REQUEST_KEY) || "null");
    if (!shipment) throw new Error("Shipment request was not found.");

    const response = await fetch(PROCESSING_API_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(shipment)
    });

    const responseText = await response.text();
    let result;
    try { result = responseText ? JSON.parse(responseText) : {}; }
    catch { result = { Message: responseText }; }
    if (!response.ok) {
      throw new Error(result.Message || result.message || result.Error || result.error || `HTTP Error: ${response.status}`);
    }

    await finishProcessing(result);
  } catch (error) {
    console.error("Shipment processing request failed:", error);
    await finishProcessing({
      Success: false,
      Status: "Optimizer response unavailable",
      Message: error.message || String(error)
    });
  }
}

document.addEventListener("processing:api-request", runProcessingRequest, { once: true });
