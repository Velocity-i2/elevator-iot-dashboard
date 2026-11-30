// =========================================================================
// FIXED FIREBASE REALTIME DATABASE URL (Set your project URL once here)
// =========================================================================
const FIREBASE_BASE_URL = "https://elevator-iot-monitor-6474c-default-rtdb.asia-southeast1.firebasedatabase.app";

const ELEVATOR_MODES = {
  0: "Inspection",
  1: "Self-Learning",
  2: "Re-leveling",
  3: "Fire Return",
  4: "Fireman",
  5: "Fault",
  6: "Attendant",
  7: "Normal",
  8: "Car Lock",
  9: "Parking",
  10: "Return Level",
  11: "Rescue",
  12: "Tuning",
  13: "Keypad",
  14: "Terminal Check",
  15: "VIP Mode"
};

const DOOR_STATES = {
  0: "Unknown",
  1: "Opening",
  2: "Fully Open",
  3: "Closing",
  4: "Fully Closed"
};

const LOAD_STATES = {
  0: "Light Load",
  1: "Half Load",
  2: "Full Load",
  3: "Overload"
};

const LIGHT_CURTAIN_STATES = {
  0: "Clear",
  1: "Triggered",
  2: "Fault",
  3: "Clear"
};

let devicesMap = {};
let activeDeviceId = localStorage.getItem("vel_active_device_id") || "";
let pollTimer = null;

let state = {
  deviceName: "Tower A",
  minFloor: 1,
  maxFloor: 12,
  useGroundLabel: true,
  currentFloor: 1,
  direction: 0,
  doorState: 4,
  loadState: 0,
  lightCurtain: 0,
  mode: 7,
  faultCode: 0,
  busVoltage: 0.0,
  outputCurrent: 0.0,
  temperature: 0.0,
  speed: 0.0,
  ratedSpeed: 1.5,
  position: 0.0,
  totalTrips: 0,
  totalDistance: 0,
  doorCycles: 0,
  runHours: 0,
  powerOnHours: 0,
  safetyOk: true,
  doorLocked: true,
  doorZoneActive: true,
  brakeActive: false,
  energySaving: false,
  fireSignal: false,
  seismicSignal: false,
  motorOverheat: false,
  boardsOnline: true,
  maintenanceDays: 180,
  lightOn: true,
  fanOn: true,
  carLockActive: false,
  directRunActive: false,
  bookedFloors: new Set()
};

const el = {
  dashboardGrid: document.getElementById("dashboardGrid"),
  elevatorSubtitle: document.getElementById("elevatorSubtitle"),
  deviceSelector: document.getElementById("deviceSelector"),
  activeDeviceTag: document.getElementById("activeDeviceTag"),
  connDot: document.getElementById("connDot"),
  connLabel: document.getElementById("connLabel"),
  modeBadge: document.getElementById("modeBadge"),
  dirUp: document.getElementById("dirUp"),
  dirDown: document.getElementById("dirDown"),
  currentFloor: document.getElementById("currentFloor"),
  doorStatus: document.getElementById("doorStatus"),
  loadStatus: document.getElementById("loadStatus"),
  faultStatus: document.getElementById("faultStatus"),
  busVoltage: document.getElementById("busVoltage"),
  outputCurrent: document.getElementById("outputCurrent"),
  systemTemp: document.getElementById("systemTemp"),
  carSpeed: document.getElementById("carSpeed"),
  carPosition: document.getElementById("carPosition"),
  totalTrips: document.getElementById("totalTrips"),
  totalDistance: document.getElementById("totalDistance"),
  doorCycles: document.getElementById("doorCycles"),
  runHours: document.getElementById("runHours"),
  powerOnHours: document.getElementById("powerOnHours"),
  safetyStatus: document.getElementById("safetyStatus"),
  doorLockStatus: document.getElementById("doorLockStatus"),
  doorZoneStatus: document.getElementById("doorZoneStatus"),
  lightCurtainStatus: document.getElementById("lightCurtainStatus"),
  brakeStatus: document.getElementById("brakeStatus"),
  energySavingStatus: document.getElementById("energySavingStatus"),
  fireEmergencyStatus: document.getElementById("fireEmergencyStatus"),
  motorThermalStatus: document.getElementById("motorThermalStatus"),
  boardCommStatus: document.getElementById("boardCommStatus"),
  maintenanceDays: document.getElementById("maintenanceDays"),
  floorGrid: document.getElementById("floorGrid"),
  activeCallsList: document.getElementById("activeCallsList"),
  btnMainFloor: document.getElementById("btnMainFloor"),
  toggleLight: document.getElementById("toggleLight"),
  toggleFan: document.getElementById("toggleFan"),
  toggleLock: document.getElementById("toggleLock"),
  toggleDirect: document.getElementById("toggleDirect"),
  statusLightText: document.getElementById("statusLightText"),
  statusFanText: document.getElementById("statusFanText"),
  statusLockText: document.getElementById("statusLockText"),
  statusDirectText: document.getElementById("statusDirectText"),
  toast: document.getElementById("toast"),
  settingsModal: document.getElementById("settingsModal"),
  cfgDeviceId: document.getElementById("cfgDeviceId"),
  cfgName: document.getElementById("cfgName"),
  cfgMinFloor: document.getElementById("cfgMinFloor"),
  cfgMaxFloor: document.getElementById("cfgMaxFloor"),
  cfgGroundLabel: document.getElementById("cfgGroundLabel")
};

function formatFloorLabel(floorIndex) {
  if (state.useGroundLabel && floorIndex === state.minFloor) {
    return "G";
  }
  if (state.useGroundLabel && state.minFloor === 1) {
    return String(floorIndex - 1);
  }
  return String(floorIndex);
}

function formatFloorName(floorIndex) {
  const lbl = formatFloorLabel(floorIndex);
  return lbl === "G" ? "Ground (G)" : `Floor ${lbl}`;
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.remove("show"), 2600);
}

document.querySelectorAll(".m-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".m-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    const target = tab.dataset.target;
    el.dashboardGrid.classList.remove("filter-controls", "filter-status");
    if (target === "controls") el.dashboardGrid.classList.add("filter-controls");
    if (target === "status") el.dashboardGrid.classList.add("filter-status");
  });
});

function renderFloorGrid() {
  el.floorGrid.innerHTML = "";
  for (let f = state.minFloor; f <= state.maxFloor; f++) {
    const btn = document.createElement("button");
    btn.className = "floor-btn";
    btn.dataset.floor = f;

    if (f === state.currentFloor) btn.classList.add("current");
    if (state.bookedFloors.has(f)) btn.classList.add("booked");

    const label = document.createElement("span");
    label.textContent = formatFloorLabel(f);
    btn.appendChild(label);

    if (f === state.currentFloor) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = "Here";
      btn.appendChild(tag);
    } else if (state.bookedFloors.has(f)) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = "Booked";
      btn.appendChild(tag);
    } else if (state.useGroundLabel && f === state.minFloor) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = "Ground";
      btn.appendChild(tag);
    }

    btn.addEventListener("click", () => handleBookFloor(f));
    el.floorGrid.appendChild(btn);
  }
}

function renderUI() {
  const displayName = state.deviceName || activeDeviceId || "Elevator";
  el.elevatorSubtitle.textContent = `${displayName} • Live Telemetry`;
  el.activeDeviceTag.textContent = activeDeviceId ? `ID: ${activeDeviceId}` : "No Device Selected";

  el.modeBadge.textContent = state.carLockActive
    ? "Car Lock"
    : (ELEVATOR_MODES[state.mode] || "Normal");
  el.currentFloor.textContent = formatFloorLabel(state.currentFloor);

  el.btnMainFloor.querySelector("span").textContent = state.useGroundLabel
    ? "Ground (G)"
    : `Floor ${state.minFloor}`;

  el.dirUp.classList.toggle("active", state.direction === 1);
  el.dirDown.classList.toggle("active", state.direction === 2);

  el.doorStatus.textContent = DOOR_STATES[state.doorState] || "Closed";
  el.loadStatus.textContent = LOAD_STATES[state.loadState] || "Light Load";

  if (state.faultCode === 0) {
    el.faultStatus.textContent = "No Fault";
    el.faultStatus.className = "state-val ok";
  } else {
    el.faultStatus.textContent = `Code ${state.faultCode}`;
    el.faultStatus.className = "state-val err";
  }

  el.busVoltage.textContent = `${state.busVoltage.toFixed(1)} V`;
  el.outputCurrent.textContent = `${state.outputCurrent.toFixed(1)} A`;
  el.systemTemp.textContent = `${state.temperature.toFixed(1)} °C`;
  el.carSpeed.textContent = `${state.speed.toFixed(2)} / ${state.ratedSpeed.toFixed(2)} m/s`;
  el.carPosition.textContent = `${state.position.toFixed(2)} m`;
  el.totalTrips.textContent = state.totalTrips.toLocaleString();
  el.totalDistance.textContent = `${state.totalDistance.toLocaleString()} m`;
  el.doorCycles.textContent = state.doorCycles.toLocaleString();
  el.runHours.textContent = `${state.runHours.toLocaleString()} h`;
  el.powerOnHours.textContent = `${state.powerOnHours.toLocaleString()} h`;

  el.safetyStatus.textContent = state.safetyOk ? "OK" : "Open";
  el.safetyStatus.className = `pill-status ${state.safetyOk ? "ok" : "err"}`;

  el.doorLockStatus.textContent = state.doorLocked ? "Locked" : "Unlocked";
  el.doorLockStatus.className = `pill-status ${state.doorLocked ? "ok" : "neutral"}`;

  el.doorZoneStatus.textContent = state.doorZoneActive ? "In Zone" : "Between Floors";
  el.doorZoneStatus.className = `pill-status ${state.doorZoneActive ? "ok" : "neutral"}`;

  const lcText = LIGHT_CURTAIN_STATES[state.lightCurtain] || "Clear";
  el.lightCurtainStatus.textContent = lcText;
  el.lightCurtainStatus.className = `pill-status ${state.lightCurtain === 2 ? "err" : (state.lightCurtain === 1 ? "warn" : "neutral")}`;

  el.brakeStatus.textContent = state.brakeActive ? "Released" : "Engaged";
  el.brakeStatus.className = `pill-status ${state.brakeActive ? "ok" : "neutral"}`;

  el.energySavingStatus.textContent = state.energySaving ? "Active" : "Inactive";
  el.energySavingStatus.className = `pill-status ${state.energySaving ? "ok" : "neutral"}`;

  const hasEmergency = state.fireSignal || state.seismicSignal;
  el.fireEmergencyStatus.textContent = state.fireSignal ? "Fire Alert" : (state.seismicSignal ? "Seismic Alert" : "Normal");
  el.fireEmergencyStatus.className = `pill-status ${hasEmergency ? "err" : "ok"}`;

  el.motorThermalStatus.textContent = state.motorOverheat ? "Overheat" : "Normal";
  el.motorThermalStatus.className = `pill-status ${state.motorOverheat ? "err" : "ok"}`;

  el.boardCommStatus.textContent = state.boardsOnline ? "All Online" : "Check Bus";
  el.boardCommStatus.className = `pill-status ${state.boardsOnline ? "ok" : "warn"}`;

  el.maintenanceDays.textContent = `${state.maintenanceDays} Days`;
  el.maintenanceDays.className = `pill-status ${state.maintenanceDays <= 15 ? "warn" : "neutral"}`;

  el.toggleLight.checked = state.lightOn;
  el.statusLightText.textContent = state.lightOn ? "On" : "Off";

  el.toggleFan.checked = state.fanOn;
  el.statusFanText.textContent = state.fanOn ? "On" : "Off";

  el.toggleLock.checked = state.carLockActive;
  el.statusLockText.textContent = state.carLockActive ? "Locked" : "Unlocked";

  el.toggleDirect.checked = state.directRunActive;
  el.statusDirectText.textContent = state.directRunActive ? "Active" : "Off";

  el.activeCallsList.innerHTML = "";
  if (state.bookedFloors.size === 0) {
    const empty = document.createElement("span");
    empty.className = "empty-queue";
    empty.textContent = "None";
    el.activeCallsList.appendChild(empty);
  } else {
    Array.from(state.bookedFloors)
      .sort((a, b) => a - b)
      .forEach((f) => {
        const chip = document.createElement("span");
        chip.className = "queue-chip";
        chip.textContent = formatFloorName(f);
        el.activeCallsList.appendChild(chip);
      });
  }

  renderFloorGrid();
}

function getBaseUrl() {
  return FIREBASE_BASE_URL.replace(/\/$/, "");
}

function updateDeviceDropdown() {
  const ids = Object.keys(devicesMap);
  el.deviceSelector.innerHTML = "";

  if (ids.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No Devices Online";
    el.deviceSelector.appendChild(opt);
    return;
  }

  if (!activeDeviceId || !devicesMap[activeDeviceId]) {
    activeDeviceId = ids[0];
    localStorage.setItem("vel_active_device_id", activeDeviceId);
  }

  ids.forEach((id) => {
    const dev = devicesMap[id] || {};
    const label = (dev.info && dev.info.name) ? `${dev.info.name} (${id})` : id;
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = label;
    if (id === activeDeviceId) opt.selected = true;
    el.deviceSelector.appendChild(opt);
  });
}

function applySelectedDeviceData() {
  const dev = devicesMap[activeDeviceId];
  if (!dev) return;

  const info = dev.info || {};
  const data = dev.status || {};

  state.deviceName = info.name || activeDeviceId;
  state.minFloor = Number(info.minFloor ?? data.minFloor ?? 1);
  state.maxFloor = Number(info.maxFloor ?? data.maxFloor ?? 12);
  state.useGroundLabel = info.useGroundLabel !== false;

  state.currentFloor = data.currentFloor ?? state.currentFloor;
  state.direction = data.direction ?? 0;
  state.doorState = data.doorState ?? 4;
  state.loadState = data.loadState ?? 0;
  state.lightCurtain = data.lightCurtain ?? 0;
  state.mode = data.mode ?? 7;
  state.faultCode = data.faultCode ?? 0;
  state.busVoltage = Number(data.busVoltage ?? 0);
  state.outputCurrent = Number(data.outputCurrent ?? 0);
  state.temperature = Number(data.temperature ?? 0);
  state.speed = Number(data.speed ?? 0);
  state.ratedSpeed = Number(data.ratedSpeed ?? 1.5);
  state.position = Number(data.position ?? 0);
  state.totalTrips = data.totalTrips ?? 0;
  state.totalDistance = data.totalDistance ?? 0;
  state.doorCycles = data.doorCycles ?? 0;
  state.runHours = data.runHours ?? 0;
  state.powerOnHours = data.powerOnHours ?? 0;
  state.safetyOk = data.safetyOk !== false;
  state.doorLocked = data.doorLocked !== false;
  state.doorZoneActive = data.doorZoneActive !== false;
  state.brakeActive = Boolean(data.brakeActive);
  state.energySaving = Boolean(data.energySaving);
  state.fireSignal = Boolean(data.fireSignal);
  state.seismicSignal = Boolean(data.seismicSignal);
  state.motorOverheat = Boolean(data.motorOverheat);
  state.boardsOnline = data.boardsOnline !== false;
  state.maintenanceDays = data.maintenanceDays ?? 180;

  if (typeof data.lightOn === "boolean") state.lightOn = data.lightOn;
  if (typeof data.fanOn === "boolean") state.fanOn = data.fanOn;
  if (typeof data.carLockActive === "boolean") state.carLockActive = data.carLockActive;
  if (typeof data.directRun === "boolean") state.directRunActive = data.directRun;

  if (state.bookedFloors.has(state.currentFloor) && state.direction === 0) {
    state.bookedFloors.delete(state.currentFloor);
  }
}

async function pollFirebaseDevices() {
  try {
    const res = await fetch(`${getBaseUrl()}/devices.json`);
    if (!res.ok) throw new Error("HTTP error");
    const allDevices = await res.json();

    devicesMap = allDevices || {};
    updateDeviceDropdown();
    applySelectedDeviceData();

    el.connDot.classList.remove("offline");
    el.connLabel.textContent = "Connected";
    renderUI();
  } catch {
    el.connDot.classList.add("offline");
    el.connLabel.textContent = "Offline";
  }
}

async function sendCommandToDevice(payload) {
  if (!activeDeviceId) {
    showToast("No active device selected");
    return;
  }
  try {
    await fetch(`${getBaseUrl()}/devices/${encodeURIComponent(activeDeviceId)}/commands.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  } catch {
    showToast("Could not reach cloud server");
  }
}

async function handleBookFloor(floor) {
  if (state.carLockActive) {
    showToast("Elevator is locked — unlock before booking a floor");
    return;
  }

  if (floor === state.currentFloor && state.direction === 0) {
    state.doorState = 2;
    renderUI();
    showToast(`Elevator is already at ${formatFloorName(floor)} — opening door`);
    return;
  }

  state.bookedFloors.add(floor);
  renderUI();
  showToast(`${formatFloorName(floor)} booked`);

  await sendCommandToDevice({
    type: "floor_call",
    callMode: "cabin",
    floor: floor,
    timestamp: Date.now()
  });
}

async function handleQuickCommand(action, label) {
  showToast(label);
  await sendCommandToDevice({
    type: "control_word",
    action: action,
    timestamp: Date.now()
  });
}

async function handleSwitchChange() {
  state.lightOn = el.toggleLight.checked;
  state.fanOn = el.toggleFan.checked;
  state.carLockActive = el.toggleLock.checked;
  state.directRunActive = el.toggleDirect.checked;
  renderUI();

  await sendCommandToDevice({
    type: "cabin_switches",
    lightOn: state.lightOn,
    fanOn: state.fanOn,
    carLockActive: state.carLockActive,
    directRunActive: state.directRunActive,
    timestamp: Date.now()
  });
}

el.deviceSelector.addEventListener("change", (e) => {
  activeDeviceId = e.target.value;
  localStorage.setItem("vel_active_device_id", activeDeviceId);
  state.bookedFloors.clear();
  applySelectedDeviceData();
  renderUI();
  showToast(`Switched to ${state.deviceName}`);
});

document.getElementById("btnOpenDoor").addEventListener("click", () => {
  handleQuickCommand("open_door", "Opening elevator door");
});

document.getElementById("btnCloseDoor").addEventListener("click", () => {
  handleQuickCommand("close_door", "Closing elevator door");
});

document.getElementById("btnMainFloor").addEventListener("click", () => {
  handleQuickCommand("main_floor", `Returning elevator to ${formatFloorName(state.minFloor)}`);
});

el.toggleLight.addEventListener("change", () => {
  handleSwitchChange();
  showToast(`Cabin Light turned ${el.toggleLight.checked ? "ON" : "OFF"}`);
});

el.toggleFan.addEventListener("change", () => {
  handleSwitchChange();
  showToast(`Cabin Fan turned ${el.toggleFan.checked ? "ON" : "OFF"}`);
});

el.toggleLock.addEventListener("change", () => {
  handleSwitchChange();
  showToast(`Elevator Lock ${el.toggleLock.checked ? "Activated" : "Released"}`);
});

el.toggleDirect.addEventListener("change", () => {
  handleSwitchChange();
  showToast(`Direct Express Mode ${el.toggleDirect.checked ? "Enabled" : "Disabled"}`);
});

document.getElementById("openSettingsBtn").addEventListener("click", () => {
  el.cfgDeviceId.value = activeDeviceId || "None";
  el.cfgName.value = state.deviceName;
  el.cfgMinFloor.value = state.minFloor;
  el.cfgMaxFloor.value = state.maxFloor;
  el.cfgGroundLabel.checked = state.useGroundLabel;
  el.settingsModal.hidden = false;
});

document.getElementById("closeSettingsBtn").addEventListener("click", () => {
  el.settingsModal.hidden = true;
});

document.getElementById("refreshDevicesBtn").addEventListener("click", async () => {
  await pollFirebaseDevices();
  showToast("Device list refreshed");
});

document.getElementById("saveCfgBtn").addEventListener("click", async () => {
  if (!activeDeviceId) {
    el.settingsModal.hidden = true;
    return;
  }

  const minF = Math.max(1, Math.min(63, parseInt(el.cfgMinFloor.value, 10) || 1));
  const maxF = Math.max(minF + 1, Math.min(64, parseInt(el.cfgMaxFloor.value, 10) || 12));
  const newName = el.cfgName.value.trim() || activeDeviceId;
  const useGround = el.cfgGroundLabel.checked;

  state.deviceName = newName;
  state.minFloor = minF;
  state.maxFloor = maxF;
  state.useGroundLabel = useGround;
  state.bookedFloors.clear();

  try {
    await fetch(`${getBaseUrl()}/devices/${encodeURIComponent(activeDeviceId)}/info.json`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName,
        minFloor: minF,
        maxFloor: maxF,
        useGroundLabel: useGround
      })
    });
    showToast("Device settings saved");
  } catch {
    showToast("Saved locally (offline)");
  }

  el.settingsModal.hidden = true;
  await pollFirebaseDevices();
});

renderUI();
pollFirebaseDevices();
pollTimer = setInterval(pollFirebaseDevices, 1800);
