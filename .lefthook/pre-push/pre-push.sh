#!/usr/bin/env bash
# pre-push — скрипт lefthook (lefthook.yml): вердикт выносит scripts/pre-push.sh, refs пушимого — на stdin.
exec bash scripts/pre-push.sh "$@"
