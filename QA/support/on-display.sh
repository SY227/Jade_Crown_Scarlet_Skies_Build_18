#!/bin/bash
set -eu
n=$1
shift
logbase=$1
shift
export DISPLAY=127.0.0.1:$n
export XAUTHORITY="$logbase.xauth"
touch "$XAUTHORITY"
xauth add "$DISPLAY" . "$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
/usr/lib/xorg/Xorg ":$n" -auth "$XAUTHORITY" -config /etc/X11/xorg.conf -noreset -nolock -listen tcp -nolisten local -nolisten unix -logfile "$logbase.xlog" >"$logbase.xstderr" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..60}; do if xdpyinfo >/dev/null 2>&1; then break; fi; if ! kill -0 "$pid" 2>/dev/null; then cat "$logbase.xstderr"; exit 1; fi; sleep .1; done
xdpyinfo >/dev/null
export WEBKIT_DISABLE_COMPOSITING_MODE=1 GSETTINGS_BACKEND=memory NO_AT_BRIDGE=1
/usr/bin/python3 -B "$@"
