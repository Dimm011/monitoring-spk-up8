// Penyimpanan Soft File SPK (PDF) berbasis IndexedDB di browser

const DB_NAME = 'pln_up8_spk_files_db';
const DB_VERSION = 1;
const STORE_NAME = 'spk_pdfs';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'spkId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSpkPdf(spkId, file) {
  const db = await openDb();
  const buffer = await file.arrayBuffer();
  const record = {
    spkId,
    fileName: file.name,
    fileSize: file.size,
    mimeType: file.type || 'application/pdf',
    uploadedAt: new Date().toISOString(),
    data: buffer,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve({
      spkId: record.spkId,
      fileName: record.fileName,
      fileSize: record.fileSize,
      uploadedAt: record.uploadedAt,
    });
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSpkPdf(spkId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(spkId);
    req.onsuccess = () => {
      const rec = req.result;
      if (!rec) return resolve(null);
      const blob = new Blob([rec.data], { type: rec.mimeType || 'application/pdf' });
      resolve({ ...rec, blob });
    };
    req.onerror = () => reject(tx.error);
  });
}

export async function getAllPdfMeta() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const map = {};
      (req.result || []).forEach((rec) => {
        map[rec.spkId] = {
          spkId: rec.spkId,
          fileName: rec.fileName,
          fileSize: rec.fileSize,
          uploadedAt: rec.uploadedAt,
        };
      });
      resolve(map);
    };
    req.onerror = () => reject(tx.error);
  });
}

export async function deleteSpkPdf(spkId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(spkId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function formatFileSize(bytes) {
  if (!bytes) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
