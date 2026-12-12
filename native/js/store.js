// IndexedDB wrapper for duong-ban-xu: one state record and recording blobs.
import { emptyState } from "./state.js";

const DB = "duong-ban-xu";

function req(r) {
  return new Promise((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

export async function openStore() {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore("state");
    open.result.createObjectStore("recordings");
  };
  const db = await req(open);
  const tx = (name, mode) => db.transaction(name, mode).objectStore(name);
  return {
    async getState() {
      const saved = await req(tx("state", "readonly").get("main"));
      const base = emptyState();
      return saved ? { ...base, ...saved, settings: { ...base.settings, ...saved.settings } } : base;
    },
    saveState: (state) => req(tx("state", "readwrite").put(state, "main")),
    putRecording: (key, blob) => req(tx("recordings", "readwrite").put(blob, key)),
    getRecording: (key) => req(tx("recordings", "readonly").get(key)),
  };
}
