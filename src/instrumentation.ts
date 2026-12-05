import * as Sentry from "@sentry/nextjs";
import { getMainManagerPhone } from "./lib/sessionCards";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // SEC-05: شمارهٔ مدیر اصلی (گیرندهٔ پیامک کارت جلسه) باید در env باشد؛
    // نبودنش استارت سرور را با خطای واضح متوقف می‌کند تا پیامک بی‌صدا قطع نشود.
    // پیش از دیپلوی، .env.local سرور باید MAIN_MANAGER_PHONE داشته باشد.
    getMainManagerPhone();
    await import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Capture errors from Server Components, route handlers, and the proxy
export const onRequestError = Sentry.captureRequestError;
