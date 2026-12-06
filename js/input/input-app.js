/* ===================== Input Shipment Bootstrap ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { pick, num, bool, asRows, escapeHtml, formatWeight, formatVolume } = LR.utils;

  const CONTAINERS = [];
  const WAREHOUSES = [];
  const COMPANIES = [];
  const PRODUCTS = [];
  const COMPANY_BY_ID = {};
  const PRODUCT_BY_ID = {};

  const TABLES = {
    containers: "Containers",
    warehouses: "Warehouses",
    products: "Products",
    companies: "Companies"
  };

  const mapContainer = (r) => ({
    id: String(pick(r, "ContainerID", "ContainerId", "containerID", "containerId", "ID", "Id")),
    type: pick(r, "ContainerName", "containerName", "ContainerType", "containerType", "Name", "name") ?? "Container",
    weightCapacityKg: num(pick(r, "MaxWeight", "maxWeight", "MaxWeightKg", "WeightCapacity")),
    volumeCapacityM3: num(pick(r, "MaxVolume", "maxVolume", "MaxVolumeM3", "VolumeCapacity"))
  });

  const mapWarehouse = (r) => ({
    id: String(pick(r, "WarehouseID", "WarehouseId", "warehouseID", "warehouseId", "ID", "Id")),
    name: pick(r, "WarehouseName", "warehouseName", "Name", "name") ?? "Warehouse",
    maxWeightKg: num(pick(r, "MaxWeight", "maxWeight", "MaxWeightKg", "maxWeightKg", "WeightCapacity")),
    maxVolumeM3: num(pick(r, "MaxVolume", "maxVolume", "MaxVolumeM3", "maxVolumeM3", "VolumeCapacity"))
  });

  const mapProduct = (r) => ({
    id: String(pick(r, "ProductID", "ProductId", "productID", "productId", "ID", "Id")),
    companyId: String(pick(r, "CompanyID", "CompanyId", "companyID", "companyId")),
    name: pick(r, "ProductName", "productName", "Name", "name") ?? "Product",
    weightKg: num(pick(r, "Weight", "weight", "WeightKg")),
    volumeM3: num(pick(r, "Volume", "volume", "VolumeM3")),
    price: num(pick(r, "Price", "price", "Value", "value")),
    isMandatory: bool(pick(r, "IsMandatory", "isMandatory", "Mandatory"))
  });

  const mapCompany = (r) => {
    const id = String(pick(r, "CompanyID", "CompanyId", "companyID", "companyId", "ID", "Id"));
    return { id, name: pick(r, "CompanyName", "companyName", "Name", "name") ?? `Company ${id}` };
  };

  const companyOf = (companyId) => COMPANY_BY_ID[companyId] || { id: companyId, name: "Unknown company" };

  LR.inputState = {
    CONTAINERS,
    WAREHOUSES,
    COMPANIES,
    PRODUCTS,
    COMPANY_BY_ID,
    PRODUCT_BY_ID,
    companyOf
  };

  let containerSelect, warehouseSelect;
  LR.SelectionSection = {
    init() {
      containerSelect = LR.createMultiSelect({
        rootId: "container-select",
        type: "containers",
        label: "Container Selection",
        labelIcon: "container",
        itemIcon: "container",
        placeholder: "Search and select containers",
        noun: "containers",
        items: CONTAINERS,
        getTitle: (c) => c.type,
        getSearchText: (c) => `${c.type} ${c.id}`,
        getStats: (c) => [
          { icon: "weight", text: `Max ${formatWeight(c.weightCapacityKg)} kg` },
          { icon: "volume", text: `Max ${formatVolume(c.volumeCapacityM3)} m\u00B3` }
        ]
      });

      warehouseSelect = LR.createMultiSelect({
        rootId: "warehouse-select",
        type: "warehouses",
        label: "Warehouse Selection",
        labelIcon: "warehouse",
        itemIcon: "warehouse",
        placeholder: "Search and select warehouses",
        noun: "warehouses",
        items: WAREHOUSES,
        getTitle: (w) => w.name,
        getSearchText: (w) => `${w.name} ${w.id}`,
        getStats: (w) => [
          { icon: "weight", text: `Max ${formatWeight(w.maxWeightKg)} kg` },
          { icon: "volume", text: `Max ${formatVolume(w.maxVolumeM3)} m\u00B3` }
        ]
      });

      containerSelect.init();
      warehouseSelect.init();
    },
    getSelectedContainers: () => (containerSelect ? containerSelect.getSelected() : []),
    getSelectedWarehouses: () => (warehouseSelect ? warehouseSelect.getSelected() : [])
  };

  async function fetchAllData() {
    const [containers, warehouses, products, companies] = await Promise.all(
      [TABLES.containers, TABLES.warehouses, TABLES.products, TABLES.companies]
        .map((tablename) => LR.api.getData({ tablename, Whereclause: "" }))
    );

    CONTAINERS.length = 0; CONTAINERS.push(...asRows(containers).map(mapContainer));
    WAREHOUSES.length = 0; WAREHOUSES.push(...asRows(warehouses).map(mapWarehouse));
    COMPANIES.length = 0; COMPANIES.push(...asRows(companies).map(mapCompany));
    PRODUCTS.length = 0; PRODUCTS.push(...asRows(products).map(mapProduct));

    Object.keys(COMPANY_BY_ID).forEach((k) => delete COMPANY_BY_ID[k]);
    Object.keys(PRODUCT_BY_ID).forEach((k) => delete PRODUCT_BY_ID[k]);
    COMPANIES.forEach((c) => { COMPANY_BY_ID[c.id] = c; });
    PRODUCTS.forEach((p) => { PRODUCT_BY_ID[p.id] = p; });
  }

  async function bootstrap() {
    const gridEl = document.getElementById("product-grid");
    const metaEl = document.getElementById("product-meta");
    if (!gridEl) return;

    gridEl.innerHTML = `<p class="ps-empty">Loading data from server...</p>`;
    metaEl.textContent = "";

    try {
      await fetchAllData();
    } catch (error) {
      gridEl.innerHTML = `<div class="ps-empty ps-error">
        <p>Unable to load data: ${escapeHtml(error.message)}</p>
        <button type="button" class="ps-retry" id="retry-btn">Retry</button>
      </div>`;
      document.getElementById("retry-btn").addEventListener("click", bootstrap);
      return;
    }

    LR.SelectionSection.init();
    LR.ProductSection.init();
    LR.ShipmentSection.init();
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})(window.LogiRoute);
