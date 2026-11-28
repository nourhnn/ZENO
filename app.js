import { createBrain } from "./brain.js";

const activities = [
  { id: "hub", title: "Hub", status: "En cours", point: [-1.03,.69,.811], position: "top-left",
    summary: "Vue mobile du calendrier", update: "Affichage mobile corrigé", task: "Vérifier les filtres du planning", period: "Aujourd’hui" },
  { id: "rentree", title: "Rentrée du 6 janvier", status: "À préparer", point: [.85,.77,.982], position: "top-right",
    summary: "Préparation de la rentrée des formateurs", update: "Le suivi des actions est prêt", task: "Préparer la réunion COM", period: "À venir" },
  { id: "alten", title: "POC Alten", status: "En cours", point: [-.95,-.33,.845], position: "bottom-left",
    summary: "Six consultants retenus", update: "Contraintes de trajet recensées", task: "Confirmer les affectations", period: "Aujourd’hui" },
  { id: "amo", title: "AMO", status: "En cours", point: [.84,-.49,.997], position: "bottom-right",
    summary: "Suivi des prochaines formations", update: "Programme en préparation", task: "Relire le programme", period: "À venir" },
];

const map = document.querySelector(".map");
const stage = document.querySelector(".stage");
const canvas = document.querySelector("#brain");
const anchors = document.querySelector(".anchors");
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
let grab;

const points = activities.map(activity => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "anchor anchor--" + activity.position;
  button.textContent = activity.title;
  button.setAttribute("aria-controls", "activity-detail");
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", () => select(activity, button));
  anchors.append(button);
  return { activity, button };
});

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
