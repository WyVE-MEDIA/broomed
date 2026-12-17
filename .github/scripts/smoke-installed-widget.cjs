// Exercises the installed Tauri widget on the disposable Windows CI runner.
// The packaged application does not use these DevTools flags outside this test.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const net = require("node:net");
const path = require("node:path");

class SmokeFailure extends Error {}
const check = (value, message) => { if (!value) throw new SmokeFailure(message); };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(checkValue, description, timeout = 60_000) {
  const deadline = Date.now() + timeout;
  do {
    const value = await checkValue();
    if (value) return value;
    await delay(250);
  } while (Date.now() < deadline);
  throw new SmokeFailure("Timed out waiting for " + description);
}

async function loopbackPort() {
  const server = net.createServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function connect(url) {
  const socket = new WebSocket(url);
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new SmokeFailure("WebView2 debugger did not connect")), 8_000);
      socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new SmokeFailure("WebView2 debugger connection failed"));
      }, { once: true });
    });
  } catch (error) {
    socket.close();
    throw error;
  }

  let seq = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);
    const callback = pending.get(data.id);
    if (callback) callback(data);
  });
  return {
    close: () => socket.close(),
    evaluate(expression) {
      return new Promise((resolve, reject) => {
        const id = ++seq;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new SmokeFailure("Installed widget request did not finish"));
        }, 8_000);
        pending.set(id, (data) => {
          clearTimeout(timer);
          pending.delete(id);
          if (data.error || data.result?.exceptionDetails) {
            reject(new SmokeFailure("Installed widget browser request failed"));
          } else {
            resolve(data.result.result.value);
          }
        });
        socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: {
          expression, returnByValue: true, awaitPromise: true,
        } }));
      });
    },
  };
}

async function contents(folder) {
  const entries = await fs.readdir(folder, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const next = path.join(folder, entry.name);
    return entry.isDirectory() ? contents(next) : [next];
  }));
  return nested.flat();
}

async function run(app, work) {
  check(process.platform === "win32" && app && work, "Windows smoke requires an installed application");
  const parent = path.resolve(work);
  const profile = path.join(parent, "smoke-profile");
  const downloads = path.join(profile, "Downloads");
  const fixtures = [
    downloads,
    path.join(profile, "AppData", "Roaming"),
    path.join(profile, "AppData", "Local"),
    path.join(profile, "Temp"),
    path.join(profile, "WebView"),
  ];
  await Promise.all(fixtures.map((dir) => fs.mkdir(dir, { recursive: true })));
  const file = path.join(downloads, "fixture.mp3");
  const bytes = Buffer.from("disposable offline Broomed smoke fixture\n");
  await fs.writeFile(file, bytes, { flag: "wx" });

  const port = await loopbackPort();
  // Pass only launch prerequisites, not inherited provider or CI credentials.
  const safeKeys = new Set(["path", "pathext", "systemroot", "windir", "comspec", "systemdrive",
    "programfiles", "programfiles(x86)", "programw6432", "programdata", "allusersprofile",
    "public", "processor_architecture", "number_of_processors"]);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => safeKeys.has(key.toLowerCase())));
  Object.assign(env, {
    USERPROFILE: profile,
    APPDATA: fixtures[1],
    LOCALAPPDATA: fixtures[2],
    TEMP: fixtures[3],
    TMP: fixtures[3],
    BROOMED_API_BASE: "http://127.0.0.1:1",
    WEBVIEW2_USER_DATA_FOLDER: fixtures[4],
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: [
      "--remote-debugging-address=127.0.0.1",
      "--remote-debugging-port=" + port,
      "--no-proxy-server",
      "--disable-background-networking",
      "--disable-component-update",
      '--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE tauri.localhost, EXCLUDE asset.localhost, EXCLUDE ipc.localhost"',
    ].join(" "),
  });
  const child = spawn(app, [], { env, cwd: path.dirname(app), stdio: "ignore" });
  let processError = false;
  child.once("error", () => { processError = true; });
  let target;
  try {
    const debuggerUrl = await until(async () => {
      check(!processError && child.exitCode === null, "Installed Broomed exited before loading its widget");
      try {
        const response = await fetch("http://127.0.0.1:" + port + "/json/list", {
          signal: AbortSignal.timeout(1_000),
        });
        const targets = await response.json();
        return targets.find((page) => page.type === "page" && /\/widget\.html(?:[?#]|$)/.test(page.url))?.webSocketDebuggerUrl;
      } catch {
        return null;
      }
    }, "installed widget");
    const verified = new URL(debuggerUrl);
    check(verified.protocol === "ws:" && ["localhost", "127.0.0.1", "[::1]"].includes(verified.hostname)
      && verified.port === String(port), "Debugger was not scoped to the isolated loopback port");
    target = await connect(verified.href);
    const evaluate = target.evaluate;
    const visible = (id) => evaluate("!!document.getElementById(" + JSON.stringify(id)
      + ") && !document.getElementById(" + JSON.stringify(id) + ").classList.contains('hidden')");
    const click = (id) => evaluate("document.getElementById(" + JSON.stringify(id) + ").click()");
    const menu = async () => {
      await evaluate("window.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))");
      await until(() => visible("widget-context-menu"), "widget context menu");
    };
    await until(() => evaluate("document.readyState === 'complete' && !!window.__TAURI__?.core?.invoke"), "installed widget bridge");
    const nativeFolder = await evaluate("window.__TAURI__.core.invoke('get_user_downloads_dir_cmd')");
    check(typeof nativeFolder === "string" && path.resolve(nativeFolder).toLowerCase()
      === path.resolve(downloads).toLowerCase(), "Native Downloads did not match the disposable fixture; no scan was run");

    await menu();
    await click("menu-clean-downloads");
    await until(() => visible("approval-card"), "native preview approval");
    check((await evaluate("document.getElementById('approval-badge').textContent")).trim() === "1 ops",
      "Native preview did not show exactly one disposable move");
    const untouchedBeforeApproval = await contents(downloads);
    check(untouchedBeforeApproval.length === 1 && untouchedBeforeApproval[0] === file
      && (await fs.readFile(file)).equals(bytes), "Preview changed the disposable fixture before approval");

    await click("btn-approve");
    await until(() => evaluate("document.getElementById('status-toast').textContent.includes('Organized 1 files')"),
      "native apply confirmation");
    const moved = await contents(downloads);
    check(moved.length === 1 && moved[0] !== file && (await fs.readFile(moved[0])).equals(bytes),
      "Native apply did not move exactly one unchanged disposable file");
    await menu();
    await click("menu-undo-last");
    await until(() => evaluate("document.getElementById('status-toast').textContent.includes('Last move reversed')"),
      "native undo confirmation");
    const restored = await contents(downloads);
    check(restored.length === 1 && restored[0] === file && (await fs.readFile(file)).equals(bytes),
      "Native Undo did not restore exactly the original bytes and path");
    console.log("Installed widget confirmed disposable native Preview → Organize → Undo.");
  } finally {
    target?.close();
    if (child.pid && child.exitCode === null) {
      const result = spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
        windowsHide: true, stdio: "ignore", timeout: 8_000,
      });
      if (result.status !== 0 && child.exitCode === null) child.kill();
    }
  }
}

run(process.argv[2], process.argv[3]).catch((error) => {
  if (error instanceof SmokeFailure) console.error(error.message);
  else console.error("Installed widget smoke failed without exposing local paths");
  process.exitCode = 1;
});
