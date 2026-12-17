#!/usr/bin/env python3
"""
Cross-platform one-click launcher for Gotcha! (macOS, Windows, Linux).
Opens a live browser-based Setup & Progress window with a progress bar,
live streaming installation logs, and a 'Finish & Open Gotcha!' button.
"""
from __future__ import annotations

import json
import platform
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
VENV_DIR = BACKEND_DIR / ".venv"
IS_WINDOWS = platform.system() == "Windows"

STATE_LOCK = threading.Lock()
INSTALL_STATE = {
    "progress": 5,
    "stage": "Initializing Gotcha! setup...",
    "logs": ["[Gotcha!] Starting cross-platform launcher..."],
    "done": False,
    "error": None,
    "app_url": "http://127.0.0.1:5173",
}

INSTALLER_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gotcha! — Setup & Launcher</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f7f8fa;
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 24px;
    }
    .card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 18px;
      padding: 28px;
      max-width: 680px;
      width: 100%;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 20px;
    }
    .logo {
      width: 46px;
      height: 46px;
      border-radius: 12px;
      background: #111827;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
    .sub { color: #64748b; font-size: 13px; margin-top: 2px; }
    .stage-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13.5px;
      font-weight: 700;
      margin-bottom: 8px;
    }
    .pct { color: #4f46e5; }
    .track {
      width: 100%;
      height: 12px;
      background: #e2e8f0;
      border-radius: 999px;
      overflow: hidden;
      margin-bottom: 18px;
    }
    .bar {
      height: 100%;
      width: 5%;
      background: linear-gradient(90deg, #111827 0%, #4f46e5 100%);
      border-radius: 999px;
      transition: width 0.35s ease;
    }
    .bar.done { background: linear-gradient(90deg, #059669 0%, #10b981 100%); }
    .log-box {
      background: #0f172a;
      color: #e2e8f0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      line-height: 1.5;
      border-radius: 12px;
      padding: 14px;
      height: 260px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
      margin-bottom: 18px;
    }
    .err {
      background: #fee2e2;
      color: #991b1b;
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 13px;
      margin-bottom: 14px;
      display: none;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .hint { font-size: 12px; color: #64748b; }
    .btn {
      padding: 11px 22px;
      border-radius: 11px;
      border: none;
      background: linear-gradient(135deg, #111827 0%, #4f46e5 100%);
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      opacity: 0.45;
      pointer-events: none;
      transition: all 0.2s ease;
    }
    .btn.ready {
      opacity: 1;
      pointer-events: auto;
      box-shadow: 0 4px 14px rgba(79, 70, 229, 0.35);
    }
    .btn.ready:hover { transform: translateY(-1px); }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">
      <div class="logo">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="5.5" cy="17.5" r="2.5" />
          <circle cx="18.5" cy="17.5" r="2.5" />
          <path d="M8 17.5h6l2-7h3" />
          <path d="M16 10.5l-1.5-4h-3" />
          <path d="M3 14.5h4.5l2-4H13" />
          <rect x="3" y="6.5" width="5" height="4" rx="1" />
        </svg>
      </div>
      <div>
        <h1>Gotcha! Setup & Launcher</h1>
        <div class="sub">Preparing Bengaluru Dispatch Engine, SQLite DB &amp; Local AI</div>
      </div>
    </div>

    <div class="stage-row">
      <span id="stage">Initializing...</span>
      <span id="pct" class="pct">5%</span>
    </div>
    <div class="track"><div id="bar" class="bar"></div></div>

    <div id="err" class="err"></div>
    <div id="logs" class="log-box"></div>

    <div class="footer">
      <span id="hint" class="hint">Please wait while installation completes...</span>
      <button id="finishBtn" class="btn" onclick="openApp()">Finish &amp; Open Gotcha!</button>
    </div>
  </div>

  <script>
    let targetUrl = "http://127.0.0.1:5173";
    function openApp() {
      window.location.href = targetUrl;
    }
    async function poll() {
      try {
        const res = await fetch("/status");
        const data = await res.json();
        targetUrl = data.app_url || targetUrl;
        document.getElementById("stage").textContent = data.stage;
        document.getElementById("pct").textContent = data.progress + "%";
        const bar = document.getElementById("bar");
        bar.style.width = data.progress + "%";

        const logBox = document.getElementById("logs");
        const atBottom = logBox.scrollTop + logBox.clientHeight >= logBox.scrollHeight - 20;
        logBox.textContent = data.logs.join("\\n");
        if (atBottom) logBox.scrollTop = logBox.scrollHeight;

        if (data.error) {
          const errEl = document.getElementById("err");
          errEl.style.display = "block";
          errEl.textContent = data.error;
          document.getElementById("hint").textContent = "Setup encountered an error.";
          return;
        }
        if (data.done) {
          bar.classList.add("done");
          document.getElementById("hint").textContent = "All services are running! Click Finish to launch.";
          document.getElementById("finishBtn").classList.add("ready");
          return;
        }
      } catch (e) {}
      setTimeout(poll, 350);
    }
    poll();
  </script>
</body>
</html>
"""


def log_line(msg: str) -> None:
    print(msg, flush=True)
    with STATE_LOCK:
        INSTALL_STATE["logs"].append(msg)
        if len(INSTALL_STATE["logs"]) > 400:
            INSTALL_STATE["logs"] = INSTALL_STATE["logs"][-400:]


def set_stage(progress: int, stage: str) -> None:
    with STATE_LOCK:
        INSTALL_STATE["progress"] = progress
        INSTALL_STATE["stage"] = stage
    log_line(f"[Gotcha!] {stage}")


def venv_python() -> Path:
    if IS_WINDOWS:
        return VENV_DIR / "Scripts" / "python.exe"
    return VENV_DIR / "bin" / "python"


def run_streaming(cmd: list[str], cwd: Path) -> None:
    proc = subprocess.Popen(
        cmd,
        cwd=str(cwd),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )
    assert proc.stdout is not None
    for line in proc.stdout:
        clean = line.rstrip()
        if clean:
            log_line(clean)
    code = proc.wait()
    if code != 0:
        raise RuntimeError(f"Command failed ({code}): {' '.join(cmd)}")


def is_url_up(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=1.5) as resp:
            return resp.status < 500
    except Exception:
        return False


def wait_for_url(url: str, label: str, timeout_sec: int = 35) -> bool:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        if is_url_up(url):
            return True
        time.sleep(0.4)
    log_line(f"[Gotcha!] Warning: {label} did not respond within {timeout_sec}s.")
    return False


def find_free_port(preferred: int = 5174) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", preferred)) != 0:
            return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class InstallerHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        return

    def do_GET(self) -> None:
        if self.path == "/status":
            with STATE_LOCK:
                payload = json.dumps(INSTALL_STATE).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload)
            return

        body = INSTALLER_HTML.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)


def setup_worker(processes: list[subprocess.Popen]) -> None:
    try:
        # 1. Backend Python venv + dependencies
        set_stage(15, "Checking Python backend environment...")
        py = venv_python()
        if not py.exists():
            set_stage(20, "Creating Python virtual environment...")
            run_streaming([sys.executable, "-m", "venv", str(VENV_DIR)], BACKEND_DIR)
            set_stage(30, "Installing Python backend packages...")
            run_streaming([str(py), "-m", "pip", "install", "-r", "requirements.txt"], BACKEND_DIR)
        else:
            chk = subprocess.run(
                [str(py), "-c", "import fastapi, mcp"],
                cwd=str(BACKEND_DIR),
                capture_output=True,
            )
            if chk.returncode != 0:
                set_stage(30, "Installing missing backend packages...")
                run_streaming([str(py), "-m", "pip", "install", "-r", "requirements.txt"], BACKEND_DIR)
            else:
                log_line("[Gotcha!] Backend Python environment is ready.")

        # 2. Frontend Node dependencies
        set_stage(45, "Checking React frontend dependencies...")
        npm_cmd = shutil.which("npm.cmd" if IS_WINDOWS else "npm") or shutil.which("npm")
        if not npm_cmd:
            raise RuntimeError("Node.js / npm was not found on PATH. Please install Node.js LTS.")
        if not (FRONTEND_DIR / "node_modules").exists():
            set_stage(55, "Installing frontend npm packages...")
            run_streaming([npm_cmd, "install"], FRONTEND_DIR)
        else:
            log_line("[Gotcha!] Frontend node_modules is ready.")

        # 3. Ollama + llama3.2
        set_stage(65, "Checking local Ollama & llama3.2...")
        ollama_bin = shutil.which("ollama")
        if is_url_up("http://127.0.0.1:11434/api/tags"):
            log_line("[Gotcha!] Ollama server is already running.")
        elif ollama_bin:
            log_line("[Gotcha!] Starting local Ollama server...")
            o_proc = subprocess.Popen(
                [ollama_bin, "serve"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            processes.append(o_proc)
            wait_for_url("http://127.0.0.1:11434/api/tags", "Ollama server", 15)
        else:
            log_line("[Gotcha!] Ollama not found on PATH (Copilot requires Ollama + llama3.2).")

        if ollama_bin and is_url_up("http://127.0.0.1:11434/api/tags"):
            try:
                with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=3.0) as resp:
                    models = [m.get("name", "") for m in json.loads(resp.read().decode("utf-8")).get("models", [])]
                if not any(name.startswith("llama3.2") for name in models):
                    set_stage(72, "Downloading llama3.2 model (first-time setup)...")
                    run_streaming([ollama_bin, "pull", "llama3.2"], ROOT_DIR)
                else:
                    log_line("[Gotcha!] llama3.2 model is ready.")
            except Exception as exc:
                log_line(f"[Gotcha!] Could not verify llama3.2: {exc}")

        # 4. Start FastAPI backend
        set_stage(82, "Starting FastAPI backend & SQLite database...")
        if not is_url_up("http://127.0.0.1:8000/api/health"):
            backend_proc = subprocess.Popen(
                [str(py), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
                cwd=str(BACKEND_DIR),
            )
            processes.append(backend_proc)
            wait_for_url("http://127.0.0.1:8000/api/health", "Backend API", 30)
        else:
            log_line("[Gotcha!] Backend API already running on port 8000.")

        # 5. Start Vite frontend
        set_stage(92, "Starting React/Vite frontend...")
        if not is_url_up("http://127.0.0.1:5173"):
            frontend_proc = subprocess.Popen(
                [npm_cmd, "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173"],
                cwd=str(FRONTEND_DIR),
            )
            processes.append(frontend_proc)
            wait_for_url("http://127.0.0.1:5173", "Frontend UI", 30)
        else:
            log_line("[Gotcha!] Frontend UI already running on port 5173.")

        with STATE_LOCK:
            INSTALL_STATE["progress"] = 100
            INSTALL_STATE["stage"] = "Gotcha! is ready!"
            INSTALL_STATE["done"] = True
        log_line("[Gotcha!] Setup complete! Click 'Finish & Open Gotcha!' in the browser window.")

    except Exception as exc:
        log_line(f"[Gotcha!] ERROR: {exc}")
        with STATE_LOCK:
            INSTALL_STATE["error"] = str(exc)


def main() -> int:
    port = find_free_port(5174)
    server = ThreadingHTTPServer(("127.0.0.1", port), InstallerHandler)
    srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
    srv_thread.start()

    setup_url = f"http://127.0.0.1:{port}"
    print(f"[Gotcha!] Opening live setup window at {setup_url}")
    webbrowser.open(setup_url)

    processes: list[subprocess.Popen] = []
    worker = threading.Thread(target=setup_worker, args=(processes,), daemon=True)
    worker.start()

    try:
        while True:
            time.sleep(1.0)
    except KeyboardInterrupt:
        print("\n[Gotcha!] Shutting down...")
    finally:
        server.shutdown()
        for p in processes:
            if p.poll() is None:
                p.terminate()
        for p in processes:
            try:
                p.wait(timeout=5)
            except Exception:
                p.kill()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
