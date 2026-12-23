// Next loads this hook on server startup. Do not schedule work in build
// workers, the edge runtime, tests, or an unconfigured development checkout.
export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.NODE_ENV === "test" ||
    !process.env.MONGODB_URI
  )
    return;
  const mode = process.env.LIFEOS_NOTIFICATION_WORKER;
  if (
    mode === "off" ||
    (process.env.NODE_ENV !== "production" && mode !== "on")
  )
    return;
  const { startNotificationWorker } =
    await import("./lib/notifications/worker");
  startNotificationWorker();
}
