// The same decision drives tool availability, /memo and the sidebar. Never
// overwrite the standalone preference when the conductor takes control.
export function resolveMode(ctx, sessionId, manualOn) {
  let conductor
  try {
    conductor = ctx.get?.('novelConductor')
  } catch {
    // Optional services may be unavailable in a standalone profile.
  }
  const controlled = typeof conductor?.isDriving === 'function'
  if (!controlled) return { on: manualOn, manualOn, controlled }
  let on = false
  try {
    on = Boolean(sessionId) && conductor.isDriving(sessionId) === true
  } catch {
    // A failed conductor read must not enable tools via the manual preference.
  }
  return { on, manualOn, controlled }
}
