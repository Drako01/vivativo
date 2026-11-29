/**
 * The script of the Control Panel page. It only draws what the extension sends
 * and reports clicks; every decision is made in control-panel-model.ts. All
 * text is set with textContent.
 */
export const PANEL_CLIENT = `
const api = acquireVsCodeApi();
const el = id => document.getElementById(id);
const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
function icon(path) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS(namespace, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
}
// Writing only changes keeps focus and avoids repeated announcements.
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const changed = new Map();
function onChange(key, value, draw) {
  const next = JSON.stringify(value);
  if (changed.get(key) === next) return;
  changed.set(key, next);
  draw(value);
}

let current;
let pending;
const actionButtons = [];
const groupNotes = [];

function run(action) {
  const stopping = action === "stop";
  // Stop must work while something else is still running.
  if (pending && !stopping) return;
  if (!stopping) pending = action;
  update();
  api.postMessage({action});
}

function isDisabled(action) {
  if (!current) return true;
  const blocked = Boolean(current.view.unavailable[action]);
  // Stop is offered even before there is anything to show as running.
  if (action === "stop") return blocked && !pending;
  return blocked || Boolean(pending);
}

const title = action =>
  current && current.view.on.includes(action) ? labels.toggled[action] : labels.actions[action].name;

setText(el("brand"), labels.brand);
setText(el("languageLabel"), labels.language);
// Each language is named in itself, so it can be found from any other.
const languageNames = {auto:labels.languageAuto, es:"Español", en:"English", "pt-br":"Português (Brasil)"};
for (const value of languages) {
  const option = make("option", "", languageNames[value]);
  option.value = value;
  el("language").append(option);
}
el("language").value = labels.selectedLanguage;
el("language").addEventListener("change", event => api.postMessage({language:event.target.value}));
setText(el("detach"), labels.detach);
el("detach").title = labels.detachHint;
el("detach").addEventListener("click", () => api.postMessage({detach:true}));
setText(el("nextEyebrow"), labels.nextEyebrow);
setText(el("live"), labels.live);
el("stages").setAttribute("aria-label", labels.progress);
for (const name of labels.stages) {
  const item = make("li");
  item.append(make("span", "label", name));
  el("stages").append(item);
}

const lists = {};
function addList(panel, id, heading) {
  const block = make("div", "block");
  block.append(make("h3", "", heading));
  const list = make("ul");
  block.append(list);
  panel.append(block);
  lists[id] = list;
}

const tabButtons = [];
function selectTab(id, focus) {
  for (const {button, panel, tab} of tabButtons) {
    const selected = tab === id;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    panel.hidden = !selected;
    if (selected && focus) button.focus();
  }
  api.setState({tab:id});
}

for (const [index, tab] of tabs.entries()) {
  const button = make("button");
  button.append(icon(icons.tabs[tab.id]), make("span", "", labels.tabs[tab.id]));
  button.type = "button";
  button.id = "tab-" + tab.id;
  button.setAttribute("role", "tab");
  button.setAttribute("aria-controls", "panel-" + tab.id);
  button.addEventListener("click", () => selectTab(tab.id));
  button.addEventListener("keydown", event => {
    const step = {ArrowRight:1, ArrowLeft:-1}[event.key];
    if (!step) return;
    event.preventDefault();
    selectTab(tabs[(index + step + tabs.length) % tabs.length].id, true);
  });
  el("tabs").append(button);
  const panel = make("div");
  panel.id = "panel-" + tab.id;
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", button.id);
  tabButtons.push({button, panel, tab:tab.id});

  if (tab.id === "project") addList(panel, "services", labels.services);
  if (tab.id === "android") {
    addList(panel, "devices", labels.devices);
    addList(panel, "views", labels.views);
  }
  for (const group of tab.groups) {
    const block = make("div", "block");
    block.append(make("h3", "", labels.groups[group.id].name));
    const note = make("p", "note", labels.groups[group.id].hint);
    block.append(note);
    const tiles = make("div", "tiles");
    const members = [];
    for (const action of group.actions) {
      const tile = make("button", "tile");
      tile.type = "button";
      tile.dataset.action = action;
      const name = make("span", "name", labels.actions[action].name);
      const hint = make("span", "hint", labels.actions[action].hint);
      const chip = make("span", "chip");
      chip.append(icon(icons.actions[action]));
      const text = make("span", "text");
      text.append(name, hint);
      tile.append(chip, text);
      tile.addEventListener("click", () => run(action));
      tiles.append(tile);
      const entry = {action, tile, name, hint};
      actionButtons.push(entry);
      members.push(entry);
    }
    block.append(tiles);
    panel.append(block);
    groupNotes.push({note, tiles, text:labels.groups[group.id].hint, members});
  }
  el("panels").append(panel);
}

function update() {
  for (const {action, tile, name, hint} of actionButtons) {
    const reason = current && current.view.unavailable[action];
    tile.disabled = isDisabled(action);
    tile.classList.toggle("working", pending === action);
    if (current && action in labels.toggled)
      tile.setAttribute("aria-pressed", String(current.view.on.includes(action)));
    setText(name, title(action));
    setText(hint, reason && tile.disabled ? labels.reasons[reason] : labels.actions[action].hint);
  }
  // A group with nothing usable shows only what it is waiting for.
  for (const {note, tiles, text, members} of groupNotes) {
    const reasons = members.map(({action}) => current && current.view.unavailable[action]);
    const locked = reasons.every(Boolean);
    tiles.hidden = locked;
    note.classList.toggle("locked", locked);
    setText(note, locked ? labels.reasons[reasons[0]] : text);
  }
  for (const button of el("nextActions").children)
    button.disabled = isDisabled(button.dataset.action);
}

function row(status, name, state, details, error) {
  const item = make("li", "row " + status);
  const dot = make("span", "dot");
  dot.setAttribute("aria-hidden", "true");
  const body = make("div", "text");
  body.append(make("strong", "", name));
  if (details) body.append(make("span", "detail", details));
  if (error) body.append(make("span", "error", error));
  item.append(dot, body);
  if (state) item.append(make("span", "pill", state));
  return item;
}
function fill(id, rows, empty = "") {
  lists[id].replaceChildren(...(rows.length ? rows : [make("li", "row empty", empty)]));
}

function render(state, view) {
  setText(el("project"), state.workspace || labels.noProject);
  setText(el("nextTitle"), labels.next[view.next.id].title);
  setText(el("nextBody"), labels.next[view.next.id].body);
  el("next").classList.toggle("attention", view.next.id === "attention");
  el("live").hidden = !state.facts.running;
  onChange("stages", [view.next.stage, view.next.done], () => {
    [...el("stages").children].forEach((item, index) => {
      const current = index === view.next.stage && index >= view.next.done;
      item.className = index < view.next.done ? "done" : current ? "current" : "";
      if (current) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
  });
  onChange("next", [view.next, view.on], () => {
    const lead = view.next.primary || view.next.secondary[0];
    el("medal").replaceChildren(icon(lead ? icons.actions[lead] : icons.tabs.project));
    const actions = [view.next.primary, ...view.next.secondary].filter(Boolean);
    el("nextActions").replaceChildren(...actions.map(action => {
      const button = make("button", action === view.next.primary ? "primary" : "secondary");
      button.append(icon(icons.actions[action]), make("span", "", title(action)));
      button.type = "button";
      button.dataset.action = action;
      button.addEventListener("click", () => run(action));
      return button;
    }));
  });
  onChange("services", state.services, services =>
    fill("services", services.map(service => row(
      service.status,
      service.name,
      service.phase,
      [service.ownership, service.reload, service.dependsOn].filter(Boolean).join(" · "),
      service.problem
    )), labels.noServices));
  onChange("devices", [state.devices || [], state.device], ([devices]) =>
    fill("devices", devices.map(text => row("ready", text)), state.device || labels.noDevices));
  // Shown only while something is open.
  onChange("views", state.views || [], views => {
    lists.views.parentElement.hidden = !views.length;
    fill("views", views.map(text => row("busy", text)));
  });
  const footer = el("resources");
  setText(footer, [state.profile && labels.profile + ": " + state.profile, state.androidReload && labels.androidReload + ": " + state.androidReload, state.resources && state.resources.text].filter(Boolean).join(" · "));
  footer.classList.toggle("warning", Boolean(state.resources && state.resources.high));
}

const saved = api.getState();
selectTab(tabs.some(tab => saved && tab.id === saved.tab) ? saved.tab : tabs[0].id);
update();
window.addEventListener("message", ({data}) => {
  if (!data || typeof data !== "object" || data.kind !== "state") return;
  current = data;
  pending = data.pending;
  el("detach").disabled = false;
  render(data.state, data.view);
  update();
});
api.postMessage({ready:true});
`;
