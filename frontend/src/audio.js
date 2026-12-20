const RATE = 16000

/**
 * Converts any audio the browser can play to 16 kHz mono WAV: the rate speech
 * models expect, and a format the backend can split when a note is long.
 * Returns null if the browser cannot read it, so the original is sent instead.
 */
export async function toWav(blob) {
  let audio
  try {
    // Decoding resamples to the context's own rate.
    audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer())
  } catch {
    return null
  }

  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i))
  const view = new DataView(new ArrayBuffer(44 + audio.length * 2))
  const text = (offset, value) =>
    [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)))

  text(0, 'RIFF')
  view.setUint32(4, 36 + audio.length * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, audio.length * 2, true)

  for (let i = 0; i < audio.length; i++) {
    const sample = channels.reduce((sum, data) => sum + data[i], 0) / channels.length
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true)
  }
  return new Blob([view], { type: 'audio/wav' })
}
