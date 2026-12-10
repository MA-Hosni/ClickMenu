export function verifyDisposableImageResetTarget(argument, environment, databaseGuard) {
  const urlValue = environment.DATABASE_URL;
  if (!urlValue) return { ok: false, message: "DATABASE_URL is required." };
  let target;
  try {
    const url = new URL(urlValue);
    target = `${url.hostname.replace(/^\[|\]$/gu, "")}/${url.pathname.slice(1)}`;
  } catch {
    return { ok: false, message: "DATABASE_URL is malformed." };
  }
  if (argument !== `--confirm-target=${target}`)
    return { ok: false, message: "Pass --confirm-target=<database-host>/<database-name> for the exact disposable target." };
  const verified = databaseGuard(environment);
  if (!verified.ok) return { ok: false, message: "The development database guard refused the reset target." };
  return { ok: true, message: "Disposable image reset target verified." };
}
