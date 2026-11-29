import { createBrain } from "./brain.js";

const activities = [
  { id: "hub", color: "#b9b2ff", title: "Hub", point: [-1.03,.69,.811], position: "top-left",
    view: "426ffc6063bc80e1acd3000cee87fcd0" },
  { id: "rentree", color: "#9cdaff", title: "Rentrée du 6 janvier", point: [.85,.77,.982], position: "top-right",
    view: "426ffc6063bc802cbf00000cdd624b98" },
  { id: "alten", color: "#e4bfff", title: "POC Alten", point: [-.95,-.33,.845], position: "bottom-left",
    view: "426ffc6063bc80d69240000c6e775359" },
  { id: "amo", color: "#a0e3df", title: "AMO", point: [.84,-.49,.997], position: "bottom-right",
    view: "426ffc6063bc80959a08000c4b1cd712" },
];

const map = document.querySelector(".map");
const stage = document.querySelector(".stage");
const canvas = document.querySelector("#brain");
const anchors = document.querySelector(".anchors");
const connections = document.querySelector(".connections");
const detail = document.querySelector(".detail");
const heading = document.querySelector("#activity-name");
const reset = document.querySelector(".reset");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let selected = null;
let lastAnchor = null;
let renderer;
try { renderer = await createBrain(canvas); } catch (error) { console.warn("Rendu WebGL indisponible", error); }
stage.dataset.renderer = renderer ? "webgl" : "image";
reset.hidden = !renderer;
const home = { yaw: -.17, pitch: -.05 };
const camera = { ...home };
const target = { ...home };
let request = 0;
let anchorScale;
let grab;

const points = activities.map(activity => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "anchor anchor--" + activity.position;
  button.textContent = activity.title;
  button.style.setProperty("--activity-color", activity.color);
  button.setAttribute("aria-controls", "activity-detail");
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", () => select(activity, button));
  anchors.append(button);
  const namespace = "http://www.w3.org/2000/svg";
  const group = document.createElementNS(namespace, "g");
  const line = document.createElementNS(namespace, "line");
  const dot = document.createElementNS(namespace, "circle");
  group.style.color = activity.color;
  dot.setAttribute("r", "4.5");
  group.append(line, dot);
  connections.append(group);
  return { activity, button, group, line, dot };
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function project([x, y, z], width, height, scale) {
  const { yaw, pitch } = camera;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rotatedX = cy * x + sy * z;
  const sideDepth = -sy * x + cy * z;
  const rotatedY = cp * y - sp * sideDepth;
  const depth = 4.5 - (sp * y + cp * sideDepth);
  return [width / 2 + rotatedX * scale * 4.5 / depth, height / 2 - rotatedY * scale * 4.5 / depth];
}

function linkActivities(width, height, scale) {
  if (!renderer) {
    connections.classList.add("is-unavailable");
    for (const { button } of points) {
      button.classList.remove("is-occluded");
      button.style.removeProperty("transform");
      button.tabIndex = 0;
    }
    return;
  }

  const compact = width <= 720;
  const placed = [];
  const ordered = [...points].sort((a, b) =>
    Number(b.activity === selected) - Number(a.activity === selected));
  const sizes = ordered.map(({ button }) => [button.offsetWidth / 2, button.offsetHeight / 2]);

  ordered.forEach(({ activity, button, group, line, dot }, index) => {
    const [x, y] = project(activity.point, width, height, scale);
    const visible = renderer.isVisible(activity.point, camera.yaw, camera.pitch);
    button.classList.toggle("is-occluded", !visible);
    button.tabIndex = visible ? 0 : -1;
    group.classList.toggle("is-occluded", !visible);
    if (!visible) return;

    const [halfWidth, halfHeight] = sizes[index];
    const side = activity.position.endsWith("left") ? -1 : 1;
    const vertical = activity.position.startsWith("top") ? -1 : 1;
    const offset = compact ? 11 : 24;
    const makePosition = (horizontal, row) => [
      clamp(x + horizontal * (halfWidth + offset), halfWidth + 6, width - halfWidth - 6),
      clamp(y + row * (halfHeight + offset), halfHeight + 6, height - halfHeight - 6),
    ];
    const clear = ([labelX, labelY]) => placed.every(other =>
      Math.abs(labelX - other.x) >= halfWidth + other.w + 6 ||
      Math.abs(labelY - other.y) >= halfHeight + other.h + 6);
    const options = [
      makePosition(side, vertical), makePosition(side, -vertical),
      makePosition(-side, vertical), makePosition(-side, -vertical),
      makePosition(0, vertical * 2), makePosition(0, -vertical * 2),
    ];
    const [labelX, labelY] = options.find(clear) ?? options[0];
    placed.push({ x: labelX, y: labelY, w: halfWidth, h: halfHeight });
    button.style.transform = `translate3d(${labelX}px, ${labelY}px, 0) translate(-50%, -50%)`;
    group.classList.toggle("active", activity === selected);
    line.setAttribute("x1", labelX);
    line.setAttribute("y1", labelY);
    line.setAttribute("x2", x);
    line.setAttribute("y2", y);
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
  });
}

function draw() {
  request = 0;
  const convergence = motion.matches ? 1 : .145;
  const yawDelta = target.yaw - camera.yaw;
  const pitchDelta = target.pitch - camera.pitch;
  camera.yaw += yawDelta * convergence;
  camera.pitch += pitchDelta * convergence;
  const { clientWidth: width, clientHeight: height } = stage;
  if (!width || !height) return;
  const compact = width <= 720;
  const scale = Math.min(width * (compact ? .196 : .164), height * .252, 170);
  if (anchorScale !== scale) {
    anchors.style.setProperty("--map-scale", scale + "px");
    anchorScale = scale;
  }
  const moving = !motion.matches && Math.abs(yawDelta) + Math.abs(pitchDelta) > .003;
  renderer?.render(width, height, scale, camera.yaw, camera.pitch, selected?.point ?? [0,0,0], Boolean(selected));
  linkActivities(width, height, scale);
  if (moving) refresh();
}

function refresh() {
  if (!request) request = requestAnimationFrame(draw);
}

function select(activity, trigger) {
  selected = activity;
  lastAnchor = trigger;
  for (const point of points) point.button.setAttribute("aria-expanded", String(point.activity === activity));
  heading.textContent = activity.title;
  const link = document.querySelector(".source");
  link.href = "https://app.notion.com/p/426ffc6063bc8042b565ff517772952f?v=" + activity.view;
  detail.hidden = false;
  map.classList.add("has-selection");
  if (renderer) {
    const [x,y,z] = activity.point;
    const angle = home.yaw + Math.atan2(-x,z) * .48;
    target.yaw = camera.yaw + Math.atan2(Math.sin(angle-camera.yaw),Math.cos(angle-camera.yaw));
    target.pitch = clamp(y * .17, -.18, .18);
  }
  heading.focus({ preventScroll: true });
  loadTasks();
  refresh();
}

function closeDetail() {
  if (!selected) return;
  selected = null;
  lastAnchor.setAttribute("aria-expanded", "false");
  detail.hidden = true;
  map.classList.remove("has-selection");
  Object.assign(target, home);
  const focusTarget = lastAnchor.tabIndex === -1 ? reset : lastAnchor;
  focusTarget.focus({ preventScroll: true });
  refresh();
}
document.querySelector(".close").addEventListener("click", closeDetail);
document.addEventListener("keydown", e => { if (e.key === "Escape" && !map.hidden) closeDetail(); });
reset.addEventListener("click", () => { Object.assign(target, home); refresh(); });

if (renderer) {
  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0 || grab) return;
    canvas.setPointerCapture(e.pointerId);
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
    refresh();
  });
  canvas.addEventListener("pointermove", e => {
    if (grab?.id !== e.pointerId) return;
    target.yaw += (e.clientX - grab.x) * .011;
    target.pitch = clamp(target.pitch + (e.clientY - grab.y) * .008, -.84, .84);
    grab.x = e.clientX;
    grab.y = e.clientY;
    refresh();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(event, e => {
      if (grab?.id !== e.pointerId) return;
      grab = null;
      refresh();
    });
  }
  canvas.addEventListener("webglcontextlost", () => {
    renderer = null;
    stage.dataset.renderer = "image";
    reset.hidden = true;
    Object.assign(camera, home);
    Object.assign(target, home);
    refresh();
  });
}

const taskView = document.querySelector(".task-view");
const projectTasks = document.querySelector(".project-tasks");
const taskPanels = [taskView, projectTasks].map(element => ({
  project: element === projectTasks,
  form: element.querySelector(".task-access"),
  message: element.querySelector(".task-message"),
  refresh: element.querySelector(".task-refresh"),
  list: element.querySelector(".task-list"),
}));
const taskDate = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric",
});
const taskDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
let accessKey = sessionStorage.getItem("zeno-task-access") || "";
const taskState = { loading: false, entries: [], message: "" };
const taskFilters = document.querySelector(".task-filters");
let projectFilter = "";

for (const [label, color] of [["Tous les projets"], ...activities.map(({title, color}) => [title, color])]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.dataset.project = color ? label : "";
  if (color) button.style.setProperty("--project-color", color);
  button.setAttribute("aria-pressed", String(!color));
  button.addEventListener("click", () => {
    projectFilter = button.dataset.project;
    for (const filter of taskFilters.children) {
      filter.setAttribute("aria-pressed", String(filter === button));
    }
    renderTaskPanels();
  });
  taskFilters.append(button);
}

function makeTaskRow(task, includeProject) {
  const row = document.createElement("li");
  row.className = "task-card";
  const activity = activities.find(({title}) => title === task.project);
  if (activity) row.style.setProperty("--project-color", activity.color);

  const title = document.createElement("span");
  title.className = "task-card-title";
  title.textContent = task.title;
  const meta = document.createElement("span");
  meta.className = "task-meta";

  if (includeProject && task.project) {
    const project = document.createElement("span");
    project.className = "task-project";
    project.textContent = task.project;
    meta.append(project);
  }
  if (task.status) {
    const status = document.createElement("span");
    status.className = "task-status";
    status.dataset.status = task.status;
    status.textContent = task.status;
    meta.append(status);
  }
  const completed = task.status === "Terminé";
  const dateValue = completed ? task.completedAt : task.due;
  if (dateValue) {
    const date = document.createElement("time");
    date.className = completed ? "task-completed-date" : "task-due";
    date.dateTime = dateValue;
    date.textContent = (completed ? "Bouclée le " : "") + taskDate.format(new Date(dateValue));
    meta.append(date);
  }
  row.append(title);
  if (meta.childElementCount) row.append(meta);
  return row;
}

function dueDay(value) {
  return value?.includes("T") ? taskDay.format(new Date(value)) : value;
}

function renderTasks(tasks, container, project) {
  const today = taskDay.format(new Date());
  const buckets = new Map([
    ["late", { title: "En retard", entries: [] }],
    ["today", { title: "Aujourd’hui", entries: [] }],
    ["upcoming", { title: "À venir", entries: [] }],
    ["undated", { title: "Sans échéance", entries: [] }],
    ["done", { title: "Terminées", entries: [] }],
  ]);

  for (const task of tasks) {
    const day = dueDay(task.due);
    let period = "undated";
    if (task.status === "Terminé") period = "done";
    else if (day) period = day < today ? "late" : day === today ? "today" : "upcoming";
    buckets.get(period).entries.push(task);
  }

  for (const [period, { title, entries }] of buckets) {
    if (!entries.length) continue;
    const completed = period === "done";
    const collapsible = project && completed;
    const group = document.createElement(collapsible ? "details" : "section");
    group.className = "task-group";
    group.dataset.period = period;
    const heading = document.createElement(collapsible ? "summary" : project ? "h3" : "h2");
    heading.className = "task-group-title";
    const count = document.createElement("span");
    count.className = "task-count";
    heading.textContent = title;
    count.textContent = entries.length;
    heading.append(count);
    if (completed) entries.sort((a, b) => (b.completedAt || "").localeCompare(a.completedAt || ""));
    const list = document.createElement("ul");
    for (const task of entries) list.append(makeTaskRow(task, !project));
    group.append(heading, list);
    container.append(group);
  }
}

function renderTaskPanels() {
  taskFilters.hidden = !taskState.entries.length;
  for (const { project, form, message, refresh, list } of taskPanels) {
    const entries = project ? taskState.entries.filter(task =>
      task.project === selected?.title)
      : taskState.entries.filter(task => !projectFilter || task.project === projectFilter);
    const empty = project || projectFilter
      ? "Aucune tâche pour ce projet."
      : "Aucune tâche dans la base Notion.";
    form.hidden = Boolean(accessKey);
    refresh.hidden = !accessKey || taskState.loading;
    message.textContent = taskState.message || (!accessKey ? "Saisis ton code pour accéder aux tâches." : entries.length ? "" : empty);
    message.hidden = !message.textContent;
    list.replaceChildren();
    renderTasks(entries, list, project);
  }
}

async function loadTasks() {
  if (taskState.loading || !accessKey) {
    renderTaskPanels();
    return;
  }
  Object.assign(taskState, { loading: true, entries: [], message: "Lecture des tâches Notion…" });
  renderTaskPanels();
  try {
    const response = await fetch("./api/tasks", {
      headers: { Authorization: "Bearer " + accessKey },
      cache: "no-store",
    });
    if (response.status === 401) {
      accessKey = "";
      sessionStorage.removeItem("zeno-task-access");
      taskState.message = "Code d’accès incorrect.";
      return;
    }
    if (!response.ok) throw new Error();
    const { tasks } = await response.json();
    sessionStorage.setItem("zeno-task-access", accessKey);
    taskState.entries = tasks.sort((a, b) =>
      (a.due || "9999").localeCompare(b.due || "9999") || a.title.localeCompare(b.title, "fr"));
    taskState.message = "";
  } catch {
    taskState.message = "Les tâches Notion sont indisponibles pour le moment.";
  } finally {
    taskState.loading = false;
    renderTaskPanels();
  }
}

for (const { form, refresh } of taskPanels) {
  form.addEventListener("submit", event => {
    event.preventDefault();
    accessKey = form.elements.access.value.trim();
    form.reset();
    taskState.message = "";
    loadTasks();
  });
  refresh.addEventListener("click", loadTasks);
}

const tabs = document.querySelectorAll("[data-view]");
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    const isMap = tab.dataset.view === "map";
    map.hidden = !isMap;
    taskView.hidden = isMap;
    for (const other of tabs) other.removeAttribute("aria-current");
    tab.setAttribute("aria-current", "page");
    if (isMap) {
      refresh();
      if (selected) loadTasks();
    } else {
      loadTasks();
    }
  });
}
new ResizeObserver(refresh).observe(stage);
document.fonts.ready.then(refresh);
refresh();
