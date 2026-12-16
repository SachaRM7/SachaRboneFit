import type { Analyse, Famille } from "./mesures";
export type Clip = {
  id: string;
  exercice: Famille;
  session?: string;
  serie?: string;
  date: number;
  file: Blob;
  analyse?: Analyse;
};
type Secret = {
  id: string;
  date: number;
  expires: number;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
};
async function store<T>(
  user: string,
  op: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, fail) => {
    const req = indexedDB.open("fit-video-v1-" + user, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("clips", { keyPath: "id" });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
  try {
    return await new Promise<T>((ok, fail) => {
      const tx = db.transaction("clips", "readwrite"),
        r = op(tx.objectStore("clips"));
      tx.oncomplete = () => ok(r.result);
      tx.onabort = () => fail(tx.error);
    });
  } finally {
    db.close();
  }
}
async function key(pass: string, salt: Secret["salt"]) {
  if (pass.length < 12)
    throw Error("La phrase secrète doit comporter au moins 12 caractères.");
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function conserver(
  user: string,
  c: Clip,
  pass: string,
  jours: number,
) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const { file, ...values } = c;
  const meta = new TextEncoder().encode(
    JSON.stringify({ ...values, mime: file.type }),
  );
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, meta.length);
  const plain = await new Blob([length.buffer, meta, file]).arrayBuffer();
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(pass, salt),
    plain,
  );
  await store(user, (s) =>
    s.put({
      id: c.id,
      date: c.date,
      expires: Date.now() + jours * 86400000,
      salt,
      iv,
      data,
    }),
  );
}
export const supprimer = (user: string, id: string) =>
  store(user, (s) => s.delete(id));
export async function liste(user: string) {
  const ids = await store(user, (s) => s.getAllKeys());
  const infos = [];
  for (const id of ids) {
    const r = await store<Secret>(user, (s) => s.get(id));
    if (!r) continue;
    if (r.expires <= Date.now()) {
      await supprimer(user, r.id);
      continue;
    }
    infos.push({ id: r.id, date: r.date, expires: r.expires });
  }
  return infos.sort((a, b) => b.date - a.date);
}
export async function ouvrir(
  user: string,
  id: string,
  pass: string,
): Promise<Clip> {
  const r = await store<Secret>(user, (s) => s.get(id));
  if (!r || r.expires <= Date.now()) throw Error("Enregistrement expiré.");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: r.iv },
    await key(pass, r.salt),
    r.data,
  );
  const end = 4 + new DataView(plain).getUint32(0);
  const { mime, ...values } = JSON.parse(
    new TextDecoder().decode(plain.slice(4, end)),
  );
  return { ...values, file: new Blob([plain.slice(end)], { type: mime }) };
}
