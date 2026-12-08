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
      if (this.commitData && utils.isOk(this.commitData)) {
        const committed = this.commitData;
        const planned = this.warehouseData || {};
        const preferRows = (key) => Array.isArray(committed[key]) && committed[key].length
          ? committed[key]
          : (planned[key] || []);
        const plannedTrucks = planned.Trucks || [];
        const committedTrucks = committed.Trucks || [];
        const trucks = committedTrucks.length
          ? committedTrucks.map((truck) => {
              const plannedTruck = plannedTrucks.find((item) => Number(item.TruckID) === Number(truck.TruckID)) || {};
              const truckRelocations = truck.TruckRelocations?.length
                ? truck.TruckRelocations
                : (plannedTruck.TruckRelocations || plannedTruck.Relocations || []);
              return { ...plannedTruck, ...truck, TruckRelocations: truckRelocations };
            })
          : plannedTrucks;
        return {
          ...planned,
          ...committed,
          Trucks: trucks,
          Warehouses: preferRows("Warehouses"),
          WarehouseAllocations: preferRows("WarehouseAllocations"),
          Relocations: preferRows("Relocations"),
          WarehouseAnalysis: { ...(planned.WarehouseAnalysis || {}), ...(committed.WarehouseAnalysis || {}) },
          UnallocatedProductIds: committed.UnallocatedProductIds || planned.UnallocatedProductIds || [],
          ShortestDistances: committed.ShortestDistances || planned.ShortestDistances || {},
          RoutingAnalysis: committed.RoutingAnalysis || planned.RoutingAnalysis || {}
        };
      }
      if (this.warehouseData) return this.warehouseData;
      return this.containerData;
    }
  };

  LR.outputState = outputState;
})(window.LogiRoute);
