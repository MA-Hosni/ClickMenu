export function metadataOrigin(env: NodeJS.ProcessEnv): URL {
  const previewHost = env.VERCEL_URL;
  if (env.VERCEL_ENV === "preview" && previewHost && /^[a-z0-9-]+\.vercel\.app$/i.test(previewHost)) {
    return new URL(`https://${previewHost}`);
  }
  return new URL(env.SITE_URL || "http://localhost:3000");
}
