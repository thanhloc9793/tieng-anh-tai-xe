// Azure Speech pronunciation assessment over REST, and WAV re-encoding of browser recordings.
function writeAscii(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function encodeWav(samples, rate) {
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    offset += 2;
  }

  return buffer;
}

export async function toWav16k(blob) {
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  const ctx = new AudioCtx();
  let decoded;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    decoded = await ctx.decodeAudioData(arrayBuffer);
  } finally {
    await ctx.close();
  }

  const targetRate = 16000;
  const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const offline = new OfflineAudioContext(1, frameCount, targetRate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);

  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  return {
    wav: encodeWav(samples, targetRate),
    seconds: decoded.duration,
    peak,
  };
}

export function assessmentHeader(referenceText) {
  const payload = {
    ReferenceText: referenceText,
    GradingSystem: "HundredMark",
    Granularity: "Phoneme",
    Dimension: "Comprehensive",
    PhonemeAlphabet: "IPA",
    EnableProsodyAssessment: true,
  };
  const json = JSON.stringify(payload);
  return btoa(unescape(encodeURIComponent(json)));
}

// Phones capitalise and space what is typed: "Southeast Asia" becomes "southeastasia".
export function normalizeRegion(region) {
  return String(region || "").toLowerCase().replace(/[\s_-]+/g, "");
}

// referenceText null: plain recognition, no pronunciation scores (used for free retelling).
export async function assess({ key, region: rawRegion, wav, referenceText }) {
  const region = normalizeRegion(rawRegion);
  // The region goes into the host name: accept only a plain Azure region id.
  if (!/^[a-z0-9]+$/.test(region)) throw new Error("azure-region");
  const url = `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`;
  let res;
  try {
    res = await globalThis.fetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        ...(referenceText == null ? {} : { "Pronunciation-Assessment": assessmentHeader(referenceText) }),
      },
      body: wav,
    });
  } catch {
    throw new Error("azure-offline");
  }

  if (!res.ok) {
    throw new Error(`azure-${res.status}`);
  }

  return await res.json();
}
