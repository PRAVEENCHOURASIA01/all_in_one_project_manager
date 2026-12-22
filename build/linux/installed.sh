#!/bin/sh
if command -v apparmor_parser >/dev/null && [ -d /sys/kernel/security/apparmor ]; then
  apparmor_parser -r -T -W /etc/apparmor.d/upfront 2>/dev/null || true
fi
exit 0
