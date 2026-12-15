// URL web app Apps Script (Deploy > Web app > URL yang berakhiran /exec).
// Di localhost otomatis memakai server dev (npm run dev).
window.API_URL = location.hostname === 'localhost'
  ? '/api'
  : 'https://script.google.com/macros/s/AKfycbwJdAhutjGdxzc0yB4l7Yso3q0ockIX2f9VvRq0rTbHJccmdk04WucmISuASaSSnY54yg/exec';
