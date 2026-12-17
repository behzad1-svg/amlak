#!/bin/bash
# Hourly CRM reminders: overdue/due-today follow-ups + viewing reminders.
# نسخه مخزن: بدون راز؛ CRON_SECRET از /opt/saj-crm/.env.local خوانده می‌شود.
SECRET=$(grep -m1 '^CRON_SECRET=' /opt/saj-crm/.env.local | cut -d= -f2- | tr -d '"')
curl -s -H "x-cron-secret: $SECRET" http://localhost:3000/api/cron/reminders
