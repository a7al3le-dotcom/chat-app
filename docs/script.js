import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, push, set, get, remove, onValue, onDisconnect, onChildAdded, onChildRemoved, query, limitToLast, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { forceWebSockets } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

forceWebSockets();

// الاتصال بـ Firebase بدل خادم Socket.io
const app = initializeApp({
  apiKey: 'AIzaSyAFjqlvsjHaaLnWsX40KUx2CKCgSZfvQ3g',
  authDomain: 'my-new-chat-app-532c4.firebaseapp.com',
  databaseURL: 'https://my-new-chat-app-532c4-default-rtdb.firebaseio.com',
  projectId: 'my-new-chat-app-532c4',
  appId: '1:621626717073:web:c0ce047d95e9279dcea030'
});
const db = getDatabase(app);
const messagesRef = ref(db, 'messages');

// بحث يوتيوب عبر وسيط يحفظ المفتاح عنده: GET ?q= ← {items:[{thumbnail,title,channel,duration,url}]}
const YT_SEARCH_URL = 'https://chat-yt-search.a7-al3le.workers.dev/';

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

// ---------- إعدادات محفوظة على الجهاز ----------
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const safeColor = (v) => (typeof v === 'string' && COLOR_RE.test(v) ? v : '');
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem('prefs') || '{}') || {}; } catch { prefs = {}; }
function savePrefs() { try { localStorage.setItem('prefs', JSON.stringify(prefs)); } catch { /* التخزين معطل */ } }
const myStyle = () => {
  const s = {};
  ['c', 'b', 't'].forEach((k) => { if (safeColor(prefs[k])) s[k] = prefs[k].toLowerCase(); });
  return s;
};
function applyZoom() {
  const z = ['1', '1.2', '1.1', '1.05', '0.95', '0.9'].includes(prefs.zoom) ? prefs.zoom : '1';
  document.body.style.setProperty('--z', z);
  $('zoom').value = z;
}
applyZoom();

// الدولة من المنطقة الزمنية للجهاز فقط، بلا أي خدمة خارجية
const TZ_CC = {
  'Africa/Tripoli': 'ly', 'Asia/Riyadh': 'sa', 'Asia/Kuwait': 'kw', 'Asia/Baghdad': 'iq', 'Asia/Amman': 'jo',
  'Asia/Dubai': 'ae', 'Asia/Qatar': 'qa', 'Asia/Bahrain': 'bh', 'Asia/Muscat': 'om', 'Asia/Aden': 'ye',
  'Africa/Cairo': 'eg', 'Africa/Tunis': 'tn', 'Africa/Algiers': 'dz', 'Africa/Casablanca': 'ma', 'Africa/El_Aaiun': 'ma',
  'Africa/Khartoum': 'sd', 'Asia/Damascus': 'sy', 'Asia/Beirut': 'lb', 'Asia/Gaza': 'ps', 'Asia/Hebron': 'ps',
  'Africa/Nouakchott': 'mr', 'Africa/Djibouti': 'dj', 'Africa/Mogadishu': 'so', 'Indian/Comoro': 'km'
};
const FLAGS = new Set(Object.values(TZ_CC));
let myCC = '';
try { myCC = TZ_CC[Intl.DateTimeFormat().resolvedOptions().timeZone] || ''; } catch { myCC = ''; }

let username = '';
const times = []; // لتحديث الوقت المعروض

// الوقت المختصر: 0د، 5د، 2س، 3ي
function relTime(ts) {
  const m = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (m < 60) return m + 'د';
  const h = Math.floor(m / 60); if (h < 24) return h + 'س';
  return Math.floor(h / 24) + 'ي';
}
setInterval(() => times.forEach(({ el: node, ts }) => { if (node.isConnected) node.textContent = relTime(ts); }), 15000);

// ---------- يوتيوب: المعرّف من رابط موثوق فقط ----------
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
function ytFromUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (!YT_HOSTS.has(u.hostname.toLowerCase())) return null;
  const parts = u.pathname.split('/').filter(Boolean);
  let id = null;
  if (u.hostname.toLowerCase().endsWith('youtu.be')) id = parts[0];
  else if (parts[0] === 'watch') id = u.searchParams.get('v');
  else if (['embed', 'shorts', 'live', 'v'].includes(parts[0])) id = parts[1];
  return id && YT_ID.test(id) ? id : null;
}
// أول رابط يوتيوب في النص، ومعه نص الرابط نفسه
function ytInText(text) {
  for (const m of String(text).matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const id = ytFromUrl(m[0]);
    if (id) return { id, url: m[0] };
  }
  return null;
}
const ytThumb = (id) => `https://img.youtube.com/vi/${id}/0.jpg`;
// مقطع واحد يعمل في كل مرة: فتح آخر يعيد السابق زرًا، كالأصل
let ytPlaying = null;
function ytCard(id) {
  const button = el('button', 'ytb fa fa-youtube');
  button.type = 'button';
  button.setAttribute('aria-label', 'تشغيل المقطع');
  const img = el('img');
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.src = ytThumb(id);
  button.appendChild(img);
  button.addEventListener('click', () => {
    if (ytPlaying && ytPlaying.frame.isConnected) ytPlaying.frame.replaceWith(ytPlaying.button);
    // مشغل يوتيوب الرسمي كما في الأصل: youtube.com/embed/ID بلا أي معاملات
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube.com/embed/${id}`;
    frame.allow = 'encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.title = 'YouTube';
    button.replaceWith(frame);
    ytPlaying = { frame, button };
  });
  return button;
}

// صورة مشاركة: data URL صغيرة بصيغة صورة فقط
const IMG_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
const IMG_MAX = 60000;
const safeImage = (v) => (typeof v === 'string' && v.length <= IMG_MAX && IMG_RE.test(v) ? v : '');

// ---------- صف رسالة واحد: الغرف والحائط والخاص والتعليقات ----------
function addRow(box, msg, key, opts = {}) {
  if (!msg || typeof msg !== 'object') return null;
  const row = el('div', 'msg');
  if (key) row.dataset.key = key;
  row.dataset.uid = String(msg.uid || '');
  row.dataset.name = String(msg.user || '');
  row.hidden = isIgnored(row.dataset);
  row.appendChild(el('div', 'pic'));
  const body = el('div', 'body');
  const head = el('div', 'head');
  const hl = el('div', 'hl');
  const hr = el('div', 'hr');
  hr.appendChild(el('span', 'hs'));
  const user = el('div', 'user', String(msg.user || ''));
  if (safeColor(msg.c)) user.style.color = msg.c;
  if (safeColor(msg.b)) user.style.backgroundColor = msg.b;
  hl.appendChild(user);
  head.append(hl, hr);
  const ts = Number(msg.timestamp);
  if (ts) { const t = el('span', 'time', relTime(ts)); hr.appendChild(t); times.push({ el: t, ts }); }
  const text = el('div', 'text');
  if (safeColor(msg.t)) text.style.color = msg.t;
  const raw = String(msg.text || '');
  const yt = opts.youtube ? ytInText(raw) : null;
  const rest = yt ? raw.replace(yt.url, '').trim() : raw;
  if (rest) text.appendChild(document.createTextNode(rest));
  if (yt) text.appendChild(ytCard(yt.id));
  const shot = safeImage(msg.img);
  if (shot) {
    // قالب الأصل للصور: عرض حتى 100% وارتفاع حتى 160
    const img = el('img', 'shot');
    img.alt = '';
    img.decoding = 'async';
    img.src = shot;
    text.appendChild(img);
  }
  if (opts.acts) text.appendChild(opts.acts(key, row));
  body.append(head, text);
  row.appendChild(body);
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  box.appendChild(row);
  if (atBottom || opts.forceScroll) box.scrollTop = box.scrollHeight;
  return row;
}
function removeRow(box, key) {
  [...box.children].forEach((row) => { if (row.dataset.key === key) row.remove(); });
}

// ---------- دخول مجهول عند فتح الصفحة: قائمة المتصلين قبل الدخول ----------
let myUid = null;
let resolveSignedIn;
const signedIn = new Promise((resolve) => { resolveSignedIn = resolve; });
// القواعد الجديدة: قراءة roomlist لا تنجح إلا بعد نشرها
let v2 = false;
// ميزات القواعد الأحدث (الصور، التنبيه، الإعجاب بالعضو): قراءة caps لا تنجح إلا بعد نشرها
let v3 = false;
let resolveProbe;
const probed = new Promise((resolve) => { resolveProbe = resolve; });
setTimeout(() => resolveProbe(), 8000);

let online = {};
let userRooms = [];

(async () => {
  try {
    const { user } = await signInAnonymously(getAuth(app));
    myUid = user.uid;
    resolveSignedIn();
    get(ref(db, 'caps')).then(() => { v3 = true; showV3(); }, () => { v3 = false; });
  } catch (err) {
    console.error(err);
    $('loginstat').textContent = 'غير متصل';
    $('loginstat').classList.add('off');
    return;
  }
  onValue(ref(db, '.info/connected'), (snap) => {
    $('loginstat').textContent = snap.val() ? 'متصل' : 'غير متصل';
    $('loginstat').classList.toggle('off', !snap.val());
  });
  onValue(ref(db, 'roomlist'), (snap) => {
    v2 = true;
    resolveProbe();
    userRooms = [];
    snap.forEach((child) => {
      const r = child.val();
      if (r && typeof r.title === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(child.key)) userRooms.push({ id: child.key, ...r });
    });
    userRooms.sort((a, b) => (Number(a.created) || 0) - (Number(b.created) || 0));
    showV2();
    drawRooms();
    drawUsers();
    drawPeers();
  }, () => { v2 = false; resolveProbe(); });
  onValue(ref(db, 'online'), (snap) => {
    online = snap.val() || {};
    drawUsers();
    drawRooms();
    drawPeers();
  }, (err) => console.error(err));
})();

// ما يحتاج القواعد الأحدث يظهر بعد نشرها فقط، وإلا يبقى مخفيًا
function showV3() {
  document.body.classList.toggle('v3', v3);
  document.querySelectorAll('.share').forEach((b) => { b.hidden = !v3; });
  $('pfAlert').hidden = !v3;
  $('pfLike').hidden = !v3;
  if (v3 && myUid && username) startAlerts();
}

// ما يحتاج القواعد الجديدة يظهر بعد نشرها فقط
function showV2() {
  $('newRoom').hidden = !v2;
  document.querySelectorAll('.acts').forEach((a) => { a.hidden = !v2; });
}

// ---------- شاشة الدخول ----------
$('refresh').addEventListener('click', () => location.reload());
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('username').value.replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!name || username) return;
  username = name;
  // كالأصل بعد الدخول: بلا تكبير بالأصابع، عرض 400 على الجوال (وعرض النافذة من 600 فأكثر)،
  // والكيبورد يقلّص الصفحة فيبقى صندوق الكتابة ظاهرًا
  document.querySelector('meta[name=viewport]').content =
    `user-scalable=0, width=${innerWidth >= 600 ? innerWidth : 400}, interactive-widget=resizes-content`;
  document.body.classList.remove('login-page');
  $('chat-room').style.display = 'flex';
  openRoom('general');
  await signedIn;
  await probed;
  startPresence();
  startWall();
  startPrivate();
  if (v3) startAlerts();
});

// ---------- المتصلون ----------
let myPresence = null;
const isIdle = () => document.visibilityState === 'hidden';
function presenceData() {
  const data = { name: username };
  if (!v2) return data;
  Object.assign(data, myStyle());
  const m = String(prefs.m || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (m) data.m = m;
  if (myCC) data.cc = myCC;
  data.s = isIdle() ? 3 : 0;
  data.room = room;
  return data;
}
function writePresence() {
  if (myPresence) set(myPresence, presenceData()).catch(console.error);
}
function startPresence() {
  myPresence = ref(db, `online/${myUid}`);
  onValue(ref(db, '.info/connected'), async (snap) => {
    if (!snap.val()) return;
    try {
      await onDisconnect(myPresence).remove();
      await set(myPresence, presenceData());
    } catch (err) {
      console.error(err);
    }
  });
  document.addEventListener('visibilitychange', () => { if (v2) writePresence(); });
}

// صف شخص في المتواجدين والخاص وشاشة الدخول
// رقم غرفة الشخص كما في قائمة الغرف (#01)
function roomNo(u) {
  const i = allRooms().findIndex((r) => r.id === (u.room || 'general'));
  return i < 0 ? '' : '#' + String(i + 1).padStart(2, '0');
}
let countryNames = null;
try { countryNames = new Intl.DisplayNames(['ar'], { type: 'region' }); } catch { countryNames = null; }
function countryName(cc) {
  if (!countryNames || typeof cc !== 'string' || !FLAGS.has(cc)) return '';
  try { return countryNames.of(cc.toUpperCase()) || ''; } catch { return ''; }
}
function userRow(uid, u, onClick, { flag = true, hash = false } = {}) {
  // نفس بناء صف الأصل: di1 (الحالة، الصورة، di2: الاسم والرسالة) ثم di3 (العلم ورقم الغرفة)
  const row = el(onClick ? 'button' : 'div', 'urow');
  if (onClick) { row.type = 'button'; row.addEventListener('click', onClick); }
  const di1 = el('span', 'di1');
  const stat = el('span', 'ustat');
  if (Number(u.s) === 3) stat.classList.add('idle');
  const di2 = el('span', 'di2');
  const line = el('span', 'uline');
  const holder = el('span', 'uname');
  const name = el('span', '', String(u.name || ''));
  if (safeColor(u.c)) name.style.color = u.c;
  if (safeColor(u.b)) name.style.backgroundColor = u.b;
  holder.appendChild(name);
  line.appendChild(holder);
  const msg = el('span', 'umsg', typeof u.m === 'string' ? u.m.slice(0, 100) : '');
  di2.append(line, msg);
  di1.append(stat, el('span', 'pic'), di2);
  const di3 = el('span', 'di3');
  if (flag) {
    const img = el('img', 'flag');
    img.alt = '';
    img.src = `flags/${typeof u.cc === 'string' && FLAGS.has(u.cc) ? u.cc : '--'}.png`;
    di3.appendChild(img);
  }
  if (hash) di3.appendChild(el('span', 'uhash', roomNo(u)));
  row.append(di1, di3);
  return row;
}

function drawUsers() {
  const entries = Object.entries(online).filter(([, u]) => u && typeof u.name === 'string');
  $('count').textContent = entries.length;
  $('lcount').textContent = entries.length;
  $('lonline').replaceChildren(...entries.map(([uid, u]) => userRow(uid, u, null)));
  // الضغط على اسم يفتح محادثة خاصة
  $('users').replaceChildren(...entries.map(([uid, u]) => userRow(uid, u, () => {
    if (uid === myUid) return;
    openProfile(uid, u);
  }, { hash: true })));
  filterList('users');
}

// ---------- بطاقة العضو ----------
// التجاهل على هذا الجهاز حتى إغلاق الصفحة: uid ثم الاسم (رسائل العامة بلا uid)
const ignored = new Map();
function isIgnored({ uid, name }) {
  return uid ? ignored.has(uid) : [...ignored.values()].includes(name);
}
let profileUid = null;
let profileName = '';
let profileRoom = null;
function openProfile(uid, u) {
  profileUid = uid;
  profileName = String(u.name || '');
  const name = $('pfName');
  name.textContent = profileName;
  $('pfFlag').src = `flags/${typeof u.cc === 'string' && FLAGS.has(u.cc) ? u.cc : '--'}.png`;
  $('pfCountry').textContent = countryName(u.cc);
  const at = allRooms().find((r) => r.id === (u.room || 'general'));
  profileRoom = at || null;
  $('pfRoom').hidden = !at;
  // كالأصل: اسم الغرفة وعدد من فيها «العامة ( 2 )»
  $('pfRoomName').textContent = at ? `${String(at.title).slice(0, 40)} ( ${roomCount(at.id)} )` : '';
  $('pfMsg').textContent = typeof u.m === 'string' ? u.m.slice(0, 100) : '';
  $('pfIgnore').textContent = ignored.has(uid) ? 'إلغاء التجاهل' : 'تجاهل';
  watchProfileLikes(uid);
  $('profile').showModal();
}
$('profile').addEventListener('click', (e) => {
  // الضغط على الخلفية أو زر الإغلاق
  if (e.target === $('profile') || e.target.classList.contains('mdlg') || e.target.closest('.mclose')) $('profile').close();
});
$('pfPrivate').addEventListener('click', () => {
  $('profile').close();
  openPeer(profileUid, profileName);
});
// زر الغرفة في البطاقة ينقل إليها كقائمة الغرف
$('pfRoom').addEventListener('click', () => {
  if (!profileRoom) return;
  $('profile').close();
  joinRoom(profileRoom);
});
// الإعجاب بالعضو: مرة واحدة لكل زائر، والعدد كالأصل 56,988 أو 10.0M
let stopProfileLikes = null;
let profileLikes = {};
const likeCount = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n.toLocaleString('en-US'));
function watchProfileLikes(uid) {
  if (stopProfileLikes) stopProfileLikes();
  stopProfileLikes = null;
  profileLikes = {};
  $('pfLike').textContent = '0';
  if (!v3) return;
  stopProfileLikes = onValue(ref(db, `likes/${uid}`), (snap) => {
    profileLikes = snap.val() || {};
    $('pfLike').textContent = likeCount(Object.keys(profileLikes).length);
    $('pfLike').setAttribute('aria-pressed', String(Boolean(myUid && profileLikes[myUid])));
  }, (err) => console.error(err));
}
$('profile').addEventListener('close', () => { if (stopProfileLikes) stopProfileLikes(); stopProfileLikes = null; });
$('pfLike').addEventListener('click', () => {
  if (!v3 || !myUid || !profileUid || profileUid === myUid || profileLikes[myUid]) return;
  set(ref(db, `likes/${profileUid}/${myUid}`), true).catch(console.error);
});
// التنبيه: يصل للعضو نافذة صغيرة ثم يُحذف من صندوقه
const alertSent = new Map();
$('pfAlert').addEventListener('click', () => {
  if (!v3 || !myUid || !profileUid || profileUid === myUid || !username) return;
  const last = alertSent.get(profileUid) || 0;
  if (Date.now() - last < 10000) return;
  alertSent.set(profileUid, Date.now());
  push(ref(db, `alerts/${profileUid}`), { uid: myUid, user: username, timestamp: serverTimestamp() })
    .then(() => $('profile').close())
    .catch((err) => { console.error(err); alertSent.delete(profileUid); alert('لم يُرسل التنبيه'); });
});
let alertsOn = false;
function startAlerts() {
  if (alertsOn || !myUid) return;
  alertsOn = true;
  onChildAdded(ref(db, `alerts/${myUid}`), (snap) => {
    const a = snap.val();
    remove(snap.ref).catch(console.error);
    if (!a || typeof a !== 'object' || prefs.noAlerts || isIgnored({ uid: a.uid, name: a.user })) return;
    const box = $('alertBox');
    box.querySelector('.abody').textContent = `${String(a.user || '').slice(0, 20)} أرسل لك تنبيهًا`;
    box.hidden = false;
  }, (err) => console.error(err));
}
$('alertBox').querySelector('.mclose').addEventListener('click', () => { $('alertBox').hidden = true; });
$('pfIgnore').addEventListener('click', () => {
  if (ignored.has(profileUid)) ignored.delete(profileUid);
  else ignored.set(profileUid, profileName);
  document.querySelectorAll('.msg[data-name]').forEach((row) => { row.hidden = isIgnored(row.dataset); });
  $('profile').close();
});

// ---------- الغرف ----------
const BUILTIN = [
  { id: 'general', title: 'العامة', about: '', max: 40 },
  { id: 'sport', title: 'رياضة', about: '', max: 40 },
  { id: 'libya', title: 'ليبيا', about: '', max: 40 }
];
let room = 'general';
let roomRef = messagesRef;
let stopRoom = [];
const allRooms = () => [...BUILTIN, ...userRooms];
const roomCount = (id) => Object.values(online).filter((u) => u && (u.room || 'general') === id).length;

async function openRoom(id) {
  stopRoom.forEach((stop) => stop());
  stopRoom = [];
  room = id;
  roomRef = id === 'general' ? messagesRef : ref(db, `rooms/${id}`);
  const box = $('messages');
  box.replaceChildren();
  if (id !== 'general') await signedIn;
  // تغيرت الغرفة أثناء الانتظار
  if (room !== id || stopRoom.length) return;
  const q = query(roomRef, limitToLast(100));
  stopRoom = [
    onChildAdded(q, (snap) => addRow(box, snap.val(), snap.key), (err) => {
      console.error(err);
      alert('تعذر تحميل الرسائل');
    }),
    onChildRemoved(q, (snap) => removeRow(box, snap.key))
  ];
  if (v2) writePresence();
  drawRooms();
}

function joinRoom(r) {
  const max = Math.min(1000, Math.max(2, Number(r.max) || 40));
  if (r.id !== room && roomCount(r.id) >= max) { alert('الغرفة ممتلئة'); return false; }
  if (r.id !== room) openRoom(r.id);
  return true;
}

function drawRooms() {
  const list = $('rooms');
  // كالأصل: عنوان الزر «غرف الدردشه: العدد» وتنسخه اللوحة عند فتحها
  $('roomsNav').title = `غرف الدردشه: ${allRooms().length}`;
  list.replaceChildren(...allRooms().map((r, i) => {
    const max = Math.min(1000, Math.max(2, Number(r.max) || 40));
    const count = roomCount(r.id);
    const button = el('button', 'room');
    button.type = 'button';
    const thumb = el('span', 'thumb');
    thumb.appendChild(el('span', 'hash', '#' + String(i + 1).padStart(2, '0')));
    const info = el('span', 'info');
    const line = el('span', 'line');
    const name = el('span', 'rname', String(r.title).slice(0, 40));
    if (safeColor(r.color)) name.style.color = r.color;
    line.append(el('span', 'st'), name, el('span', 'uc', `${count}/${max}`));
    info.append(line, el('span', 'about', typeof r.about === 'string' ? r.about.slice(0, 100) : ''));
    button.append(thumb, info);
    button.setAttribute('aria-current', String(r.id === room));
    button.addEventListener('click', () => {
      if (joinRoom(r)) $('roomsPanel').close();
    });
    return button;
  }));
  filterList('rooms');
}
drawRooms();

// إنشاء غرفة (بعد نشر القواعد)
const roomMaker = $('roomMaker');
$('newRoom').addEventListener('click', () => {
  // لا يُمسح ما كُتب سابقًا؛ يُفرَّغ بعد الإنشاء فقط
  const sw = roomMaker.querySelector('.swatch');
  if (!sw.dataset.value) setSwatch(sw, '#000000');
  roomMaker.showModal();
});
$('roomForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = $('rTitle').value.replace(/\s+/g, ' ').trim().slice(0, 40);
  const about = $('rAbout').value.replace(/\s+/g, ' ').trim().slice(0, 100);
  const max = Math.round(Number($('rMax').value) || 40);
  if (!title || !v2 || !myUid) return;
  if (max < 2 || max > 1000) { alert('حجم الغرفه من 2 إلى 1000'); return; }
  const r = { uid: myUid, title, max, created: serverTimestamp() };
  if (about) r.about = about;
  const color = safeColor(roomMaker.querySelector('.swatch').dataset.value);
  if (color) r.color = color.toLowerCase();
  const key = push(ref(db, 'roomlist')).key;
  set(ref(db, `roomlist/${key}`), r).then(() => {
    $('roomForm').reset();
    setSwatch(roomMaker.querySelector('.swatch'), '#000000');
    roomMaker.close();
    $('roomsPanel').close();
    openRoom(key);
  }).catch((err) => {
    console.error(err);
    alert('لم تُنشأ الغرفة');
  });
});

// كالأصل: إذا قصُر الارتفاع (ظهور الكيبورد) تنزل الرسائل إلى آخرها
if (window.visualViewport) {
  let lastHeight = visualViewport.height;
  visualViewport.addEventListener('resize', () => {
    const h = visualViewport.height;
    if (h >= lastHeight) { lastHeight = h; return; }
    lastHeight = h;
    requestAnimationFrame(() => { const box = $('messages'); box.scrollTop = box.scrollHeight; });
  });
}

// ---------- إرسال رسالة الغرفة ----------
function sendMessage() {
  const input = $('message');
  const text = input.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000);
  if (!text || !username) return;
  // messages مفتوحة للكتابة فتقبل الألوان دائمًا، والغرف الأخرى بعد نشر القواعد
  const post = { user: username, text, timestamp: serverTimestamp() };
  if (room === 'general' || v2) Object.assign(post, myStyle());
  if (room !== 'general') {
    if (!myUid) return;
    post.uid = myUid;
  }
  input.value = '';
  push(roomRef, post).catch((err) => {
    console.error(err);
    input.value = text;
    alert('لم تُرسل الرسالة');
  });
}
$('send').addEventListener('click', () => { hidePopups(); sendMessage(); });

// Enter يرسل دائمًا، بلا أسطر جديدة
document.querySelectorAll('textarea[enterkeyhint=send]').forEach((box) => {
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (box.form) box.form.requestSubmit();
      else sendMessage();
    }
  });
});
['newName', 'statusLine'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); }));

// زر الخروج: يعيد إلى شاشة الدخول ويقطع الاتصال
async function leave() {
  try { if (myPresence) await remove(myPresence); } catch { /* يُحذف عند الانقطاع */ }
  location.reload();
}
$('leave').addEventListener('click', leave);
$('logout').addEventListener('click', leave);

// ---------- النوافذ الصغيرة: الإيموجي والألوان ----------
const EMOJIS = ('😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤑 🤗 🤭 🤔 🤐 😐 😶 😏 😒 🙄 😬 ' +
  '😌 😔 😪 😴 😷 🤒 🥵 🥶 😵 🤯 🥳 😎 🤓 😕 🙁 😮 😲 😳 🥺 😢 😭 😱 😞 😩 😤 😡 🤬 💀 💩 👻 ' +
  '❤️ 🧡 💛 💚 💙 💜 🖤 💔 💕 💯 🔥 ✨ 🌹 🌷 🎉 🎁 👍 👎 👌 ✌️ 🤝 👏 🙌 🙏 💪 👋 ☕ ⚽').split(' ');
const emojis = $('emojis');
const palette = $('palette');
let emojiTarget = null;
let swatchTarget = null;

function hidePopups() { emojis.hidden = true; palette.hidden = true; }
// النافذة تبدأ من زاوية الزر وتبقى داخل الشاشة
function place(popup, x, y) {
  popup.hidden = false;
  const w = popup.offsetWidth; const h = popup.offsetHeight;
  popup.style.left = Math.max(0, Math.min(x, innerWidth - w)) + 'px';
  popup.style.top = Math.max(0, Math.min(y, innerHeight - h)) + 'px';
}

// حاوية داخلية بعرض 300 كالأصل
const emoInner = el('div', 'einner');
emojis.appendChild(emoInner);
EMOJIS.forEach((emoji) => {
  const button = el('button');
  button.appendChild(el('span', '', emoji));
  button.type = 'button';
  button.addEventListener('click', () => {
    const box = emojiTarget;
    if (!box) return;
    // يُدرج عند موضع المؤشر دون تجاوز حد الطول
    const { selectionStart, selectionEnd, value } = box;
    if (value.length - (selectionEnd - selectionStart) + emoji.length > box.maxLength) return;
    box.setRangeText(emoji, selectionStart, selectionEnd, 'end');
  });
  emoInner.appendChild(button);
});
document.querySelectorAll('.emobtn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = $(btn.dataset.target);
    if (!emojis.hidden && emojiTarget === target) { hidePopups(); return; }
    hidePopups();
    emojiTarget = target;
    const r = btn.getBoundingClientRect();
    // كالأصل: أسفل النافذة عند أعلى الزر تقريبًا
    place(emojis, r.left, r.top - 307.3);
  });
});

// لوحة الألوان: 40×40 لكل لون
const levels = [0x3e, 0x8e, 0xde];
const COLORS = [];
levels.forEach((r) => levels.forEach((g) => levels.forEach((b) => {
  [0, 15, 30, 45, 60, 70].forEach((d) => {
    COLORS.push('#' + [r, g, b].map((v) => Math.max(0, v - d).toString(16).padStart(2, '0')).join(''));
  });
})));
COLORS.push('#ffffff', '#cccccc', '#999999', '#666666', '#333333', '#000000');
const cells = palette.querySelector('.cells');
const none = el('button', 'none');
none.type = 'button';
none.title = 'بدون';
none.dataset.value = '';
cells.appendChild(none);
COLORS.forEach((c) => {
  const cell = el('button');
  cell.type = 'button';
  cell.style.backgroundColor = c;
  cell.dataset.value = c;
  cells.appendChild(cell);
});
cells.addEventListener('click', (e) => {
  const cell = e.target.closest('button');
  if (!cell || !swatchTarget) return;
  setSwatch(swatchTarget, cell.dataset.value);
  hidePopups();
});
function setSwatch(swatch, value) {
  const v = safeColor(value);
  swatch.dataset.value = v;
  swatch.style.backgroundColor = v || 'transparent';
}
document.querySelectorAll('.swatch').forEach((swatch) => {
  swatch.addEventListener('click', () => {
    hidePopups();
    // داخل نافذة modal تبقى بقية الصفحة معطلة، فتُنقل اللوحة إليها
    const host = swatch.closest('dialog');
    (host && host.matches(':modal') ? host : document.body).appendChild(palette);
    swatchTarget = swatch;
    none.hidden = swatch.dataset.key !== 'b';
    const r = swatch.getBoundingClientRect();
    place(palette, r.left - 260, r.top);
  });
});
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.popup, .emobtn, .swatch')) return;
  hidePopups();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hidePopups(); });

// ---------- اللوحات: واحدة مفتوحة في كل مرة، والضغط على زرها ثانيةً يغلقها ----------
function showPanel(id) {
  document.querySelectorAll('.panel[open]').forEach((p) => { if (p.id !== id) p.close(''); });
  const panel = $(id);
  if (panel.open) return;
  if (id === 'settingsPanel') fillSettings();
  const navButton = document.querySelector(`#nav button[data-panel=${id}]`);
  if (navButton && navButton.title) panel.querySelector('.title').textContent = navButton.title;
  // كالأصل: فتح المتواجدين أو الغرف يمسح البحث
  if (id === 'usersPanel' || id === 'roomsPanel') {
    document.querySelectorAll('.search').forEach((input) => { input.value = ''; filterList(input.dataset.list); });
  }
  panel.show();
  if (id === 'settingsPanel') startPing();
  if (id === 'privatePanel') drawPeers();
  if (id === 'wallPanel') { wallUnread = 0; showWallCount(); }
  const list = panel.querySelector('.list:not([hidden])');
  if (id === 'wallPanel') list.scrollTop = list.scrollHeight;
}
document.querySelectorAll('#nav button').forEach((button) => {
  button.addEventListener('click', () => {
    const panel = $(button.dataset.panel);
    if (panel.open) panel.close('');
    else showPanel(button.dataset.panel);
  });
});
document.querySelectorAll('.panel .close').forEach((button) => {
  button.addEventListener('click', () => button.closest('.panel').close(''));
});
document.querySelectorAll('dialog.modal .mclose').forEach((button) => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.querySelectorAll('.panel[open], #replyBox[open]').forEach((p) => p.close(''));
});
// الضغط خارج النوافذ، كالأصل: منطقة الرسائل تغلق اللوحة الجانبية (لا الكتابة ولا الشريط السفلي)
$('messages').addEventListener('click', () => document.querySelectorAll('.panel[open]').forEach((p) => p.close('')));
// التعليقات تُغلق بأي ضغطة خارجها، وإنشاء الغرفة بالضغط على الخلفية
document.addEventListener('pointerdown', (e) => {
  if ($('replyBox').open && !e.target.closest('#replyBox .mcontent, .popup')) $('replyBox').close();
});
$('roomMaker').addEventListener('click', (e) => {
  // الضغط خارج المحتوى (على الغلاف) يغلق كالأصل
  if (!e.target.closest('.mcontent')) $('roomMaker').close();
});

// البحث في المتواجدين والغرف (رقم الغرفة #06 أيضًا)
function filterList(id) {
  const word = document.querySelector(`.search[data-list=${id}]`).value.trim().toLowerCase();
  [...$(id).children].forEach((row) => {
    row.hidden = !row.textContent.toLowerCase().includes(word);
  });
}
document.querySelectorAll('.search').forEach((input) => {
  input.addEventListener('input', () => filterList(input.dataset.list));
  // البحث سطر واحد: Enter لا يضيف سطرًا
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
});

// ---------- الإعدادات ----------
const newName = $('newName');
const statusLine = $('statusLine');
function fillSettings() {
  newName.value = username;
  statusLine.value = prefs.m || '';
  document.querySelectorAll('.settings .swatch').forEach((s) => setSwatch(s, prefs[s.dataset.key]));
  drawToggles();
}
function drawToggles() {
  document.querySelectorAll('.toggle').forEach((t) => {
    const off = Boolean(prefs[t.dataset.opt]);
    t.querySelector('b').textContent = off ? t.dataset.off : t.dataset.on;
    t.setAttribute('aria-pressed', String(off));
  });
}
$('saveSettings').addEventListener('click', () => {
  document.querySelectorAll('.settings .swatch').forEach((s) => { prefs[s.dataset.key] = safeColor(s.dataset.value); });
  prefs.m = statusLine.value.replace(/\s+/g, ' ').trim().slice(0, 100);
  savePrefs();
  const name = newName.value.replace(/\s+/g, ' ').trim().slice(0, 20);
  if (name) username = name;
  newName.value = username;
  writePresence();
  $('settingsPanel').close('');
});
// سرعة الاتصال: زمن طلب حقيقي للخادم، منعّم كالأصل (0.6 قديم + 0.4 جديد) وبألوانه
let smoothPing = 0;
let pingTimer = 0;
async function measurePing() {
  if (!myUid) return;
  const t0 = performance.now();
  // مسار مقروء بلا مستمع عليه، فيذهب الطلب إلى الخادم فعلًا ولا يُرد من الذاكرة
  try { await get(ref(db, 'wallReplies/-ping')); } catch { return; }
  const ms = performance.now() - t0;
  smoothPing = smoothPing ? smoothPing * 0.6 + ms * 0.4 : ms;
  const v = Math.round(smoothPing);
  const ping = $('ping');
  ping.textContent = v + 'ms';
  ping.style.color = v < 60 ? 'blue' : v < 180 ? 'green' : v < 240 ? 'orange' : 'red';
}
function startPing() {
  clearInterval(pingTimer);
  measurePing();
  pingTimer = setInterval(() => { if ($('settingsPanel').open) measurePing(); else clearInterval(pingTimer); }, 5000);
}
$('ping').addEventListener('click', measurePing);
$('zoom').addEventListener('change', () => { prefs.zoom = $('zoom').value; savePrefs(); applyZoom(); });
document.querySelectorAll('.toggle').forEach((t) => {
  t.addEventListener('click', () => {
    prefs[t.dataset.opt] = !prefs[t.dataset.opt];
    savePrefs();
    drawToggles();
    showUnread();
    showWallCount();
  });
});

// ---------- الحائط ----------
const wallRef = ref(db, 'wall');
let wallUnread = 0;
let likes = {};
// كالأصل: عدّاد المنشورات الجديدة وبرتقالي الزر ما دام الحائط مغلقًا، ويُصفَّر عند فتحه
function showWallCount() {
  const n = prefs.noWall ? 0 : wallUnread;
  $('wallCount').textContent = n ? String(n) : '';
  document.querySelector('#nav button[data-panel=wallPanel]').classList.toggle('alert', n > 0);
}
// زرا الإعجاب والتعليق: 28×21
function wallActs(key) {
  const acts = el('span', 'acts');
  acts.hidden = !v2;
  const like = el('button', 'like fa fa-heart');
  like.type = 'button';
  like.dataset.post = key;
  like.setAttribute('aria-label', 'إعجاب');
  like.addEventListener('click', () => {
    if (!v2 || !myUid) return;
    const mine = ref(db, `wallLikes/${key}/${myUid}`);
    (likes[key] && likes[key][myUid] ? remove(mine) : set(mine, true)).catch(console.error);
  });
  const reply = el('button', 'fa fa-comments');
  reply.type = 'button';
  reply.setAttribute('aria-label', 'تعليق');
  reply.addEventListener('click', () => openReplies(key));
  acts.append(like, reply);
  drawLike(like);
  return acts;
}
function drawLike(button) {
  const who = likes[button.dataset.post] || {};
  const n = Object.keys(who).length;
  button.textContent = n ? ' ' + n : '';
  button.setAttribute('aria-pressed', String(Boolean(myUid && who[myUid])));
}
const wallPosts = {};
function startWall() {
  const box = $('wall');
  const joined = Date.now();
  const q = query(wallRef, limitToLast(100));
  onChildAdded(q, (snap) => {
    const m = snap.val();
    wallPosts[snap.key] = m;
    addRow(box, m, snap.key, { youtube: true, acts: wallActs });
    // كل منشور جديد (حتى منشوري) يصل والحائط مغلق يُعدّ، كالأصل
    if (m && Number(m.timestamp) > joined - 5000 && !$('wallPanel').open) { wallUnread += 1; showWallCount(); }
  }, (err) => console.error(err));
  onChildRemoved(q, (snap) => removeRow(box, snap.key));
  if (v2) {
    onValue(ref(db, 'wallLikes'), (snap) => {
      likes = snap.val() || {};
      document.querySelectorAll('.acts .like').forEach(drawLike);
    }, (err) => console.error(err));
  }
}
function postWall(text, img) {
  const post = { uid: myUid, user: username, text, timestamp: serverTimestamp() };
  if (img) post.img = img;
  if (v2) Object.assign(post, myStyle());
  return push(wallRef, post);
}
$('wallForm').addEventListener('submit', (e) => {
  e.preventDefault();
  hidePopups();
  const input = $('wallText');
  const text = input.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000);
  if (!text || !myUid) return;
  input.value = '';
  postWall(text).catch((err) => {
    console.error(err);
    input.value = text;
    alert('لم يُنشر');
  });
});

// التعليقات: نافذة 306 بأعلى اليمين
const replyBox = $('replyBox');
let replyPost = null;
let stopReplies = [];
function openReplies(key) {
  if (!v2) return;
  stopReplies.forEach((stop) => stop());
  replyPost = key;
  const post = replyBox.querySelector('.rpost');
  post.replaceChildren();
  addRow(post, wallPosts[key], null, { youtube: true });
  const box = $('replies');
  box.replaceChildren();
  const q = query(ref(db, `wallReplies/${key}`), limitToLast(100));
  stopReplies = [
    onChildAdded(q, (snap) => addRow(box, snap.val(), snap.key, { youtube: true }), (err) => console.error(err)),
    onChildRemoved(q, (snap) => removeRow(box, snap.key))
  ];
  if (!replyBox.open) replyBox.show();
}
replyBox.addEventListener('close', () => { stopReplies.forEach((stop) => stop()); stopReplies = []; replyPost = null; });
$('replyForm').addEventListener('submit', (e) => {
  e.preventDefault();
  hidePopups();
  const input = $('replyText');
  const text = input.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000);
  if (!text || !replyPost || !myUid) return;
  input.value = '';
  push(ref(db, `wallReplies/${replyPost}`), { uid: myUid, user: username, text, timestamp: serverTimestamp(), ...myStyle() }).catch((err) => {
    console.error(err);
    input.value = text;
    alert('لم يُرسل التعليق');
  });
});

// ---------- نافذة يوتيوب: بحث عبر الوسيط، أو لصق رابط ----------
const ytModal = $('ytModal');
const ytInput = ytModal.querySelector('input');
const ytResults = ytModal.querySelector('.wy-results');
const ytCount = ytModal.querySelector('.wy-count');
let ytTimer = 0;
let ytAbort = null;
function ytState(text) {
  ytCount.textContent = '';
  ytResults.replaceChildren(el('div', 'wy-state', text));
}
function ytOpen() { ytInput.value = ''; ytState('اكتب كلمة البحث'); ytModal.hidden = false; ytInput.focus(); }
function ytClose() { ytModal.hidden = true; if (ytAbort) ytAbort.abort(); clearTimeout(ytTimer); }
$('ytBtn').addEventListener('click', ytOpen);
ytModal.querySelector('.wy-close').addEventListener('click', ytClose);
ytModal.addEventListener('click', (e) => { if (e.target === ytModal) ytClose(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ytModal.hidden) ytClose(); });

function ytShow(items) {
  ytCount.textContent = items.length ? String(items.length) : '';
  if (!items.length) { ytState('لا توجد نتائج'); return; }
  ytResults.replaceChildren(...items.map((it) => {
    const button = el('button', 'wy-result');
    button.type = 'button';
    const img = el('img');
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.src = ytThumb(it.id);
    const info = el('div');
    info.append(el('div', 'wy-result-title', it.title), el('div', 'wy-result-meta', it.meta));
    button.append(img, info);
    button.addEventListener('click', () => {
      if (!myUid) return;
      ytClose();
      postWall(`https://www.youtube.com/watch?v=${it.id}`).then(() => showPanel('wallPanel')).catch((err) => {
        console.error(err);
        alert('لم يُنشر');
      });
    });
    return button;
  }));
}
async function ytSearch(q) {
  if (ytAbort) ytAbort.abort();
  ytAbort = new AbortController();
  const signal = ytAbort.signal;
  ytState('جاري البحث ...');
  try {
    const res = await fetch(`${YT_SEARCH_URL}?q=${encodeURIComponent(q)}`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    if (signal.aborted) return;
    const items = (Array.isArray(data && data.items) ? data.items : []).slice(0, 50).map((it) => {
      const id = it && typeof it.url === 'string' ? ytFromUrl(it.url) : null;
      if (!id) return null;
      const title = typeof it.title === 'string' ? it.title.slice(0, 200) : '';
      const channel = typeof it.channel === 'string' ? it.channel.slice(0, 100) : '';
      const duration = typeof it.duration === 'string' && /^\d{1,3}(:\d{2}){1,2}$/.test(it.duration) ? it.duration : '';
      return { id, title: title || 'مقطع يوتيوب', meta: [channel, duration].filter(Boolean).join(' · ') };
    }).filter(Boolean);
    ytShow(items);
  } catch (err) {
    if (signal.aborted) return;
    console.error(err);
    ytState('تعذر البحث، الصق رابط المقطع');
  }
}
ytInput.addEventListener('input', () => {
  clearTimeout(ytTimer);
  const value = ytInput.value.trim();
  const link = ytInText(value);
  if (link) { if (ytAbort) ytAbort.abort(); ytShow([{ id: link.id, title: 'مقطع يوتيوب', meta: link.id }]); return; }
  if (value.length < 2) { if (ytAbort) ytAbort.abort(); ytState('اكتب كلمة البحث'); return; }
  if (!YT_SEARCH_URL) { ytState('الصق رابط مقطع يوتيوب'); return; }
  ytTimer = setTimeout(() => ytSearch(value.slice(0, 100)), 400);
});

// ---------- الخاص: نسخة في صندوق المستقبل ونسخة في صندوق المرسل ----------
// النافذة كالأصل: واحدة ظاهرة، تصغير (-) يخفيها، تكبير يمدها إلى 114 من الأسفل
let peer = null;
let peerName = '';
const inbox = [];
const unread = new Set();
const hiddenPeers = new Set(); // «حذف» من القائمة على هذا الجهاز حتى تصل رسالة جديدة
const drafts = new Map(); // ما لم يُرسل لكل شخص
const pmWin = $('pmWin');
const peerOf = (m) => (m.uid === myUid ? m.to : m.uid);

function showUnread() {
  const n = prefs.noAlerts ? 0 : unread.size;
  $('unread').textContent = n ? String(n) : '';
  $('pmNav').classList.toggle('alert', n > 0);
}

// القائمة: من بيننا محادثة فقط، الأحدث أولًا
function drawPeers() {
  const names = new Map();
  inbox.forEach((m) => {
    const uid = peerOf(m);
    if (!uid || uid === myUid || hiddenPeers.has(uid)) return;
    if (m.uid !== myUid) names.set(uid, String(m.user || ''));
    else if (!names.has(uid)) names.set(uid, '');
  });
  if (peer && !names.has(peer)) names.set(peer, peerName);
  names.forEach((name, uid) => { if (online[uid] && online[uid].name) names.set(uid, online[uid].name); });
  const rows = [...names].reverse().map(([uid, name]) => {
    const cc = el('div', 'cc');
    cc.classList.toggle('unread', unread.has(uid));
    const del = el('button', 'del fa fa-times', 'حذف');
    del.type = 'button';
    del.addEventListener('click', () => closePeer(uid));
    cc.append(userRow(uid, { ...(online[uid] || {}), name }, () => openPeer(uid, name), { flag: false, hash: true }), del);
    return cc;
  });
  $('peers').replaceChildren(...rows);
  if (peer) drawPmHead();
}

function drawPmHead() {
  const u = online[peer] || {};
  const name = pmWin.querySelector('.pname');
  name.textContent = String(u.name || peerName);
  name.style.color = safeColor(u.c) || '';
  name.style.backgroundColor = safeColor(u.b) || '';
  pmWin.querySelector('.ustat').classList.toggle('idle', Number(u.s) === 3);
  pmWin.querySelector('.uhash').textContent = online[peer] ? roomNo(u) : '';
}

function openPeer(uid, name) {
  const text = $('privateText');
  if (peer && peer !== uid) drafts.set(peer, text.value);
  if (peer !== uid) text.value = drafts.get(uid) || '';
  peer = uid;
  peerName = String(name || '');
  hiddenPeers.delete(uid);
  const box = $('private');
  box.replaceChildren();
  inbox.filter((m) => peerOf(m) === uid).forEach((m) => addRow(box, m, m.key, { youtube: true }));
  // كالأصل: فتح النافذة يخفي اللوحة الجانبية
  document.querySelectorAll('.panel[open]').forEach((p) => p.close(''));
  pmWin.hidden = false;
  box.scrollTop = box.scrollHeight;
  unread.delete(uid);
  showUnread();
  drawPeers();
}
function closePeer(uid) {
  hiddenPeers.add(uid);
  unread.delete(uid);
  if (peer === uid) { drafts.set(uid, $('privateText').value); pmWin.hidden = true; peer = null; $('private').replaceChildren(); }
  showUnread();
  drawPeers();
}
pmWin.querySelector('.pmin').addEventListener('click', () => { hidePopups(); pmWin.hidden = true; });
pmWin.querySelector('.pexpand').addEventListener('click', (e) => {
  const big = pmWin.classList.toggle('big');
  e.currentTarget.classList.toggle('fa-expand', !big);
  e.currentTarget.classList.toggle('fa-compress', big);
  const box = $('private');
  box.scrollTop = box.scrollHeight;
});

function startPrivate() {
  const started = Date.now();
  const q = query(ref(db, `private/${myUid}`), limitToLast(100));
  onChildAdded(q, (snap) => {
    const m = snap.val();
    if (!m || typeof m !== 'object') return;
    // تعطيل المحادثات الخاصة: لا تظهر رسائل الآخرين
    if (m.uid !== myUid && (prefs.noPrivate || ignored.has(m.uid))) return;
    m.key = snap.key;
    inbox.push(m);
    const fresh = m.uid !== myUid && Number(m.timestamp) > started - 60000;
    if (fresh) hiddenPeers.delete(m.uid);
    if (peerOf(m) === peer) addRow($('private'), m, snap.key, { youtube: true });
    // تنبيه إذا لم تكن نافذته ظاهرة
    if (fresh && (peerOf(m) !== peer || pmWin.hidden)) { unread.add(m.uid); showUnread(); }
    drawPeers();
  }, (err) => console.error(err));
  onChildRemoved(q, (snap) => {
    const i = inbox.findIndex((m) => m.key === snap.key);
    if (i >= 0) inbox.splice(i, 1);
    removeRow($('private'), snap.key);
    drawPeers();
  });
}

function sendPrivate(text, img) {
  const m = { uid: myUid, to: peer, user: username, text, timestamp: serverTimestamp() };
  if (img) m.img = img;
  if (v2) Object.assign(m, myStyle());
  // يُرسل للمستقبل أولًا، ولا تُحفظ نسختي إلا إذا نجح
  return push(ref(db, `private/${m.to}`), m).then(() => push(ref(db, `private/${myUid}`), m));
}
$('privateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  hidePopups();
  const input = $('privateText');
  const text = input.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000);
  if (!text || !peer || !myUid) return;
  input.value = '';
  sendPrivate(text).catch((err) => {
    console.error(err);
    input.value = text;
    alert('لم تُرسل الرسالة');
  });
});

// ---------- مشاركة صورة في الحائط والخاص: تصغير على الجهاز إلى data URL صغيرة ----------
let shareTarget = null;
async function shrinkImage(file) {
  if (!file || !/^image\//.test(file.type) || file.size > 20e6) return '';
  let src;
  try { src = await createImageBitmap(file); } catch {
    src = await new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      im.src = url;
    });
  }
  if (!src || !src.width || !src.height) return '';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  for (const side of [480, 360, 260, 180, 120]) {
    const k = Math.min(1, side / Math.max(src.width, src.height));
    canvas.width = Math.max(1, Math.round(src.width * k));
    canvas.height = Math.max(1, Math.round(src.height * k));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    for (const q of [0.72, 0.55, 0.4]) {
      let url = canvas.toDataURL('image/webp', q);
      if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', q);
      if (url.length <= IMG_MAX && IMG_RE.test(url)) return url;
    }
  }
  return '';
}
document.querySelectorAll('.share').forEach((button) => {
  button.addEventListener('click', () => {
    if (!v3 || !myUid) return;
    hidePopups();
    shareTarget = button.dataset.box;
    $('shareFile').value = '';
    $('shareFile').click();
  });
});
$('shareFile').addEventListener('change', async () => {
  const file = $('shareFile').files[0];
  const target = shareTarget;
  if (!file || !v3 || !myUid) return;
  const img = await shrinkImage(file);
  if (!img) { alert('تعذر تجهيز الصورة'); return; }
  const done = target === 'private' ? (peer ? sendPrivate('', img) : null) : postWall('', img);
  if (done) done.catch((err) => { console.error(err); alert('لم تُرسل الصورة'); });
});
