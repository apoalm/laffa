/** Two notes, twice, and then silence until the next round. */
const NOTES = [
  { at: 0, hertz: 880 },
  { at: 0.22, hertz: 1175 },
  { at: 0.6, hertz: 880 },
  { at: 0.82, hertz: 1175 },
]
const NOTE_SECONDS = 0.2
const ROUND_SECONDS = 2.5
/** How long the browser gets to allow the sound. */
const WAKE_MS = 1000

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
export function createAlarm({ onChange }: { onChange(): void }) {
  const context = new AudioContext()
  // The system takes the sound away for a phone call, for example.
  context.addEventListener('statechange', onChange)
  const round = drawRound(context)
  let source: AudioBufferSourceNode | null = null
  let isChiming = false
  return {
    isAwake: () => context.state === 'running',
    /** True if it can be heard from now on. */
    async wake(): Promise<boolean> {
      // If the browser wants a new press, this never settles.
      await Promise.race([context.resume().catch(() => {}), new Promise((resolve) => setTimeout(resolve, WAKE_MS))])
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
    /** One round, for something that nobody has to answer. */
    chime() {
      // A context that sleeps would keep it, and play it when it is old news.
      if (isChiming || context.state !== 'running') return
      const once = context.createBufferSource()
      once.buffer = round
      once.connect(context.destination)
      once.onended = () => {
        isChiming = false
        once.disconnect()
      }
      isChiming = true
      once.start()
    },
    hush() {
      source?.stop()
      source?.disconnect()
      source = null
    },
    close() {
      context.removeEventListener('statechange', onChange)
      this.hush()
      void context.close().catch(() => {})
    },
  }
}

export type Alarm = ReturnType<typeof createAlarm>
