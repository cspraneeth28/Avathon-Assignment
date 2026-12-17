#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

install_linux_pkg() {
  if command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y "$@"
  elif command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y "$@"
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -Sy --noconfirm "$@"
  fi
}

if ! command -v python3 >/dev/null 2>&1; then
  echo "[Gotcha!] Installing Python 3..."
  install_linux_pkg python3 python3-venv python3-pip
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[Gotcha!] Installing Node.js & npm..."
  install_linux_pkg nodejs npm
fi

if ! command -v ollama >/dev/null 2>&1; then
  echo "[Gotcha!] Installing Ollama..."
  if ! command -v curl >/dev/null 2>&1; then
    install_linux_pkg curl
  fi
  curl -fsSL https://ollama.com/install.sh | sh
fi

python3 start_gotcha.py
