// DOM callbacks run after initialization, outside the init promise's error boundary.
export function guarded<T>(signal: AbortSignal, fail: (reason: unknown) => void, handle: (event: T) => void) {
  return (event: T) => {
    if (signal.aborted) return
    try {
      handle(event)
    } catch (reason) {
      fail(reason)
    }
  }
}
