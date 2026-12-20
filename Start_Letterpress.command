#!/bin/zsh
cd "${0:A:h}" || exit 1
for interpreter in python3 python3.14 python3.13 python3.12 /opt/homebrew/bin/python3 /usr/local/bin/python3; do
  if command -v "$interpreter" >/dev/null 2>&1 && "$interpreter" -c 'import sys; sys.exit(sys.version_info < (3, 12))'; then
    "$interpreter" launch.py
    result=$?
    if [[ $result != 0 ]]; then read -k 1 "?Press a key to close."; fi
    exit $result
  fi
done
echo "The full club needs Python 3.12 or newer. You can open Letterpress_Practice.html to play immediately."
read -k 1 "?Press a key to close."
