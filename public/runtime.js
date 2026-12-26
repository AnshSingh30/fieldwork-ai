// One task per worker. Termination cancels computation when the form or route changes.
export function background(payload, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    const finish = (callback, value) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      worker.terminate()
      callback(value)
    }
    const cancel = () => finish(reject, signal.reason)
    const timer = setTimeout(
      () => finish(reject, Error('Computation timed out. Try a smaller input.')),
      30000,
    )
    signal.addEventListener('abort', cancel, { once: true })
    worker.onerror = () =>
      finish(reject, Error('Unable to load the local engine. Reload and try again.'))
    worker.onmessage = ({ data }) =>
      data.error ? finish(reject, Error(data.error)) : finish(resolve, data.value)
    worker.postMessage(payload)
  })
}
