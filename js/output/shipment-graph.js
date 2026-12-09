/* ===================== Full-Page Realistic Map-Style Sequential Floyd-Warshall Graph ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { CURRENCY, utils } = LR;
  const { icon, escapeHtml, formatNumber, isOk } = utils;

  const TRUCK_COLORS = ["#D97706", "#0284C7", "#7C3AED", "#15803D", "#C2410C", "#BE185D"];

  let rafId = null;
  let simState = {
    playing: true,
    speed: 1,
    elapsedMs: 0,
    lastTs: 0
  };

  function stopAnimation() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  /*
   * Use a schematic network, rather than a geographic map, so the optimizer's
   * source and warehouse connections remain easy to scan at a glance.
   */
  function computeMapCoordinates(warehouses) {
    const W = 1200, H = 700;
    const coords = new Map();

    // The shipment source is always the entry point at the top of the graph.
    coords.set("DEPOT", {
      x: Math.round(W / 2),
      y: 88,
      isDepot: true,
      w: { WarehouseID: "DEPOT", WarehouseName: "Shipment Source" }
    });

    const count = warehouses.length;

    // A partially populated result can still be displayed as an empty source
    // node instead of throwing while the output page is loading.
    if (!count) return coords;

    if (count === 1) {
      coords.set(Number(warehouses[0].WarehouseID), { x: 600, y: 350, w: warehouses[0] });
      return coords;
    }

    if (count === 2) {
      coords.set(Number(warehouses[0].WarehouseID), { x: 375, y: 315, w: warehouses[0] });
      coords.set(Number(warehouses[1].WarehouseID), { x: 825, y: 315, w: warehouses[1] });
      return coords;
    }

    // The first slots intentionally create a branching routing diagram.
    warehouses.forEach((w, idx) => {
      // Distribute nodes around a broad ring, leaving room for labels and edge details.
      const angle = -Math.PI / 2 + (2 * Math.PI * idx / count);
      const x = Math.round(W / 2 + Math.cos(angle) * Math.min(475, 180 + count * 24));
      const y = Math.round(390 + Math.sin(angle) * Math.min(245, 105 + count * 12));
      coords.set(Number(w.WarehouseID), { x, y, w });
    });

    return coords;
  }

  /* Build chronological timeline for a single container route:
     DEPOT -> Stop 1 -> Stop 2 -> ... -> Last Stop */
  function buildTruckSimulation(truck, idx, data, warehouseNameOf) {
    const truckId = Number(truck.TruckID);
    const color = TRUCK_COLORS[idx % TRUCK_COLORS.length];
    const allocs = (data.WarehouseAllocations || []).filter((a) => Number(a.TruckID) === truckId);
    const prodTargetMap = new Map();
    allocs.forEach((a) => prodTargetMap.set(Number(a.ProductID), Number(a.WarehouseID)));

    const globalMap = data.ProductWarehouseMap || {};
    const incomingCargo = (truck.Products || []).map((p) => {
      const pid = Number(p.ProductID);
      const targetWh = prodTargetMap.get(pid) ?? Number(globalMap[pid] ?? globalMap[String(pid)] ?? 0);
      return {
        kind: "incoming",
        productId: pid,
        name: p.ProductName || `Product #${pid}`,
        weight: Number(p.Weight || 0),
        volume: Number(p.Volume || 0),
        value: Number(p.Value || 0),
        isMandatory: Boolean(p.IsMandatory),
        targetWhId: targetWh,
        targetWhName: warehouseNameOf(targetWh)
      };
    });

    const truckRelocs = (truck.TruckRelocations && truck.TruckRelocations.length)
      ? truck.TruckRelocations
      : (data.Relocations || []).filter((r) => Number(r.TruckID) === truckId);

    const relocCargo = truckRelocs.map((r) => ({
      kind: "reloc",
      productId: Number(r.ProductID),
      name: `${r.ProductName || "Product #" + r.ProductID} (x${r.Quantity || 1})`,
      weight: Number(r.Weight || 0) * Number(r.Quantity || 1),
      volume: Number(r.Volume || 0) * Number(r.Quantity || 1),
      value: Number(r.Value || 0),
      sourceWhId: Number(r.SourceWarehouseID),
      sourceWhName: warehouseNameOf(r.SourceWarehouseID),
      destWhId: Number(r.DestinationWarehouseID),
      destWhName: warehouseNameOf(r.DestinationWarehouseID)
    }));

    let route = Array.isArray(truck.ShortestRouteWarehouseIDs) && truck.ShortestRouteWarehouseIDs.length
      ? truck.ShortestRouteWarehouseIDs.map(Number)
      : (truck.TargetWarehouseIDs || []).map(Number);

    if (!route.length && incomingCargo.length) {
      route = [...new Set(incomingCargo.map((c) => c.targetWhId).filter(Boolean))];
    }

    const legs = Array.isArray(truck.RouteLegs) ? truck.RouteLegs : [];
    const distMap = data.ShortestDistances || {};

    // Expand target stops with Floyd-Warshall intermediate warehouses when provided.
    const visualStops = route.length ? ["DEPOT"] : [];
    route.forEach((targetId, targetIndex) => {
      if (targetIndex === 0) {
        visualStops.push(targetId);
        return;
      }
      const fromId = route[targetIndex - 1];
      const leg = legs.find((item) => Number(item.FromWarehouseID) === fromId && Number(item.ToWarehouseID) === targetId);
      const path = leg?.PathWarehouseIDs || leg?.ShortestPathWarehouseIDs || leg?.WarehousePathIDs || [];
      const expanded = path.map(Number);
      const points = expanded.length ? [fromId, ...expanded, targetId] : [fromId, targetId];
      points.forEach((point) => {
        if (Number(visualStops[visualStops.length - 1]) !== point) visualStops.push(point);
      });
    });
    const segments = [];
    const DWELL_MS = 1050;

    if (visualStops.length > 0) {
      segments.push({ type: "dwell", stopNode: "DEPOT", stopIndex: -1, durationMs: 650 });
      for (let i = 0; i < visualStops.length - 1; i++) {
        const fromNode = visualStops[i];
        const toNode = visualStops[i + 1];
        const distKm = fromNode === "DEPOT" ? 0 : Number(distMap[`${fromNode}->${toNode}`] ?? 0);
        const moveMs = (fromNode === "DEPOT"
          ? 1450
          : Math.max(1350, Math.min(2500, 1450 + distKm * 3.5))) * 2.6;

        segments.push({
          type: "move",
          fromNode,
          toNode,
          distKm,
          stopIndex: Math.max(-1, route.indexOf(Number(toNode))), // keep transit nodes from counting as delivery stops
          durationMs: moveMs
        });
        const deliveryIndex = route.indexOf(Number(toNode));
        if (deliveryIndex >= 0) {
          segments.push({
            type: "dwell",
            stopNode: toNode,
            stopIndex: deliveryIndex,
            durationMs: deliveryIndex === route.length - 1 ? 1400 : DWELL_MS
          });
        }
      }
    }

    const totalDurationMs = segments.reduce((s, seg) => s + seg.durationMs, 0);
    const reportedDistance = Number(truck.ShortestRouteDistance ?? truck.shortestRouteDistance);
    const routeDistance = Number.isFinite(reportedDistance) && reportedDistance > 0
      ? reportedDistance
      : segments.reduce((sum, segment) => sum + (segment.type === "move" ? segment.distKm : 0), 0);

    return {
      truckId,
      truckName: truck.TruckName || `Container #${truckId}`,
      maxWeight: Number(truck.MaxWeight || 0),
      maxVolume: Number(truck.MaxVolume || 0),
      route,
      visualStops,
      legs,
      distance: routeDistance,
      cost: Number(truck.EstimatedRouteCost || (Number(truck.ShortestRouteDistance || 0) * 150)),
      incomingCargo,
      relocCargo,
      segments,
      totalDurationMs,
      color,
      hasRoute: route.length > 0
    };
  }

  /* Evaluate exact state of a truck given its local elapsed time (0 .. totalDurationMs) */
  function evaluateTruckState(sim, localMs, statusOverride) {
    if (!sim.hasRoute) {
      return {
        activeSeg: null,
        segProgress: 0,
        moving: false,
        statusLabel: "Idle (No Cargo)",
        badgeClass: "",
        currentLocationText: "Depot (Unassigned)",
        nextLocationText: "No Stops",
        activeEdge: null,
        activeNodeId: null,
        nextNodeId: null,
        visitedNodes: [],
        currentWeight: 0,
        currentVolume: 0,
        cargoItems: []
      };
    }

    const clamped = Math.max(0, Math.min(localMs, sim.totalDurationMs));
    let acc = 0;
    let activeSeg = sim.segments[0];
    let segProgress = 0;

    for (const seg of sim.segments) {
      if (clamped <= acc + seg.durationMs) {
        activeSeg = seg;
        segProgress = seg.durationMs > 0 ? (clamped - acc) / seg.durationMs : 1;
        break;
      }
      acc += seg.durationMs;
    }

    const reachedRouteIdx = statusOverride === "completed"
      ? sim.route.length - 1
      : statusOverride === "queued"
        ? -1
        : (activeSeg.type === "dwell" ? activeSeg.stopIndex : activeSeg.stopIndex);

    const visitedWhSet = reachedRouteIdx >= 0
      ? new Set(sim.route.slice(0, reachedRouteIdx + 1))
      : new Set();

    const cargoItems = [];
    let currentWeight = 0;
    let currentVolume = 0;

    sim.incomingCargo.forEach((item) => {
      const delivered = visitedWhSet.has(item.targetWhId);
      if (!delivered) {
        currentWeight += item.weight;
        currentVolume += item.volume;
      }
      cargoItems.push({
        name: item.name,
        weight: item.weight,
        volume: item.volume,
        delivered,
        badge: delivered ? `Delivered @ WH #${item.targetWhId}` : `To WH #${item.targetWhId}`,
        badgeClass: delivered ? "ok" : "m"
      });
    });

    sim.relocCargo.forEach((item) => {
      const srcIdx = sim.route.indexOf(item.sourceWhId);
      const dstIdx = sim.route.indexOf(item.destWhId, Math.max(0, srcIdx));
      const pickedUp = srcIdx >= 0 && reachedRouteIdx >= srcIdx;
      const droppedOff = dstIdx >= 0 && reachedRouteIdx >= dstIdx;
      const onBoard = pickedUp && !droppedOff;

      if (onBoard) {
        currentWeight += item.weight;
        currentVolume += item.volume;
      }

      cargoItems.push({
        name: item.name,
        weight: item.weight,
        volume: item.volume,
        delivered: droppedOff,
        badge: droppedOff
          ? `Relocated @ WH #${item.destWhId}`
          : onBoard
            ? `In Transit -> WH #${item.destWhId}`
            : `Pickup @ WH #${item.sourceWhId}`,
        badgeClass: droppedOff ? "ok" : onBoard ? "rel" : ""
      });
    });

    if (statusOverride === "completed") {
      const lastWh = sim.route[sim.route.length - 1];
      return {
        activeSeg: null,
        segProgress: 1,
        moving: false,
        statusLabel: "Route Completed",
        badgeClass: "ok",
        currentLocationText: `Finished @ WH #${lastWh}`,
        nextLocationText: "All Deliveries Done",
        activeEdge: null,
        activeNodeId: null,
        nextNodeId: null,
        visitedNodes: sim.route,
        currentWeight,
        currentVolume,
        cargoItems
      };
    }

    if (statusOverride === "queued") {
      return {
        activeSeg: null,
        segProgress: 0,
        moving: false,
        statusLabel: "Queued (Waiting)",
        badgeClass: "",
        currentLocationText: "Waiting at Dispatch Hub",
        nextLocationText: `First Stop: WH #${sim.route[0]}`,
        activeEdge: null,
        activeNodeId: null,
        nextNodeId: null,
        visitedNodes: [],
        currentWeight,
        currentVolume,
        cargoItems
      };
    }

    const nextRouteWh = sim.route[Math.min(sim.route.length - 1, reachedRouteIdx + 1)];
    const isFinalStop = activeSeg.type === "dwell" && activeSeg.stopIndex === sim.route.length - 1;

    return {
      activeSeg,
      segProgress,
      moving: activeSeg.type === "move",
      statusLabel: activeSeg.type === "move" ? "Driving Route" : (activeSeg.stopNode === "DEPOT" ? "Departing Hub" : "Unloading / Loading"),
      badgeClass: activeSeg.type === "move" ? "rel" : "m",
      currentLocationText: activeSeg.type === "move"
        ? (activeSeg.fromNode === "DEPOT"
            ? `Dispatch Hub \u2192 WH #${activeSeg.toNode}`
            : `On Highway: WH #${activeSeg.fromNode} \u2192 WH #${activeSeg.toNode}`)
        : (activeSeg.stopNode === "DEPOT" ? "Dispatch Hub" : `At WH #${activeSeg.stopNode}`),
      nextLocationText: isFinalStop
        ? "Final Stop Reached"
        : activeSeg.type === "move"
          ? `WH #${activeSeg.toNode}${activeSeg.distKm > 0 ? ` (${formatNumber(activeSeg.distKm)} KM)` : " (Entry)"}`
          : `Next: WH #${nextRouteWh}`,
      activeEdge: activeSeg.type === "move" ? [activeSeg.fromNode, activeSeg.toNode] : null,
      activeNodeId: activeSeg.type === "dwell" ? activeSeg.stopNode : null,
      nextNodeId: activeSeg.type === "move" ? activeSeg.toNode : (!isFinalStop ? nextRouteWh : null),
      visitedNodes: [...visitedWhSet],
      currentWeight,
      currentVolume,
      cargoItems
    };
  }

  /* Animated cargo-container transport marker. */
  function renderBusTruckSvgMarkup(color, truckName) {
    const label = escapeHtml(truckName.length > 16 ? truckName.slice(0, 15) + "…" : truckName);
    return `
      <g class="graph-truck-inner">
        <g class="graph-truck-body" transform="translate(-36,-28)">
          <!-- Ground Shadow -->
          <ellipse cx="36" cy="31" rx="34" ry="5" fill="rgba(71,85,105,0.18)"/>
          <!-- Cargo / Bus Body -->
          <rect x="2" y="5" width="44" height="22" rx="4" fill="#1E293B" stroke="${color}" stroke-width="2"/>
          <!-- Side Windows / Ribs -->
          <rect x="7" y="9" width="9" height="7" rx="1.5" fill="#38BDF8" opacity="0.75"/>
          <rect x="19" y="9" width="9" height="7" rx="1.5" fill="#38BDF8" opacity="0.75"/>
          <rect x="31" y="9" width="9" height="7" rx="1.5" fill="#38BDF8" opacity="0.75"/>
          <!-- Front Cab -->
          <path d="M46 8 L61 8 C65 8 68 12 68 17 L68 27 L46 27 Z" fill="${color}"/>
          <!-- Windshield -->
          <path d="M50 10 L60 10 C63 10 65 13 65 17 L50 17 Z" fill="#BAE6FD"/>
          <!-- Headlight Beam -->
          <polygon points="68,20 88,13 88,28 68,25" fill="rgba(253,224,71,0.28)"/>
          <circle cx="66.5" cy="22.5" r="2" fill="#FEF08A"/>
          <!-- Rotating Wheels -->
          <g transform="translate(15,28)"><g class="graph-truck-wheel"><circle r="5.5" fill="#090D14" stroke="#94A3B8" stroke-width="2"/><circle r="2" fill="#E2E8F0"/></g></g>
          <g transform="translate(56,28)"><g class="graph-truck-wheel"><circle r="5.5" fill="#090D14" stroke="#94A3B8" stroke-width="2"/><circle r="2" fill="#E2E8F0"/></g></g>
        </g>
        <g transform="translate(0,-38)">
          <rect class="graph-truck-tag-bg" x="-58" y="-10" width="116" height="18" rx="9" style="--truck-color:${color}"/>
          <text class="graph-truck-tag-txt" x="0" y="-1">${label}</text>
        </g>
      </g>`;
  }

  function renderShipmentGraph() {
    stopAnimation();
    simState.playing = true;
    const root = document.getElementById("shipment-root");
    if (!root) return;

    const data = LR.outputState.getBestData();
    if (!data || !Array.isArray(data.Trucks) || !data.Trucks.length) {
      root.innerHTML = `<div class="card empty"><b>No Shipment Route Data</b><p>Run shipment processing first to view the live Floyd-Warshall map simulation.</p></div>`;
      return;
    }

    const routing = data.RoutingAnalysis || {};
    const graphWarehouses = (routing.GraphWarehouses && routing.GraphWarehouses.length)
      ? routing.GraphWarehouses
      : (data.Warehouses || []);

    const warehouseNameOf = (id) => {
      const found = graphWarehouses.find((w) => Number(w.WarehouseID) === Number(id));
      return found ? (found.WarehouseName || `WH #${id}`) : `WH #${id}`;
    };

    const nodeCoords = computeMapCoordinates(graphWarehouses);
    const selectedWarehouseIds = new Set((data.Warehouses || []).map((w) => Number(w.WarehouseID)));
    const relocationDestinationIds = new Set((data.Relocations || []).map((r) => Number(r.DestinationWarehouseID)));

    // Road edges between map warehouses + entry edges from DEPOT to first stop of each route
    const edges = [];

    const addEdge = (a, b, dist, isDepotEdge = false, isOneWay = false) => {
      if (!nodeCoords.has(a) || !nodeCoords.has(b) || a === b) return;
      const pairKey = isOneWay ? `${String(a)}>${String(b)}` : [String(a), String(b)].sort().join("-");
      const existing = edges.find((edge) => edge.pairKey === pairKey);
      if (!existing) {
        edges.push({ from: a, to: b, dist: Number(dist), pairKey, isDepotEdge, isOneWay });
      } else if (Number(dist) < existing.dist) {
        existing.dist = Number(dist);
      }
    };

    if (Array.isArray(routing.RoadEdges) && routing.RoadEdges.length) {
      routing.RoadEdges.forEach((e) => addEdge(Number(e.FromWarehouseID), Number(e.ToWarehouseID), e.DistanceKM, false,
        utils.bool(e.IsOneWay ?? e.isOneWay ?? e.OneWay ?? e.oneWay)));
    } else {
      Object.entries(data.ShortestDistances || {}).forEach(([key, dist]) => {
        const [a, b] = key.split("->").map(Number);
        addEdge(a, b, dist);
      });
    }

    const truckSims = data.Trucks.map((t, idx) => buildTruckSimulation(t, idx, data, warehouseNameOf));
    const activeSims = truckSims.filter((ts) => ts.hasRoute);
    activeSims.forEach((ts) => {
      if (ts.route.length) addEdge("DEPOT", ts.route[0], 0, true);
    });

    // Give each truck a dedicated turn so only one route is animated at a time.
    const routeDurations = activeSims.map((ts) => Math.max(2000, ts.totalDurationMs));
    const totalCycleMs = Math.max(2000, routeDurations.reduce((sum, duration) => sum + duration, 0));

    const firstSim = activeSims[0];
    const committed = Boolean(data.IsCommitted || routing.IsCommitted || (LR.outputState.commitData && isOk(LR.outputState.commitData)));
    const commitFailure = LR.outputState.commitData && !isOk(LR.outputState.commitData)
      ? (LR.outputState.commitData.Message || LR.outputState.commitData.message || "Shipment commit failed.")
      : "";
    const roadKeyFor = (from, to) => {
      const directed = `${String(from)}>${String(to)}`;
      return edges.some((edge) => edge.pairKey === directed)
        ? directed
        : [String(from), String(to)].sort().join("-");
    };
    root.innerHTML = `
      <div class="shipment-stage-grid">
        <!-- LEFT: FULL-HEIGHT REALISTIC LOGISTICS MAP -->
        <div class="graph-canvas-wrap">
          <div class="map-hud-top">
            <div class="map-hud-pill" id="hud-active-route">
              <span class="map-hud-dot" id="hud-dot"></span>
              <span id="hud-route-text">Initializing Map...</span>
            </div>
            <div class="map-hud-pill" id="hud-route-progress" style="color:var(--cyan)">
              Route 1 of ${Math.max(1, activeSims.length)}
            </div>
          </div>

          <svg class="graph-svg" id="shipment-svg" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid meet">
            <!-- Cartographic Map Background Features (Zones + River) -->
            <g aria-hidden="true">
              <path class="map-river" d="M -20 485 Q 240 420, 480 495 T 960 440 T 1240 505"/>
              <path class="map-river-core" d="M -20 485 Q 240 420, 480 495 T 960 440 T 1240 505"/>
              <rect class="map-zone" x="45" y="215" width="145" height="170" rx="18"/>
              <rect class="map-zone" x="260" y="55" width="870" height="490" rx="26"/>
            </g>

            <!-- Highways & Road Links -->
            <defs>
              <marker id="road-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
                <path d="M0,0 L8,4 L0,8 Z" fill="#334155"/>
              </marker>
            </defs>
            <g id="layer-roads">
              ${edges.map((e) => {
                const a = nodeCoords.get(e.from);
                const b = nodeCoords.get(e.to);
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                return `
                  <g class="road-group" data-edge-pair="${e.pairKey}" data-distance="${formatNumber(e.dist)}" data-from="${escapeHtml(warehouseNameOf(e.from))}" data-to="${escapeHtml(warehouseNameOf(e.to))}">
                    <line class="road-hit" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>
                    <title>${escapeHtml(warehouseNameOf(e.from))} ↔ ${escapeHtml(warehouseNameOf(e.to))}: ${formatNumber(e.dist)} km</title>
                    <line class="road-border" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>
                    <line class="road-bed" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>
                    <line class="road-dash" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${e.isOneWay ? 'marker-end="url(#road-arrow)"' : 'marker-start="url(#road-arrow)" marker-end="url(#road-arrow)"'}/>
                    <line class="road-planned" id="planned-road-${e.pairKey}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" style="display:none"/>
                    <line class="road-active" id="active-road-${e.pairKey}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" style="display:none"/>
                  </g>`;
              }).join("")}
            </g>

            <g id="layer-route-lanes" aria-label="The active truck's planned route"></g>

            <!-- Warehouse & Dispatch Hub Pins -->
            <g id="layer-nodes">
              ${[...nodeCoords.entries()].map(([id, info]) => {
                if (info.isDepot) {
                  return `
                    <g class="wh-node network-source" id="wh-node-DEPOT" transform="translate(${info.x},${info.y})">
                      <circle class="wh-halo" cx="0" cy="0" r="47"/>
                      <circle class="network-source-ring" cx="0" cy="0" r="32"/>
                      <circle class="network-source-core" cx="0" cy="0" r="27"/>
                      <text class="network-source-id" x="0" y="7">0</text>
                      <text class="network-source-label" x="0" y="55">SOURCE</text>
                    </g>`;
                }
                const whName = info.w.WarehouseName || `Warehouse #${id}`;
                const shortName = whName.length > 15 ? whName.slice(0, 14) + "…" : whName;
                const selected = selectedWarehouseIds.has(Number(id));
                const relocationTarget = relocationDestinationIds.has(Number(id));
                return `
                  <g class="wh-node ${selected ? "is-selected" : "is-transit"} ${relocationTarget ? "is-relocation-target" : ""}" id="wh-node-${id}" transform="translate(${info.x},${info.y})">
                    <circle class="wh-halo" cx="0" cy="0" r="42"/>
                    <circle class="network-node-ring" cx="0" cy="0" r="29"/>
                    <circle class="network-node-core" cx="0" cy="0" r="25"/>
                    <text class="network-node-id" x="0" y="6">${id}</text>
                    <text class="network-node-name" x="0" y="49">${escapeHtml(shortName)}</text>
                    <text class="network-node-kind" x="0" y="63">${relocationTarget ? "RELOCATION" : selected ? "SELECTED" : "TRANSIT"}</text>
                  </g>`;
              }).join("")}
            </g>

            <!-- Single Active Moving Bus/Truck Layer -->
            <g id="layer-trucks" class="graph-truck-layer">
              ${activeSims.map((ts) => `
                <g class="graph-truck" id="svg-truck-${ts.truckId}" style="display:none">
                  ${renderBusTruckSvgMarkup(ts.color, ts.truckName)}
                </g>`).join("")}
            </g>
          </svg>
          <div class="route-distance-tooltip" id="route-distance-tooltip" role="status" hidden></div>

          <div class="graph-legend">
            <span class="legend-item"><i class="legend-dot" style="background:#D97706"></i>Selected warehouse</span>
            <span class="legend-item"><i class="legend-dot" style="background:#7C3AED"></i>Relocation destination</span>
            <span class="legend-item"><i class="legend-dot" style="background:#94A3B8"></i>Transit node</span>
            ${activeSims.length ? activeSims.map((ts) => `<span class="route-legend-label${ts === firstSim ? " is-focused" : ""}" style="--route-color:${ts.color}"><i class="legend-dot"></i>${escapeHtml(ts.truckName)}</span>`).join("") : `<span class="legend-item">No active truck routes</span>`}
          </div>
        </div>

        <!-- RIGHT: CLEAR LIVE CONTAINER STATE PANEL -->
        <aside class="route-focus-panel" id="route-focus-panel" style="--route-color:${firstSim?.color || "#D97706"}">
          <div class="route-focus-head">
            <span class="route-focus-dot" id="focus-dot"></span>
            <div><span class="route-focus-label">TRUCK ROUTE</span><h3 id="focus-truck">${escapeHtml(firstSim?.truckName || "No truck route")}</h3></div>
            <span class="route-focus-progress" id="side-seq-badge">1 / ${Math.max(1, activeSims.length)}</span>
          </div>
          <div class="route-focus-status" id="focus-status">${firstSim ? "Preparing route" : "No active route"}</div>
          <div class="route-focus-current"><small>LIVE POSITION</small><b id="focus-current">Waiting at Dispatch Hub</b><span id="focus-next">Next stop: -</span></div>
          <div class="route-focus-kpis">
            <div><small>ROUTE DISTANCE</small><b id="focus-distance">${formatNumber(firstSim?.distance || 0)} <span>KM</span></b></div>
            <div><small>THIS ROUTE LEG</small><b id="focus-leg-distance">-</b></div>
          </div>
          <div class="route-focus-pair"><span>From</span><b id="focus-from">${firstSim?.route.length ? escapeHtml(warehouseNameOf(firstSim.route[0])) : "Dispatch Hub"}</b></div>
          <div class="route-focus-pair"><span>To</span><b id="focus-to">${firstSim?.route.length ? escapeHtml(warehouseNameOf(firstSim.route[firstSim.route.length - 1])) : "-"}</b></div>
          <div class="route-focus-chain-label">SHORTEST-PATH VISIT ORDER</div>
          <div class="route-focus-chain" id="focus-chain">${firstSim?.visualStops.slice(1).map((id) => `<span>${escapeHtml(warehouseNameOf(id))}</span>`).join(`<i aria-hidden="true">\u2192</i>`) || "No warehouse stops assigned."}</div>
          <div class="route-commit-action route-commit-status"><p id="commit-feedback" role="status" aria-live="polite">${committed ? "Inventory was committed during processing." : commitFailure ? `Commit failed during processing: ${escapeHtml(commitFailure)}` : "Shipment was not committed during processing."}</p></div>
        </aside>
      </div>
      `;

    const svg = document.getElementById("shipment-svg");
    const distanceTooltip = document.getElementById("route-distance-tooltip");
    svg?.addEventListener("click", (event) => {
      const road = event.target.closest(".road-group");
      if (!road || !distanceTooltip) return;
      const [from, to] = road.dataset.edgePair.split(/[>-]/);
      const a = nodeCoords.get(from) || nodeCoords.get(Number(from));
      const b = nodeCoords.get(to) || nodeCoords.get(Number(to));
      if (!a || !b) return;
      distanceTooltip.textContent = `${road.dataset.from} ↔ ${road.dataset.to}: ${road.dataset.distance} km`;
      const point = svg.createSVGPoint();
      point.x = (a.x + b.x) / 2; point.y = (a.y + b.y) / 2;
      const screen = point.matrixTransform(svg.getScreenCTM());
      const box = svg.parentElement.getBoundingClientRect();
      distanceTooltip.style.left = `${screen.x - box.left}px`;
      distanceTooltip.style.top = `${screen.y - box.top}px`;
      distanceTooltip.hidden = false;
    });
    svg?.addEventListener("click", (event) => {
      if (!event.target.closest(".road-group") && distanceTooltip) distanceTooltip.hidden = true;
    });

    simState.elapsedMs = 0;
    simState.lastTs = performance.now();
    let lastFocusTruckId = firstSim?.truckId ?? null;

    function frame(now) {
      const dt = now - simState.lastTs;
      simState.lastTs = now;
      if (simState.playing) {
        simState.elapsedMs = (simState.elapsedMs + Math.min(dt, 100) * simState.speed) % totalCycleMs;
      }

      let routeClock = simState.elapsedMs;
      let focusedIndex = 0;
      while (focusedIndex < routeDurations.length - 1 && routeClock >= routeDurations[focusedIndex]) {
        routeClock -= routeDurations[focusedIndex];
        focusedIndex += 1;
      }
      const localRouteMs = routeClock;
      const focusedTruck = activeSims[focusedIndex] || null;
      const activeItem = focusedTruck ? { sim: focusedTruck, seqIdx: focusedIndex } : null;

      // Clear map road & node highlights
      document.querySelectorAll(".road-planned, .road-active").forEach((el) => (el.style.display = "none"));
      document.querySelectorAll(".edge-pill-bg").forEach((el) => el.classList.remove("is-active"));
      document.querySelectorAll(".wh-node").forEach((el) => el.classList.remove("is-active", "is-visited", "is-next"));
      document.querySelectorAll(".graph-truck").forEach((el) => (el.style.display = "none"));

      if (activeItem) {
        const ts = activeItem.sim;
        const st = evaluateTruckState(ts, localRouteMs, "active");

        // Update HUD banner
        const hudText = document.getElementById("hud-route-text");
        const hudProg = document.getElementById("hud-route-progress");
        const hudDot = document.getElementById("hud-dot");
        const sideBadge = document.getElementById("side-seq-badge");
        if (hudText) hudText.textContent = `${ts.truckName} — ${st.currentLocationText}`;
        if (hudProg) hudProg.textContent = `Route ${activeItem.seqIdx + 1} of ${activeSims.length}`;
        if (hudDot) hudDot.style.background = ts.color;
        if (sideBadge) sideBadge.textContent = `Route ${activeItem.seqIdx + 1} / ${activeSims.length}`;
        const focusPanel = document.getElementById("route-focus-panel");
        if (focusPanel) focusPanel.style.setProperty("--route-color", ts.color);
        const focusDot = document.getElementById("focus-dot");
        const focusTruck = document.getElementById("focus-truck");
        const focusStatus = document.getElementById("focus-status");
        const focusCurrent = document.getElementById("focus-current");
        const focusNext = document.getElementById("focus-next");
        const focusDistance = document.getElementById("focus-distance");
        const focusLegDistance = document.getElementById("focus-leg-distance");
        const focusFrom = document.getElementById("focus-from");
        const focusTo = document.getElementById("focus-to");
        const focusChain = document.getElementById("focus-chain");
        if (focusDot) focusDot.style.background = ts.color;
        if (focusTruck) focusTruck.textContent = ts.truckName;
        if (focusStatus) { focusStatus.textContent = st.statusLabel; focusStatus.style.color = ts.color; }
        if (focusCurrent) focusCurrent.textContent = st.currentLocationText;
        if (focusNext) focusNext.textContent = st.nextLocationText;
        if (focusDistance) focusDistance.innerHTML = `${formatNumber(ts.distance)} <span>KM</span>`;
        if (focusLegDistance) focusLegDistance.textContent = st.activeSeg?.type === "move"
          ? `${formatNumber(st.activeSeg.distKm)} km`
          : "At stop";
        if (focusFrom) focusFrom.textContent = ts.route.length ? warehouseNameOf(ts.route[0]) : "Dispatch Hub";
        if (focusTo) focusTo.textContent = ts.route.length ? warehouseNameOf(ts.route[ts.route.length - 1]) : "-";
        if (focusChain && lastFocusTruckId !== ts.truckId) {
          focusChain.innerHTML = ts.visualStops.slice(1).map((id) => `<span>${escapeHtml(warehouseNameOf(id))}</span>`).join(`<i aria-hidden="true">\u2192</i>`);
          lastFocusTruckId = ts.truckId;
        }

        // Draw planned Floyd-Warshall route for this active container
        for (let i = 0; i < ts.visualStops.length - 1; i++) {
          const pk = roadKeyFor(ts.visualStops[i], ts.visualStops[i + 1]);
          const plannedEl = document.getElementById(`planned-road-${pk}`);
          if (plannedEl) {
            plannedEl.style.display = "";
            plannedEl.style.setProperty("--active-color", ts.color);
          }
        }

        // Highlight active edge & stops
        if (st.activeEdge) {
          const key = roadKeyFor(st.activeEdge[0], st.activeEdge[1]);
          const activeRoad = document.getElementById(`active-road-${key}`);
          const pillBg = document.getElementById(`pill-bg-${key}`);
          if (activeRoad) {
            activeRoad.style.display = "";
            activeRoad.style.setProperty("--active-color", ts.color);
          }
          if (pillBg) {
            pillBg.classList.add("is-active");
            pillBg.style.setProperty("--active-color", ts.color);
          }
        }

        st.visitedNodes.forEach((id) => document.getElementById(`wh-node-${id}`)?.classList.add("is-visited"));
        if (st.nextNodeId !== null) document.getElementById(`wh-node-${st.nextNodeId}`)?.classList.add("is-next");
        if (st.activeNodeId !== null) document.getElementById(`wh-node-${st.activeNodeId}`)?.classList.add("is-active");
        [st.nextNodeId, st.activeNodeId].filter((id) => id !== null).forEach((id) => {
          document.getElementById(`wh-node-${id}`)?.style.setProperty("--active-color", ts.color);
        });

        // Position & animate ONLY this active truck/bus on map
        const svgTruck = document.getElementById(`svg-truck-${ts.truckId}`);
        if (svgTruck && st.activeSeg) {
          let tx = 0, ty = 0, flipLeft = false;
          if (st.activeSeg.type === "dwell") {
            const pt = nodeCoords.get(st.activeSeg.stopNode) || { x: 115, y: 300 };
            tx = pt.x;
            ty = pt.y - 4;
          } else {
            const pA = nodeCoords.get(st.activeSeg.fromNode) || { x: 115, y: 300 };
            const pB = nodeCoords.get(st.activeSeg.toNode) || { x: 115, y: 300 };
            const u = st.segProgress;
            const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
            tx = pA.x + (pB.x - pA.x) * ease;
            ty = pA.y + (pB.y - pA.y) * ease;
            flipLeft = pB.x < pA.x;
          }
          svgTruck.style.display = "";
          svgTruck.setAttribute("transform", `translate(${tx.toFixed(1)},${ty.toFixed(1)})`);
          svgTruck.classList.toggle("is-paused", !st.moving || !simState.playing);

          const body = svgTruck.querySelector(".graph-truck-body");
          if (body) {
            body.setAttribute("transform", flipLeft ? "translate(36,-28) scale(-1,1)" : "translate(-36,-28)");
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);
  }

  LR.renderShipmentGraph = renderShipmentGraph;
  LR.stopShipmentGraph = stopAnimation;
})(window.LogiRoute);
