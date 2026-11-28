import { createBrain } from "./brain.js";

const activities = [
  { id: "hub", title: "Hub", status: "En cours", point: [-1.03,.69,.71], offset: [-1,-1],
    summary: "Vue mobile du calendrier", update: "Affichage mobile corrigé", task: "Vérifier les filtres du planning", period: "Aujourd’hui" },
  { id: "rentree", title: "Rentrée du 6 janvier", status: "À préparer", point: [.85,.77,.83], offset: [1,-1],
    summary: "Préparation de la rentrée des formateurs", update: "Le suivi des actions est prêt", task: "Préparer la réunion COM", period: "À venir" },
  { id: "alten", title: "POC Alten", status: "En cours", point: [-.95,-.33,.78], offset: [-1,1],
    summary: "Six consultants retenus", update: "Contraintes de trajet recensées", task: "Confirmer les affectations", period: "Aujourd’hui" },
  { id: "amo", title: "AMO", status: "En cours", point: [.84,-.49,.61], offset: [1,1],
    summary: "Suivi des prochaines formations", update: "Programme en préparation", task: "Relire le programme", period: "À venir" },
];

const map = document.querySelector(".map");
const stage = document.querySelector(".stage");
const canvas = document.querySelector("#brain");
const leaders = document.querySelector(".leaders");
const anchors = document.querySelector(".anchors");
const detail = document.querySelector(".detail");
const heading = document.querySelector("#activity-name");
const reset = document.querySelector(".reset");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let selected = null;
let lastAnchor = null;
let renderer;
try { renderer = createBrain(canvas); } catch (error) { console.warn("Rendu WebGL indisponible", error); }
stage.dataset.renderer = renderer ? "webgl" : "image";
reset.hidden = !renderer;
const home = { yaw: -.17, pitch: -.05 };
const camera = { ...home };
const target = { ...home };
let request = 0;
let grab;

function svg(name) {
  return document.createElementNS("http://www.w3.org/2000/svg", name);
}
const points = activities.map(activity => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "anchor";
  button.textContent = activity.title;
  button.setAttribute("aria-controls", "activity-detail");
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", () => select(activity, button));
  anchors.append(button);
  const line = svg("line");
  const point = svg("circle");
  point.setAttribute("r", "4");
  leaders.append(line, point);
  return { activity, button, line, point };
});

function project([x, y, z], width, height, scale) {
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
  const cx = Math.cos(camera.pitch), sx = Math.sin(camera.pitch);
  const px = cy * x + sy * z;
  const pz = -sy * x + cy * z;
  const py = cx * y - sx * pz;
  const depth = 4.5 - (sx * y + cx * pz);
  return [width / 2 + px * scale * 4.5 / depth, height / 2 - py * scale * 4.5 / depth];
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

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
  renderer?.(width, height, scale, camera.yaw, camera.pitch, selected?.point ?? [0,0,0], Boolean(selected));
  for (const { activity, button, line, point } of points) {
    const [x, y] = project(activity.point, width, height, scale);
    const [side, vertical] = activity.offset;
    const half = button.offsetWidth / 2;
    const left = side < 0;
    const top = vertical < 0;
    const labelX = clamp(x + side * (compact ? 49 : 94),
      left ? half + 8 : width / 2 + half + 6,
      left ? width / 2 - half - 6 : width - half - 8);
    const labelY = clamp(y + vertical * (compact ? 44 : 49),
      top ? 28 : height / 2 + 26, top ? height / 2 - 26 : height - 30);
    button.style.left = labelX + "px";
    button.style.top = labelY + "px";
    line.setAttribute("x1", x); line.setAttribute("y1", y);
    line.setAttribute("x2", labelX); line.setAttribute("y2", labelY);
    point.setAttribute("cx", x); point.setAttribute("cy", y);
    line.classList.toggle("active", selected === activity);
    point.classList.toggle("active", selected === activity);
  }
  if (Math.abs(yawDelta) + Math.abs(pitchDelta) > .001 && !motion.matches) refresh();
}

function refresh() {
  if (!request) request = requestAnimationFrame(draw);
}

function select(activity, trigger) {
  selected = activity;
  lastAnchor = trigger;
  for (const point of points) point.button.setAttribute("aria-expanded", String(point.activity === activity));
  heading.textContent = activity.title;
  document.querySelector("#activity-status").textContent = activity.status;
  const body = document.querySelector(".detail-sections");
  body.replaceChildren();
  for (const [title, text] of [["Où j’en suis", activity.summary], ["Ce qui a bougé", activity.update], ["Ce qui reste à faire", activity.task]]) {
    const section = document.createElement("section");
    const h2 = document.createElement("h2");
    const p = document.createElement("p");
    h2.textContent = title;
    p.textContent = text;
    section.append(h2, p);
    body.append(section);
  }
  const link = document.querySelector(".source");
  link.hidden = !activity.url;
  link.removeAttribute("href");
  if (activity.url) link.href = activity.url;
  detail.hidden = false;
  map.classList.add("has-selection");
  if (renderer) {
    const [x,y,z] = activity.point;
    const angle = home.yaw + Math.atan2(-x,z) * .48;
    target.yaw = camera.yaw + Math.atan2(Math.sin(angle-camera.yaw),Math.cos(angle-camera.yaw));
    target.pitch = clamp(y * .17, -.18, .18);
  }
  heading.focus({ preventScroll: true });
  refresh();
}

function closeDetail() {
  if (!selected) return;
  selected = null;
  lastAnchor.setAttribute("aria-expanded", "false");
  detail.hidden = true;
  map.classList.remove("has-selection");
  Object.assign(target, home);
  lastAnchor.focus({ preventScroll: true });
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
    canvas.addEventListener(event, e => { if (grab?.id === e.pointerId) grab = null; });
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
const groups = document.querySelector(".task-groups");
for (const period of ["Aujourd’hui", "À venir"]) {
  const group = document.createElement("section");
  const name = document.createElement("h2");
  const list = document.createElement("ul");
  group.className = "task-group";
  name.textContent = period;
  for (const activity of activities.filter(activity => activity.period === period)) {
    const row = document.createElement("li");
    const task = document.createElement("span");
    const label = document.createElement("span");
    task.textContent = activity.task;
    label.textContent = activity.title;
    label.className = "task-project";
    row.append(task, label);
    list.append(row);
  }
  group.append(name, list);
  groups.append(group);
}

const tabs = document.querySelectorAll("[data-view]");
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    const isMap = tab.dataset.view === "map";
    map.hidden = !isMap;
    taskView.hidden = isMap;
    for (const other of tabs) other.removeAttribute("aria-current");
    tab.setAttribute("aria-current", "page");
    if (isMap) refresh();
  });
}
new ResizeObserver(refresh).observe(stage);
document.fonts.ready.then(refresh);
refresh();
