// Takes the three pictures of the game app's window for the wiki (director-scenes.png, director-playing.png,
// director-adjust.png), from the stand-in with REDnode's UI kit, so the window looks as it does in the game.
//   npm run build
//   node tools/window-shots.mjs . ../REDnode/packages/ui/src/rednode-ui.js <out folder>
// Then copy the pictures to ../EDGEweb/docs/assets/shots/edgedirector/ after a look at each.
// A sample Desk in a scratch LOCALAPPDATA under the system's temp folder; a headless Chrome over its DevTools
// protocol, reached on 127.0.0.1 only. Nothing of this PC's own Desk or game is read.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const [repoArg, kitArg, outArg] = process.argv.slice(2);
if (!repoArg || !kitArg || !outArg) {
  console.error("node tools/window-shots.mjs <EDGEdirector repo> <REDnode ui kit> <out folder>");
  process.exit(1);
}
const [repo, kit, out] = [repoArg, kitArg, outArg].map((p) => path.resolve(p));
const here = fs.mkdtempSync(path.join(os.tmpdir(), "edgedirector-shots-"));
const local = path.join(here, "local");
const roaming = path.join(here, "roaming");
const profile = path.join(here, "chrome");
for (const d of [local, roaming, profile]) fs.rmSync(d, { recursive: true, force: true });
const desk = path.join(local, "EDGEdirector", "desk");
const Port = 4183;
const Debug = 9347;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the sample Desk ----
const rig = "base\\characters\\base_entities\\woman_base\\woman_base.rig";
const anim = (set, name, seconds) => ({ set, name, rig, seconds });
const crowd = "base\\animations\\npc\\generic_characters\\female_average\\crowd_reactions\\wa_default_crowd_reaction.anims";
const gang = "base\\animations\\npc\\gameplay\\woman_average\\gang\\unarmed\\wa_gang_unarmed_reaction_ranged_prone_to_stand.anims";
const judy = { record: "Character.Judy", name: "Judy Álvarez", entity: "base\\quest\\secondary_characters\\judy.ent", rig, appearance: "judy_default", at: { x: -1, y: 0, yaw: 180 } };
const friend = { record: "Character.Panam", name: "Panam Palmer", entity: "base\\quest\\primary_characters\\panam.ent", rig, appearance: "panam_default", at: { x: 0.9, y: 0.3, yaw: 315 } };
const talk = {
  edgedir: 1,
  name: "Alley talk",
  fps: 30,
  anchor: { mode: "player", distance: 3 },
  set: null,
  tracks: [
    { id: "t1", kind: "actor", name: "Judy", actor: judy, clips: [
      { id: "c1", kind: "anim", start: 0, length: 6.9, anim: anim(crowd, "call_police_090", 6.9) },
      { id: "c2", kind: "anim", start: 6.9, length: 1.8667, anim: anim(crowd, "dodge_car_front_left", 1.8667) },
      { id: "c5", kind: "transition", start: 6.9, length: 0.4, method: "blend", ease: "smooth" },
    ] },
    { id: "t2", kind: "actor", name: "Friend", actor: friend, clips: [
      { id: "c3", kind: "anim", start: 0.5, length: 2.1667, anim: anim(gang, "prone_to_stand_0", 2.1667) },
      { id: "c4", kind: "anim", start: 4.166667, length: 2.1667, anim: anim(gang, "prone_to_stand_90", 2.1667) },
      { id: "c6", kind: "transition", start: 4.166667, length: 0.4, method: "inertial", ease: "smooth" },
    ] },
    { id: "t3", kind: "weather", name: "Weather", clips: [{ id: "c7", kind: "weather", start: 1.5, length: 4, weather: { state: "WeatherPresets.Rain", blend: 3 } }] },
  ],
};
const small = (name, clip) => ({ ...talk, name, tracks: [{ ...talk.tracks[0], clips: [talk.tracks[0].clips[clip]].map((c) => ({ ...c, start: 0 })) }] });
const scenes = [small("Rooftop wait", 0), small("Market stall", 1), talk];
scenes.forEach((doc, i) => {
  const item = path.join(desk, `${doc.name}.act.asset`);
  const file = path.join(item, "source", "raw", "edgedir", `${doc.name}.edgedir`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  fs.writeFileSync(path.join(item, "asset.json"), JSON.stringify({ format: 1, id: `sample${i}`, name: doc.name, kind: "act", main: `source/raw/edgedir/${doc.name}.edgedir`, version: 1 }, null, 2) + "\n");
  // The list says how long ago each changed: spread them out.
  const when = new Date(Date.now() - [26 * 3600e3, 3 * 3600e3, 4 * 60e3][i]);
  fs.utimesSync(file, when, when);
});

// ---- the stand-in and the browser ----
const env = { ...process.env, LOCALAPPDATA: local, APPDATA: roaming };
const standin = spawn(process.execPath, [path.join(repo, "dist", "director-standin.mjs"), "--kit", kit, "--port", String(Port)], { env, stdio: ["ignore", "pipe", "inherit"] });
standin.stdout.on("data", () => {});
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${Debug}`, `--user-data-dir=${profile}`, "--window-size=620,900", "--hide-scrollbars", "--force-device-scale-factor=1", "about:blank"], { stdio: "ignore" });
const done = () => {
  standin.kill();
  chrome.kill();
};
process.on("exit", done);

let ws;
let seq = 0;
const waiting = new Map();
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const js = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`${expression}: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ""}`);
  return r.result.value;
};
/** A real click at an element's middle. */
const click = async (selectorJs) => {
  const box = await js(`(() => { const e = ${selectorJs}; if (!e) return null; e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
  if (!box) throw new Error(`Not found: ${selectorJs}`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  await sleep(350);
};
const shot = async (name) => {
  await js(`document.querySelectorAll(".scroll").forEach((e) => (e.scrollTop = 0))`);
  // No tooltip in the picture: the pointer rests on the status line.
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 300, y: 878 });
  await sleep(700);
  await sleep(150);
  const r = await send("Page.captureScreenshot", { format: "png" });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, name), Buffer.from(r.data, "base64"));
  console.log(`wrote ${name}`);
};
const byText = (root, text) => `[...document.querySelectorAll(${JSON.stringify(root)})].find((e) => e.textContent.trim() === ${JSON.stringify(text)})`;

try {
  let target;
  for (let i = 0; i < 40 && !target; i += 1) {
    await sleep(500);
    try {
      const list = await (await fetch(`http://127.0.0.1:${Debug}/json`)).json();
      target = list.find((t) => t.type === "page");
    } catch {}
  }
  if (!target) throw new Error("Chrome did not start");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, x) => ((ws.onopen = r), (ws.onerror = x)));
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.error) w.reject(new Error(m.error.message));
    else w.resolve(m.result);
  };
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 620, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${Port}/` });
  await sleep(2500);
  console.log("title:", await js("document.title"), "| scenes:", await js(`[...document.querySelectorAll("#scenes > *")].map((e) => e.textContent).join(" / ")`));

  // 1. The list of scenes.
  await shot("director-scenes.png");

  // 2. A scene open and playing, an actor chosen.
  await click(`[...document.querySelectorAll("#scenes > *")].find((e) => e.textContent.includes("Alley talk"))`);
  await sleep(800);
  await click(`document.getElementById("play")`);
  await sleep(1200);
  await click(byText(".lane-name", "Panam Palmer"));
  // The picture is taken a little past the middle of the scene.
  for (let i = 0; i < 40; i += 1) {
    const t = await js(`window.edgedirector.now()`);
    if (t >= 4.6) break;
    await sleep(100);
  }
  await shot("director-playing.png");
  console.log("status:", await js(`document.getElementById("statusText").textContent + " | " + document.getElementById("version").textContent`));

  // 3. Adjust and pins: two pins, the scene at one, the chosen actor at the other.
  for (const name of ["Stairs", "Door"]) {
    await js(`(() => { const b = document.getElementById("pinName"); b.focus(); b.value = ${JSON.stringify(name)}; b.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await click(`document.getElementById("drop")`);
    await sleep(600);
  }
  await click(`[...document.querySelectorAll('.pinrow[data-pin="Stairs"] rn-button')].find((e) => e.textContent.trim() === "Scene Here")`);
  await sleep(600);
  await click(`[...document.querySelectorAll('.pinrow[data-pin="Door"] rn-button')].find((e) => e.textContent.trim().endsWith(" Here") && !e.textContent.includes("Scene"))`);
  await sleep(800);
  console.log("place:", await js(`document.getElementById("set").textContent`), "| who:", await js(`document.getElementById("whoMark").textContent`), "| pins:", await js(`[...document.querySelectorAll(".pinrow")].map((e) => e.querySelector(".name").textContent + ":" + (e.querySelector(".tag")?.textContent ?? "")).join(" / ")`));
  await click(`document.getElementById("stop")`);
  await sleep(600);
  await click(`document.getElementById("play")`);
  await sleep(2500);
  await shot("director-adjust.png");
} finally {
  done();
}
process.exit(0);
