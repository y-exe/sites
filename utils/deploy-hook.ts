export async function triggerDeployHook(
  env: { DEPLOY_HOOK_URL?: string },
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<void> {
  const url = env.DEPLOY_HOOK_URL
  if (!url) return
  const task = fetch(url, { method: 'POST' })
    .then(() => undefined)
    .catch(() => undefined)
  if (waitUntil) waitUntil(task)
  else await task
}
