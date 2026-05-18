# README — Codex + Browser Automation (Playwright MCP & Chrome DevTools MCP)

This repo is wired to let an AI agent (OpenAI **Codex**) run the app, drive a real browser, and validate canvas movement. It works on **Windows + WSL (Ubuntu 24.04)** with **VS Code** or **Codex CLI**.

---

## 0) Requirements

* Windows 10/11 with **WSL** (Ubuntu 22.04+ / 24.04)
* **Node.js 20+ (22+ recommended)** inside WSL

  ```bash
  node -v
  ```
* **VS Code** (optional) + Codex IDE extension, or **Codex CLI** installed:

  ```bash
  npm i -g @openai/codex
  ```

---

## 1) Install project deps (WSL)

From repo root:

```bash
# use a local npm cache (avoids permission issues)
mkdir -p .npm-cache ~/.npm/_logs
npm config set cache "$(pwd)/.npm-cache"

npm install
```

---

## 2) Configure Codex + MCP servers

Create `~/.codex/config.toml` in WSL:

```toml
# --- Codex sandbox defaults (safe) ---
sandbox_mode = "workspace-write"
approval_policy = "on-request"

# --- Chrome DevTools MCP (attach to Windows Chrome/Canary) ---
[mcp_servers.chrome-devtools]
command = "npx"
# The --browser-url is set in step 3 once we know the IP:PORT.
args = ["chrome-devtools-mcp@latest", "--browser-url=http://127.0.0.1:9222"]
startup_timeout_sec = 180

# --- Playwright MCP ---
[mcp_servers.playwright]
command = "npx"
args = ["@playwright/mcp@latest"]
startup_timeout_sec = 240
```

Also register via CLI (optional, mirrors the file):

```bash
codex mcp add chrome-devtools -- npx chrome-devtools-mcp@latest
codex mcp add playwright       -- npx @playwright/mcp@latest
```

---

## 3) Launch Chrome **Canary** (Windows) with Remote Debugging

Open **PowerShell (Admin)** on Windows and run:

```powershell
# 3.1 Allow inbound debug port once:
netsh advfirewall firewall add rule name="Chrome Remote Debug 9222" dir=in action=allow protocol=TCP localport=9222

# 3.2 Start Canary bound to all interfaces with a throwaway profile:
$chrome = "$Env:LOCALAPPDATA\Google\Chrome SxS\Application\chrome.exe"
& $chrome --remote-debugging-port=9222 --remote-debugging-address=0.0.0.0 --user-data-dir="$Env:TEMP\chromedev"

# 3.3 Confirm it’s up (must return JSON):
curl http://127.0.0.1:9222/json/version
```

Find the Windows IP that WSL can reach:

```powershell
ipconfig | findstr /R /C:"IPv4 Address"
# e.g. 10.0.0.65 (Wi-Fi) and/or 172.29.x.x (WSL vSwitch)
```

From **WSL**, test which one responds:

```bash
curl http://10.0.0.65:9222/json/version
curl http://172.29.144.1:9222/json/version
```

* If **one returns JSON**, use that **IP** below.
* If **neither works**, create a port proxy (Windows PowerShell Admin):

  ```powershell
  netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=9223 connectaddress=127.0.0.1 connectport=9222
  netsh advfirewall firewall add rule name="Chrome Remote Debug 9223" dir=in action=allow protocol=TCP localport=9223
  ```

  Then use `http://<WINIP>:9223`.

**Update `~/.codex/config.toml`** (WSL) to point at the working endpoint:

```toml
[mcp_servers.chrome-devtools]
command = "npx"
# pick the IP:PORT that returned JSON
args = ["chrome-devtools-mcp@latest", "--browser-url=http://10.0.0.65:9223"]
startup_timeout_sec = 180
```

---

## 4) Playwright runtime (WSL)

```bash
# install OS deps with your user's PATH (not root's)
NPX="$(which npx)"
sudo env "PATH=$PATH" "$NPX" playwright install-deps

# install browsers
npx playwright install --with-deps

# ensure caches are owned by your user
sudo chown -R "$USER":"$USER" ~/.cache ~/.npm ~/.ms-playwright ~/.playwright || true

# sanity: MCP server responds
npx @playwright/mcp@latest --help
```

> Tip: If you ever see odd Playwright errors, clear caches:
>
> ```bash
> rm -rf ~/.cache/ms-playwright ~/.ms-playwright ~/.playwright
> npx playwright install --with-deps
> ```

---

## 5) Start the app (WSL)

Make sure dev server listens on a known port (we use **5173** in examples). In `package.json`:

```json
"scripts": {
  "start": "webpack serve --mode development --port 5173 --progress"
}
```

Run it:

```bash
npm run start
# verify:
curl -I http://127.0.0.1:5173
```

---

## 6) Run Codex (WSL)

```bash
codex --full-auto --search
```

In the Codex prompt:

```
/mcp
```

You should see:

* `chrome-devtools` — Connected, tools listed
* `playwright` — Connected, tools listed

---

## 7) Verification prompt (paste into Codex)

```
Use Playwright MCP to open http://127.0.0.1:5173, wait for the canvas, click to focus,
press ArrowRight 10× with ~16ms delays, and assert window.player?.x increased.
Then, with chrome-devtools MCP (using --browser-url), record a 2s performance trace and summarize findings.
```

> For reliable assertions, expose a dev-only handle in your app:
>
> ```js
> // after creating your player object
> window.player = player; // enables E2E assertions via page.evaluate(...)
> ```

---

## Troubleshooting

**Codex says MCP timed out after 10s**
Add `startup_timeout_sec` in `~/.codex/config.toml` (already set above: 180–240s). Restart Codex.

**`sudo: npx: command not found`**
Use your user PATH when elevating:

```bash
NPX="$(which npx)"; sudo env "PATH=$PATH" "$NPX" playwright install-deps
```

**WSL can’t reach `http://127.0.0.1:9222`**
Use Windows adapter IP (e.g., `10.0.0.65`) or set a port proxy to `9223` as shown in §3.

**Playwright MCP shows “Tools: (none)”**
It didn’t finish first-run setup. Run:

```bash
npx @playwright/mcp@latest --help
npx playwright install --with-deps
```

Then restart Codex.

**Keys not moving the canvas character**
Ensure the canvas (or window) has focus. In the test, click the canvas first and add small waits (≈16 ms) between key presses. Expose `window.player.x` for simple numeric assertions.

---

## Handy commands (copy/paste)

```bash
# Start Codex
codex --full-auto --search

# List MCPs in the Codex prompt
/mcp

# Reinstall Playwright bits
rm -rf ~/.cache/ms-playwright ~/.ms-playwright ~/.playwright
npx playwright install --with-deps
npx @playwright/mcp@latest --help
```

**Windows (Admin)**

```powershell
# Canary with remote debugging
taskkill /IM chrome.exe /F 2>$null
$chrome = "$Env:LOCALAPPDATA\Google\Chrome SxS\Application\chrome.exe"
& $chrome --remote-debugging-port=9222 --remote-debugging-address=0.0.0.0 --user-data-dir="$Env:TEMP\chromedev"

# (optional) Port proxy if WSL can’t reach 9222
netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=9223 connectaddress=127.0.0.1 connectport=9222
netsh advfirewall firewall add rule name="Chrome Remote Debug 9223" dir=in action=allow protocol=TCP localport=9223
```

---

## What this gives you

* **Playwright MCP**: deterministic page automation (navigate, click, type, evaluate) for your local app.
* **Chrome DevTools MCP**: performance traces, screenshots, network/console introspection connected to your Windows Chrome/Canary session.
* Works seamlessly from **Codex** (CLI or VS Code extension) with shared `~/.codex/config.toml`.

That’s it—new devs can follow this from top to bottom and be fully operational.
