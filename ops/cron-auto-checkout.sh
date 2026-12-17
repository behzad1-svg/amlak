#!/bin/bash
# Auto check-out: closes open attendance records past the check-out deadline (runs 14:05 + 22:05 Tehran).
# نسخه مخزن: بدون راز؛ CRON_SECRET از /opt/saj-crm/.env.local خوانده می‌شود.
SECRET=$(grep -m1 '^CRON_SECRET=' /opt/saj-crm/.env.local | cut -d= -f2- | tr -d '"')
curl -s -H "x-cron-secret: $SECRET" http://localhost:3000/api/cron/auto-checkout
