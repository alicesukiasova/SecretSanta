// Loads apps-script/Code.gs in Node with tiny fakes of the Google services,
// so the game can be tested on this computer.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function loadBackend() {
  const store = {};
  const sheetRows = [];
  const ctx = {
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => ({ ...store }),
        getProperty: (k) => (k in store ? store[k] : null),
        setProperty: (k, v) => { store[k] = String(v); },
        setProperties: (o) => { for (const k in o) store[k] = String(o[k]); },
        deleteAllProperties: () => { for (const k in store) delete store[k]; },
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID() },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: () => ({
          appendRow: (r) => sheetRows.push(r),
          getLastRow: () => sheetRows.length + 1,
          deleteRows: () => { sheetRows.length = 0; },
        }),
      }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text) => ({ text, setMimeType() { return this; } }),
    },
    JSON, Math, Date, String,
  };
  vm.createContext(ctx);
  const code = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
  vm.runInContext(code, ctx);
  return {
    call: (req) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(req) } }).text),
    store, sheetRows, ctx,
  };
}

module.exports = { loadBackend };
