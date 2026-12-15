// URL web app Apps Script (Deploy > Web app > URL yang berakhiran /exec).
// Di localhost otomatis memakai server dev (npm run dev).
window.API_URL = location.hostname === 'localhost'
  ? '/api'
  : 'PASTE_APPS_SCRIPT_EXEC_URL_HERE';
