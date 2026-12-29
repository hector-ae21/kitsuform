/**
 * Let a reader of standard output or standard error close its end early, as
 * `head` does. What can no longer be written is dropped, and the command ends
 * with its own exit code. Any other stream error is thrown, unless something
 * else listens for it.
 */
export function ignoreClosedPipes() {
  for (const stream of [process.stdout, process.stderr]) {
    stream.on('error', (error) => {
      if (error.code !== 'EPIPE' && stream.listenerCount('error') === 1) throw error;
    });
  }
}
