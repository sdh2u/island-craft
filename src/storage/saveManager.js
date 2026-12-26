// IndexedDB multi-slot save manager with localStorage fallback and JSON export/import.
// Zero crypto.randomUUID usage so plain HTTP works reliably everywhere.

const DB_NAME = 'island-craft-saves-v1';
const STORE_NAME = 'slots';
const LS_PREFIX = 'island-craft-save:';

export function makeSafeId() {
  return `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
  });
}

export class SaveManager {
  constructor() {
    this.dbPromise = openDB().catch(() => null);
  }

  async listSaves() {
    const db = await this.dbPromise;
    if (db) {
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          const rows = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          resolve(rows);
        };
        req.onerror = () => resolve([]);
      });
    }
    // localStorage fallback
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LS_PREFIX)) {
          out.push(JSON.parse(localStorage.getItem(k)));
        }
      }
    } catch {
      return [];
    }
    return out.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  async loadSave(id) {
    const db = await this.dbPromise;
    if (db) {
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    }
    try {
      const raw = localStorage.getItem(LS_PREFIX + id);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async writeSave(saveObj) {
    const record = { ...saveObj, updatedAt: Date.now() };
    const db = await this.dbPromise;
    if (db) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve(record);
        tx.onerror = () => reject(tx.error);
      });
    }
    localStorage.setItem(LS_PREFIX + record.id, JSON.stringify(record));
    return record;
  }

  async deleteSave(id) {
    const db = await this.dbPromise;
    if (db) {
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    }
    try {
      localStorage.removeItem(LS_PREFIX + id);
      return true;
    } catch {
      return false;
    }
  }

  downloadJSON(saveObj) {
    const blob = new Blob([JSON.stringify(saveObj)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `island-craft-${saveObj.name || saveObj.id}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  parseImportedJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || !parsed.world) {
      throw new Error('无效的存档文件格式');
    }
    return {
      ...parsed,
      id: makeSafeId(),
      name: `${parsed.name || '导入的群岛'}（备份）`,
      updatedAt: Date.now()
    };
  }
}
