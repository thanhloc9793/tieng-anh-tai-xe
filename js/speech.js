// Web Speech API wrapper (Chrome sends audio to Google's servers; on by default, can be switched off in settings).
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;

export function isSpeechAvailable() {
  return Boolean(Rec);
}

// Resolves { transcript, confidence } (confidence may be null); "" when nothing was heard.
export function listenDetailed(lang = "en-US") {
  return new Promise((resolve, reject) => {
    if (!Rec) return reject(new Error("no-speech"));
    const r = new Rec();
    let done = false;
    const end = (fn, v) => { if (!done) { done = true; fn(v); } };
    r.lang = lang;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const alt = e.results[0][0];
      end(resolve, { transcript: alt.transcript, confidence: alt.confidence > 0 ? alt.confidence : null });
    };
    r.onerror = (e) => (e.error === "no-speech" ? end(resolve, { transcript: "", confidence: null }) : end(reject, new Error(e.error)));
    r.onnomatch = () => end(resolve, { transcript: "", confidence: null });
    r.onend = () => end(resolve, { transcript: "", confidence: null });
    r.start();
  });
}

export async function listenOnce(lang = "en-US") {
  return (await listenDetailed(lang)).transcript;
}
