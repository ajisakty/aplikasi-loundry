/**
 * Mock minimal Apps Script (SpreadsheetApp, CacheService, LockService, Utilities,
 * ContentService, HtmlService, DriveApp) untuk menjalankan api/*.js di Node.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

class Sheet {
  constructor(name) { this.name = name; this.data = []; }
  getName() { return this.name; }
  getDataRange() { return { getValues: () => (this.data.length ? this.data.map(r => r.slice()) : [['']]) }; }
  getLastRow() { return this.data.length; }
  getMaxRows() { return 1000; }
  appendRow(r) { this.data.push(r.slice()); return this; }
  setFrozenRows() { return this; }
  getRange(row, col, nr = 1, nc = 1) {
    const self = this;
    const range = {
      setValues(vals) {
        for (let i = 0; i < nr; i++) {
          while (self.data.length < row + i) self.data.push([]);
          for (let j = 0; j < nc; j++) self.data[row - 1 + i][col - 1 + j] = vals[i][j];
        }
        return range;
      },
      getValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (self.data[row - 1 + i] || [])[col - 1 + j] ?? '')); },
      setNumberFormat() { return range; },
      setFontWeight() { return range; }
    };
    return range;
  }
}

function makeGlobals() {
  const sheets = {};
  const cache = new Map();
  const files = [];
  const ss = {
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = new Sheet(n)),
    getSheets: () => Object.values(sheets)
  };
  const fmtParts = (d, tz) => new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d).reduce((a, x) => (a[x.type] = x.value, a), {});
  return {
    __sheets: sheets, __cache: cache, __files: files,
    console,
    SpreadsheetApp: { getActive: () => ss, getActiveSpreadsheet: () => ss },
    CacheService: { getScriptCache: () => ({
      get: k => (cache.has(k) ? cache.get(k) : null),
      put: (k, v) => cache.set(k, String(v)),
      remove: k => cache.delete(k)
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => Array.from(crypto.createHash(alg).update(s, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d, tz, p) => {
        const x = fmtParts(new Date(d), tz);
        return p.replace('yyyy', x.year).replace('MM', x.month).replace('dd', x.day).replace('HH', x.hour).replace('mm', x.minute);
      }
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: s => ({ content: s, setMimeType() { return this; }, getContent() { return this.content; } })
    },
    HtmlService: {
      createTemplateFromFile: name => {
        const tpl = { evaluate() {
          const html = `<html data-template="${name}">${JSON.stringify(tpl.data || null)}</html>`;
          return { getContent: () => html, getAs: () => ({ setName() { return this; }, html }) };
        } };
        return tpl;
      }
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'A' }, Permission: { VIEW: 'V' },
      getRootFolder: () => folder(), getFolderById: () => folder()
    }
  };
  function folder() {
    return {
      getFoldersByName: () => ({ hasNext: () => false }),
      createFolder: () => folder(),
      createFile: blob => { const f = { id: 'f' + files.length, setSharing() {}, getUrl: () => 'https://drive.example/' + f.id, blob }; files.push(f); return f; }
    };
  }
}

/** Muat semua api/*.js ke satu konteks (seperti global scope Apps Script). */
function loadGas() {
  const ctx = vm.createContext(makeGlobals());
  const dir = path.join(__dirname, '..', 'api');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}

/** Panggil doPost seperti fetch dari frontend. */
function post(ctx, action, payload, token) {
  const out = ctx.doPost({ postData: { contents: JSON.stringify({ action, token, payload }) } });
  return JSON.parse(out.getContent());
}

/** Setup + login owner, kembalikan {ctx, token}. */
function bootOwner() {
  const ctx = loadGas();
  ctx.setup();
  const r = post(ctx, 'login', { username: 'owner', password: 'owner123' });
  if (!r.ok) throw new Error(r.error);
  return { ctx, token: r.data.token, user: r.data.user };
}

module.exports = { loadGas, post, bootOwner };
