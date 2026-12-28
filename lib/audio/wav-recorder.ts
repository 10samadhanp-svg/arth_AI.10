export const MAX_RECORDING_SECONDS = 30;
const TARGET_SAMPLE_RATE = 16000;

function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Downsamples a mono Float32Array to targetSampleRate via linear interpolation.
 */
function downsampleMono(
  input: Float32Array,
  inputRate: number,
  targetRate: number
): Float32Array {
  if (inputRate <= targetRate || input.length === 0) {
    return input;
  }
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[idx + 1] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

/**
 * Encodes mono Float32 PCM samples (-1..1) as a 16-bit PCM WAV Blob.
 */
export function encodeMonoWav16Bit(
  samples: Float32Array,
  sampleRate: number
): Blob {
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // byte rate
  view.setUint16(32, bytesPerSample, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Mixes all channels of an AudioBuffer down to mono, trims to maxSeconds,
 * downsamples to 16 kHz, and encodes as 16-bit PCM WAV.
 */
export async function convertAudioBlobToWav(
  blob: Blob,
  maxSeconds = MAX_RECORDING_SECONDS
): Promise<Blob> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    throw new Error("Audio conversion is not supported in this browser.");
  }

  const audioCtx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const maxSamples = Math.min(
      audioBuffer.length,
      Math.floor(audioBuffer.sampleRate * maxSeconds)
    );
    if (maxSamples <= 0) {
      throw new Error("Recording was empty. Please try again.");
    }

    const mono = new Float32Array(maxSamples);
    const channels = audioBuffer.numberOfChannels;
    for (let ch = 0; ch < channels; ch += 1) {
      const data = audioBuffer.getChannelData(ch);
      for (let i = 0; i < maxSamples; i += 1) {
        mono[i] += data[i] / channels;
      }
    }

    const resampled = downsampleMono(
      mono,
      audioBuffer.sampleRate,
      TARGET_SAMPLE_RATE
    );
    const outputRate =
      audioBuffer.sampleRate > TARGET_SAMPLE_RATE
        ? TARGET_SAMPLE_RATE
        : audioBuffer.sampleRate;

    return encodeMonoWav16Bit(resampled, outputRate);
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

export function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return undefined;
}
