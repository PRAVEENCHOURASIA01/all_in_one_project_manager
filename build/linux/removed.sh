#!/bin/sh
if command -v apparmor_parser >/dev/null && [ -d /sys/kernel/security/apparmor ]; then
  printf 'profile upfront /usr/bin/upfront {}\n' | apparmor_parser -R 2>/dev/null || true
fi
exit 0
