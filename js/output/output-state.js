/* ===================== Shipment Output State Store ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { STORAGE_KEYS, utils } = LR;

  const outputState = {
    containerData: null,
    warehouseData: null,
    commitData: null,

    load() {
      this.containerData = utils.normalizeKeys(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.CONTAINER_RESULT) || "null"));
      this.warehouseData = utils.normalizeKeys(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.WAREHOUSE_RESULT) || "null"));
      this.commitData = utils.normalizeKeys(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.COMMIT_RESULT) || "null"));
    },

    getBestData() {
      if (this.commitData && utils.isOk(this.commitData)) return this.commitData;
      if (this.warehouseData) return this.warehouseData;
      return this.containerData;
    }
  };

  LR.outputState = outputState;
})(window.LogiRoute);
