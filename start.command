#!/bin/zsh -il
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then
  echo
  echo "  ContentOS braucht Node.js. Lade es hier und installiere es einmal: https://nodejs.org"
  echo "  Danach start.command noch einmal öffnen."
  echo
  read "?  Mit Enter schließen."
  exit 1
fi
node src/server.js --open
