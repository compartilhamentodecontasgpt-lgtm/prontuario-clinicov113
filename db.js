// db.js - IndexedDB storage layer (offline-first)

const DB_NAME = 'btx_clinic_db';
const DB_VERSION = 1;

const STORES = {
  patients: 'patients',
  encounters: 'encounters',
  prescriptions: 'prescriptions',
  docrefs: 'docrefs',
  settings: 'settings'
};

function promisify(req){
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx){
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

export async function openDB(){
  const req = indexedDB.open(DB_NAME, DB_VERSION);
  req.onupgradeneeded = () => {
    const db = req.result;

    // Patients
    const p = db.createObjectStore(STORES.patients, { keyPath: 'id' });
    p.createIndex('by_name', 'name', { unique: false });
    p.createIndex('by_updatedAt', 'updatedAt', { unique: false });

    // Encounters
    const e = db.createObjectStore(STORES.encounters, { keyPath: 'id' });
    e.createIndex('by_patientId', 'patientId', { unique: false });
    e.createIndex('by_date', 'dateTime', { unique: false });
    e.createIndex('by_patient_date', ['patientId','dateTime'], { unique: false });

    // Prescriptions
    const r = db.createObjectStore(STORES.prescriptions, { keyPath: 'id' });
    r.createIndex('by_patientId', 'patientId', { unique: false });
    r.createIndex('by_encounterId', 'encounterId', { unique: false });
    r.createIndex('by_date', 'createdAt', { unique: false });

    // Doc refs
    const d = db.createObjectStore(STORES.docrefs, { keyPath: 'id' });
    d.createIndex('by_type', 'type', { unique: false });
    d.createIndex('by_patientId', 'patientId', { unique: false });
    d.createIndex('by_createdAt', 'createdAt', { unique: false });

    // Settings (singletons)
    db.createObjectStore(STORES.settings, { keyPath: 'key' });
  };

  return promisify(req);
}

export function uuid(){
  // crypto-safe uuid v4-ish
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map(x => x.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

export async function put(storeName, value){
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(value);
  await txDone(tx);
}

export async function get(storeName, key){
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const res = await promisify(tx.objectStore(storeName).get(key));
  return res || null;
}

export async function del(storeName, key){
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(key);
  await txDone(tx);
}

export async function getAll(storeName){
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  return promisify(tx.objectStore(storeName).getAll());
}

export async function getAllByIndex(storeName, indexName, query){
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  return promisify(tx.objectStore(storeName).index(indexName).getAll(query));
}

export async function getAllByIndexRange(storeName, indexName, range){
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  return promisify(tx.objectStore(storeName).index(indexName).getAll(range));
}

export async function count(storeName){
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  return promisify(tx.objectStore(storeName).count());
}

export async function setSetting(key, value){
  await put(STORES.settings, { key, value, updatedAt: Date.now() });
}

export async function getSetting(key, fallback=null){
  const row = await get(STORES.settings, key);
  return row?.value ?? fallback;
}

export async function exportBackup(){
  const [patients, encounters, prescriptions, docrefs] = await Promise.all([
    getAll(STORES.patients),
    getAll(STORES.encounters),
    getAll(STORES.prescriptions),
    getAll(STORES.docrefs)
  ]);
  const settingsRows = await getAll(STORES.settings);
  const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));

  return {
    schema: 'btx_clinic',
    version: DB_VERSION,
    exportedAt: new Date().toISOString(),
    data: { patients, encounters, prescriptions, docrefs, settings }
  };
}

export async function importBackup(payload){
  if (!payload || payload.schema !== 'btx_clinic' || !payload.data) {
    throw new Error('Backup inválido.');
  }
  const db = await openDB();
  const tx = db.transaction(Object.values(STORES), 'readwrite');
  for (const s of Object.values(STORES)) {
    tx.objectStore(s).clear();
  }

  const { patients=[], encounters=[], prescriptions=[], docrefs=[], settings={} } = payload.data;
  const p = tx.objectStore(STORES.patients);
  const e = tx.objectStore(STORES.encounters);
  const r = tx.objectStore(STORES.prescriptions);
  const d = tx.objectStore(STORES.docrefs);
  const st = tx.objectStore(STORES.settings);

  patients.forEach(x => p.put(x));
  encounters.forEach(x => e.put(x));
  prescriptions.forEach(x => r.put(x));
  docrefs.forEach(x => d.put(x));
  Object.entries(settings).forEach(([key,value]) => st.put({ key, value, updatedAt: Date.now() }));

  await txDone(tx);
}

export { STORES };

// -------- Facade used by app.js --------
export const DB = {
  init: async () => { await openDB(); },

  // Patients
  listPatients: async () => getAll(STORES.patients),
  upsertPatient: async (p) => put(STORES.patients, p),
  deletePatient: async (id) => del(STORES.patients, id),

  // Encounters
  upsertEncounter: async (e) => put(STORES.encounters, e),
  getEncounter: async (id) => get(STORES.encounters, id),
  listEncountersByPatient: async (patientId) => getAllByIndex(STORES.encounters, "by_patientId", patientId),
  listEncountersByDate: async (dateISO) => {
    // dateISO: YYYY-MM-DD
    const start = new Date(dateISO + 'T00:00:00');
    const end = new Date(dateISO + 'T23:59:59.999');
    return getAllByIndexRange(STORES.encounters, "by_date", IDBKeyRange.bound(start.toISOString(), end.toISOString()));
  },

  // Prescriptions
  upsertPrescription: async (r) => put(STORES.prescriptions, r),
  getPrescription: async (id) => get(STORES.prescriptions, id),
  listPrescriptionsByPatient: async (patientId) => getAllByIndex(STORES.prescriptions, "by_patientId", patientId),

  // Doc refs
  addDocRef: async (d) => put(STORES.docrefs, d),
  listDocRefs: async () => getAll(STORES.docrefs),

  // Settings
  setSetting,
  getSetting,

  // Backup
  exportAll: async ({ schemaVersion }={}) => {
    const payload = await exportBackup();
    payload.schemaVersion = schemaVersion || 1;
    return new Blob([JSON.stringify(payload)], { type: 'application/json' });
  },
  importAll: importBackup
};
