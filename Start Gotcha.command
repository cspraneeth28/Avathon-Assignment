#!/bin/bash
set -e
cd "$(dirname "$0")"

# Ensure Homebrew if any prerequisite is missing
need_brew=0
command -v python3 >/dev/null 2>&1 || need_brew=1
command -v node >/dev/null 2>&1 || need_brew=1
command -v npm >/dev/null 2>&1 || need_brew=1
command -v ollama >/dev/null 2>&1 || need_brew=1

if [ "$need_brew" -eq 1 ]; then
  if ! command -v brew >/dev/null 2>&1; then
    echo "[Gotcha!] Installing Homebrew to set up prerequisites..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    if [ -x /opt/homebrew/bin/brew ]; then
      eval "$(/opt/homebrew/bin/brew shellenv)"
    elif [ -x /usr/local/bin/brew ]; then
      eval "$(/usr/local/bin/brew shellenv)"
    fi
  fi
  command -v python3 >/dev/null 2>&1 || brew install python
  command -v node >/dev/null 2>&1 || brew install node
  command -v ollama >/dev/null 2>&1 || brew install ollama
fi

python3 start_gotcha.py
