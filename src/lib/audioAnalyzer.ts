export interface AudioSegment {
  start: number // seconds
  end: number   // seconds
}

export interface AnalysisResult {
  segments: AudioSegment[]
  totalDuration: number
  keptDuration: number
  silenceCount: number
}

export async function analyzeAudio(
  file: File,
  silenceThresholdDb: number,
  minSilenceDurationMs: number,
  paddingMs: number,
  onProgress?: (pct: number) => void
): Promise<AnalysisResult> {
  const arrayBuffer = await file.arrayBuffer()

  const audioContext = new AudioContext()
  let audioBuffer: AudioBuffer

  try {
    audioBuffer = await audioContext.decodeAudioData(arrayBuffer)
  } catch {
    await audioContext.close()
    throw new Error('Could not decode audio. The file may have no audio track or use an unsupported format.')
  }

  const { sampleRate, duration, numberOfChannels } = audioBuffer

  // 10ms analysis frames
  const frameSizeMs = 10
  const frameSizeSamples = Math.floor((sampleRate * frameSizeMs) / 1000)
  const totalFrames = Math.ceil((audioBuffer.length) / frameSizeSamples)

  // Pre-fetch all channel data
  const channels: Float32Array[] = []
  for (let c = 0; c < numberOfChannels; c++) {
    channels.push(audioBuffer.getChannelData(c))
  }

  const silenceThresholdLinear = Math.pow(10, silenceThresholdDb / 20)
  const isSilent: boolean[] = new Array(totalFrames)

  // Analyze frames — use max RMS across all channels
  for (let i = 0; i < totalFrames; i++) {
    const sampleStart = i * frameSizeSamples
    const sampleEnd = Math.min(sampleStart + frameSizeSamples, audioBuffer.length)
    const count = sampleEnd - sampleStart

    let maxRms = 0
    for (let c = 0; c < channels.length; c++) {
      const ch = channels[c]
      let sumSq = 0
      for (let j = sampleStart; j < sampleEnd; j++) {
        sumSq += ch[j] * ch[j]
      }
      const rms = Math.sqrt(sumSq / count)
      if (rms > maxRms) maxRms = rms
    }

    isSilent[i] = maxRms < silenceThresholdLinear

    // Yield progress every 5000 frames to keep UI responsive
    if (onProgress && i % 5000 === 0) {
      onProgress(Math.round((i / totalFrames) * 100))
      // micro-yield to keep event loop alive
      await new Promise(r => setTimeout(r, 0))
    }
  }

  await audioContext.close()

  const minSilenceFrames = Math.ceil(minSilenceDurationMs / frameSizeMs)
  const paddingFrames = Math.floor(paddingMs / frameSizeMs)

  // Collect silence regions (as frame indices)
  type Region = { start: number; end: number }
  const silenceRegions: Region[] = []
  let silenceStart = -1

  for (let i = 0; i <= totalFrames; i++) {
    const silent = i < totalFrames ? isSilent[i] : false

    if (silent && silenceStart === -1) {
      silenceStart = i
    } else if (!silent && silenceStart !== -1) {
      const len = i - silenceStart
      if (len >= minSilenceFrames) {
        silenceRegions.push({ start: silenceStart, end: i })
      }
      silenceStart = -1
    }
  }

  // Apply padding (shrink silence regions inward)
  const paddedRegions = silenceRegions
    .map(r => ({
      start: r.start + paddingFrames,
      end: r.end - paddingFrames,
    }))
    .filter(r => r.end > r.start)

  // Convert frame indices to seconds and invert to keep segments
  const frameToSec = (f: number) => (f * frameSizeMs) / 1000

  const keepSegments: AudioSegment[] = []
  let cursor = 0

  for (const silence of paddedRegions) {
    const silStart = frameToSec(silence.start)
    const silEnd = frameToSec(silence.end)

    if (silStart > cursor + 0.001) {
      keepSegments.push({ start: cursor, end: silStart })
    }
    cursor = silEnd
  }

  if (cursor < duration - 0.001) {
    keepSegments.push({ start: cursor, end: duration })
  }

  // If nothing was cut, return whole video as one segment
  if (keepSegments.length === 0) {
    keepSegments.push({ start: 0, end: duration })
  }

  const keptDuration = keepSegments.reduce((sum, s) => sum + (s.end - s.start), 0)

  if (onProgress) onProgress(100)

  return {
    segments: keepSegments,
    totalDuration: duration,
    keptDuration,
    silenceCount: paddedRegions.length,
  }
}
