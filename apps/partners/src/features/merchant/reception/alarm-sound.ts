/** Two notes, twice, and then silence until the next round. */
const NOTES = [
  { at: 0, hertz: 880 },
  { at: 0.22, hertz: 1175 },
  { at: 0.6, hertz: 880 },
  { at: 0.82, hertz: 1175 },
]
const NOTE_SECONDS = 0.2
const ROUND_SECONDS = 2.5

function drawRound(context: AudioContext): AudioBuffer {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.round(rate * ROUND_SECONDS), rate)
  const samples = buffer.getChannelData(0)
  for (const { at, hertz } of NOTES) {
    const start = Math.round(at * rate)
    const length = Math.round(NOTE_SECONDS * rate)
    for (let index = 0; index < length; index += 1) {
      // It swells and fades, or each note would begin and end with a click.
      const loudness = Math.sin((Math.PI * index) / length)
      samples[start + index] = 0.8 * loudness * Math.sin((2 * Math.PI * hertz * index) / rate)
    }
  }
  return buffer
}

/**
 * The sound of a new order. The browser itself repeats it: a timer of ours would run once a minute while the
 * tab is hidden. Make it in the handler of a press, since browsers allow a sound only after one.
 */
export function createAlarm() {
  const context = new AudioContext()
  const round = drawRound(context)
  let source: AudioBufferSourceNode | null = null
  return {
    /** True if it can be heard from now on. */
    async wake(): Promise<boolean> {
      // It rejects if the browser wants a new press.
      await context.resume().catch(() => {})
      return context.state === 'running'
    },
    ring() {
      if (source) return
      source = context.createBufferSource()
      source.buffer = round
      source.loop = true
      source.connect(context.destination)
      source.start()
    },
    hush() {
      source?.stop()
      source?.disconnect()
      source = null
    },
    close() {
      this.hush()
      void context.close().catch(() => {})
    },
  }
}

export type Alarm = ReturnType<typeof createAlarm>
