"""Double-click the Mac launcher, or run python3 launch.py."""

import hashlib
import os
from pathlib import Path
import socket
import subprocess
import sys
import threading
import webbrowser
import zipfile

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
if sys.version_info < (3, 12):
    raise SystemExit(
        "Letterpress needs Python 3.12 or newer. Install it from python.org and reopen the launcher."
    )


def prepare():
    wheels = sorted((ROOT / "wheels").glob("*.whl"))
    signature = hashlib.sha256(
        "".join(hashlib.sha256(w.read_bytes()).hexdigest() for w in wheels).encode()
    ).hexdigest()[:16]
    target = ROOT / ".runtime" / signature
    if not (target / "READY").exists():
        import tempfile
        import shutil

        target.parent.mkdir(exist_ok=True)
        staging = Path(tempfile.mkdtemp(dir=target.parent))
        try:
            for wheel in wheels:
                with zipfile.ZipFile(wheel) as archive:
                    archive.extractall(staging)
            (staging / "READY").touch()
            try:
                staging.rename(target)
            except OSError:
                if not (target / "READY").exists():
                    raise
        finally:
            if staging.exists():
                shutil.rmtree(staging)
    env = os.environ.copy()
    env["PYTHONPATH"] = str(target)
    return env


if __name__ == "__main__":
    env = prepare()
    subprocess.run(
        [sys.executable, "manage.py", "migrate", "--noinput", "--verbosity", "0"],
        env=env,
        check=True,
    )
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1", 8714))
        except OSError:
            sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f"http://127.0.0.1:{port}/"
    print(
        f"Letterpress is opening at {url}\nKeep this window open while playing. Press Ctrl+C to stop.",
        flush=True,
    )

    def open_when_ready():
        import time
        import urllib.request

        for _ in range(50):
            try:
                with urllib.request.urlopen(url, timeout=0.3) as response:
                    if response.status == 200:
                        webbrowser.open(url)
                        return
            except OSError:
                time.sleep(0.1)

    threading.Thread(target=open_when_ready, daemon=True).start()
    try:
        subprocess.run(
            [
                sys.executable,
                "manage.py",
                "runserver",
                f"127.0.0.1:{port}",
                "--noreload",
            ],
            env=env,
            check=True,
        )
    except KeyboardInterrupt:
        pass
