import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, push, set, onValue, onDisconnect, onChildAdded, query, limitToLast, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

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

let username = '';
const times = []; // لتحديث الوقت المعروض

// الوقت المختصر: 0د، 5د، 2س، 3ي
function relTime(ts) {
  const m = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (m < 60) return m + 'د';
  const h = Math.floor(m / 60); if (h < 24) return h + 'س';
  return Math.floor(h / 24) + 'ي';
}
setInterval(() => times.forEach(({ el, ts }) => { if (el.isConnected) el.textContent = relTime(ts); }), 15000);

// عندما ينضم المستخدم
window.joinChat = function () {
  const name = document.getElementById('username').value.trim().slice(0, 20);
  if (!name || username) return;
  username = name;
  document.getElementById('login').style.display = 'none';
  document.getElementById('chat-room').style.display = 'flex';

  openRoom('general');
  startPresence();
};

// صف رسالة واحد، يستخدم في الغرف والحائط والخاص
function addRow(box, msg) {
  const el = document.createElement('div');
  el.className = 'msg';
  const add = (parent, className, value = '') => {
    const node = document.createElement('div');
    node.className = className;
    node.textContent = value;
    parent.appendChild(node);
    return node;
  };
  add(el, 'pic');
  const body = add(el, 'body');
  const head = add(body, 'head');
  add(head, 'user', msg.user);
  const ts = Number(msg.timestamp);
  if (ts) times.push({ el: add(head, 'time', relTime(ts)), ts });
  add(body, 'text', msg.text);
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
}

// الغرف: العامة تبقى في messages
const ROOMS = { general: 'العامة', sport: 'رياضة', libya: 'ليبيا' };
let room = 'general';
let roomRef = messagesRef;
let stopRoom = null;

async function openRoom(id) {
  if (stopRoom) stopRoom();
  stopRoom = null;
  room = id;
  roomRef = id === 'general' ? messagesRef : ref(db, `rooms/${id}`);
  const box = document.getElementById('messages');
  box.replaceChildren();
  if (id !== 'general') await signedIn;
  // تغيرت الغرفة أثناء الانتظار
  if (room !== id || stopRoom) return;
  stopRoom = onChildAdded(query(roomRef, limitToLast(100)), (snap) => addRow(box, snap.val()), (err) => {
    console.error(err);
    alert('تعذر تحميل الرسائل');
  });
}

// إرسال الرسالة
window.sendMessage = function () {
  const input = document.getElementById('message');
  const text = input.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000);
  if (!text || !username) return;
  const post = { user: username, text, timestamp: serverTimestamp() };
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
};

// Enter يرسل دائمًا، بلا أسطر جديدة
document.getElementById('message').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    window.sendMessage();
  }
});

// زر الخروج: يعيد إلى شاشة الدخول ويقطع الاتصال
document.getElementById('leave').addEventListener('click', () => location.reload());

// لوحة الإيموجي
const EMOJIS = ('😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤑 🤗 🤭 🤔 🤐 😐 😶 😏 😒 🙄 😬 ' +
  '😌 😔 😪 😴 😷 🤒 🥵 🥶 😵 🤯 🥳 😎 🤓 😕 🙁 😮 😲 😳 🥺 😢 😭 😱 😞 😩 😤 😡 🤬 💀 💩 👻 ' +
  '❤️ 🧡 💛 💚 💙 💜 🖤 💔 💕 💯 🔥 ✨ 🌹 🌷 🎉 🎁 👍 👎 👌 ✌️ 🤝 👏 🙌 🙏 💪 👋 ☕ ⚽').split(' ');
const panel = document.getElementById('emojis');
const emojiBtn = document.getElementById('emojiBtn');
const messageInput = document.getElementById('message');

function showEmojis(open) {
  panel.hidden = !open;
  emojiBtn.setAttribute('aria-expanded', String(open));
}

EMOJIS.forEach((emoji) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = emoji;
  button.addEventListener('click', () => {
    // يُدرج عند موضع المؤشر دون تجاوز حد الطول
    const { selectionStart, selectionEnd, value } = messageInput;
    if (value.length - (selectionEnd - selectionStart) + emoji.length > 1000) return;
    messageInput.setRangeText(emoji, selectionStart, selectionEnd, 'end');
  });
  panel.appendChild(button);
});

emojiBtn.addEventListener('click', () => showEmojis(panel.hidden));
messageInput.addEventListener('focus', () => showEmojis(false));
document.getElementById('send').addEventListener('click', () => showEmojis(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') showEmojis(false); });

// المتصلون: دخول مجهول، ويُحذف الاسم تلقائيًا عند انقطاع الاتصال
let myPresence = null;
let myUid = null;
let resolveSignedIn;
const signedIn = new Promise((resolve) => { resolveSignedIn = resolve; });
async function startPresence() {
  try {
    const { user } = await signInAnonymously(getAuth(app));
    myUid = user.uid;
    resolveSignedIn();
    startWall();
    startPrivate();
    myPresence = ref(db, `online/${user.uid}`);
    onValue(ref(db, '.info/connected'), async (snap) => {
      if (!snap.val()) return;
      try {
        await onDisconnect(myPresence).remove();
        await set(myPresence, { name: username });
      } catch (err) {
        console.error(err);
      }
    });
    onValue(ref(db, 'online'), (snap) => {
      online = snap.val() || {};
      const entries = Object.entries(online);
      document.getElementById('count').textContent = entries.length;
      // الضغط على اسم يفتح محادثة خاصة
      document.getElementById('users').replaceChildren(...entries.map(([uid, u]) =>
        userRow(u.name, () => {
          if (uid === myUid) return;
          showPanel('privatePanel');
          openPeer(uid, u.name);
        })));
      filterList('users');
      drawPeers();
    }, (err) => console.error(err));
  } catch (err) {
    console.error(err);
  }
}

// الضبط: الاسم وحجم الخط (يُحفظ الحجم على الجهاز)
const settings = document.getElementById('settingsPanel');
const newName = document.getElementById('newName');
const fontSize = document.getElementById('fontSize');
function applyFont(size) { document.getElementById('messages').style.fontSize = size; }
try { fontSize.value = localStorage.getItem('fontSize') || '15.2px'; } catch { fontSize.value = '15.2px'; }
if (!fontSize.value) fontSize.value = '15.2px';
applyFont(fontSize.value);

// لوحة واحدة مفتوحة في كل مرة، والضغط على زرها ثانيةً يغلقها
function showPanel(id) {
  document.querySelectorAll('.panel[open]').forEach((p) => { if (p.id !== id) p.close(''); });
  const panel = document.getElementById(id);
  if (panel.open) return;
  if (id === 'settingsPanel') { newName.value = username; settings.returnValue = ''; }
  panel.show();
  if (id === 'privatePanel') drawPeers();
  const list = panel.querySelector('.list:not([hidden])');
  if (id === 'wallPanel') list.scrollTop = list.scrollHeight;
}
document.querySelectorAll('#nav button').forEach((button) => {
  button.addEventListener('click', () => {
    const panel = document.getElementById(button.dataset.panel);
    if (panel.open) panel.close('');
    else showPanel(button.dataset.panel);
  });
});
document.querySelectorAll('.panel .close').forEach((button) => {
  button.addEventListener('click', () => button.closest('.panel').close(''));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.querySelectorAll('.panel[open]').forEach((p) => p.close(''));
});

// صف شخص في المتواجدين والخاص
function userRow(name, onClick) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'urow';
  const pic = document.createElement('span');
  pic.className = 'pic';
  const label = document.createElement('span');
  label.className = 'name';
  label.textContent = name;
  row.append(pic, label);
  row.addEventListener('click', onClick);
  return row;
}

// البحث في المتواجدين والغرف
function filterList(id) {
  const word = document.querySelector(`.search[data-list=${id}]`).value.trim().toLowerCase();
  [...document.getElementById(id).children].forEach((row) => {
    row.hidden = !row.textContent.toLowerCase().includes(word);
  });
}
document.querySelectorAll('.search').forEach((input) => {
  input.addEventListener('input', () => filterList(input.dataset.list));
});

settings.addEventListener('close', () => {
  if (settings.returnValue !== 'save') return;
  applyFont(fontSize.value);
  try { localStorage.setItem('fontSize', fontSize.value); } catch { /* التخزين معطل */ }
  const name = newName.value.trim().slice(0, 20);
  if (!name) return;
  username = name;
  if (myPresence) set(myPresence, { name }).catch(console.error);
});

// أزرار الغرف
document.getElementById('rooms').append(...Object.entries(ROOMS).map(([id, title]) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'room';
  const thumb = document.createElement('span');
  thumb.className = 'thumb';
  const info = document.createElement('span');
  info.className = 'info';
  const name = document.createElement('b');
  name.textContent = title;
  const about = document.createElement('small');
  about.textContent = `غرفة ${title}`;
  info.append(name, about);
  button.append(thumb, info);
  button.setAttribute('aria-current', String(id === room));
  button.addEventListener('click', () => {
    openRoom(id);
    document.querySelectorAll('#rooms button').forEach((b) => b.setAttribute('aria-current', String(b === button)));
    document.getElementById('roomsPanel').close();
  });
  return button;
}));

// الحائط
const wallRef = ref(db, 'wall');
function startWall() {
  const box = document.getElementById('wall');
  onChildAdded(query(wallRef, limitToLast(100)), (snap) => addRow(box, snap.val()), (err) => console.error(err));
}
document.getElementById('wallForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = e.target.querySelector('input');
  const text = input.value.trim();
  if (!text || !myUid) return;
  input.value = '';
  push(wallRef, { uid: myUid, user: username, text, timestamp: serverTimestamp() }).catch((err) => {
    console.error(err);
    input.value = text;
    alert('لم يُنشر');
  });
});

// الخاص: نسخة في صندوق المستقبل ونسخة في صندوق المرسل
let online = {};
let peer = null;
const inbox = [];
const unread = new Set();
const peerOf = (m) => (m.uid === myUid ? m.to : m.uid);

function showUnread() {
  document.getElementById('unread').textContent = unread.size ? `(${unread.size})` : '';
}

function drawPeers() {
  const names = new Map();
  inbox.forEach((m) => { if (m.uid !== myUid) names.set(m.uid, m.user); });
  Object.entries(online).forEach(([uid, u]) => { if (uid !== myUid) names.set(uid, u.name); });
  const rows = [...names].map(([uid, name]) => userRow(name, () => openPeer(uid, name)));
  const empty = document.createElement('p');
  empty.className = 'empty';
  empty.textContent = 'لا يوجد متصلون آخرون';
  const list = document.getElementById('peers');
  list.replaceChildren(...(rows.length ? rows : [empty]));
  list.hidden = Boolean(peer);
}

function openPeer(uid, name) {
  peer = uid;
  document.querySelector('#privatePanel .title').textContent = `خاص: ${name}`;
  document.getElementById('privateForm').hidden = false;
  const box = document.getElementById('private');
  box.hidden = false;
  box.replaceChildren();
  inbox.filter((m) => peerOf(m) === uid).forEach((m) => addRow(box, m));
  unread.delete(uid);
  showUnread();
  drawPeers();
}

// بعد الإغلاق تعود قائمة الأشخاص
document.getElementById('privatePanel').addEventListener('close', () => {
  peer = null;
  document.querySelector('#privatePanel .title').textContent = 'الخاص';
  document.getElementById('privateForm').hidden = true;
  document.getElementById('private').hidden = true;
  document.getElementById('private').replaceChildren();
});

function startPrivate() {
  const started = Date.now();
  onChildAdded(query(ref(db, `private/${myUid}`), limitToLast(100)), (snap) => {
    const m = snap.val();
    inbox.push(m);
    if (peerOf(m) === peer) addRow(document.getElementById('private'), m);
    else if (m.uid !== myUid && m.timestamp > started - 60000) { unread.add(m.uid); showUnread(); }
    drawPeers();
  }, (err) => console.error(err));
}

document.getElementById('privateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = e.target.querySelector('input');
  const text = input.value.trim();
  if (!text || !peer || !myUid) return;
  input.value = '';
  const m = { uid: myUid, to: peer, user: username, text, timestamp: serverTimestamp() };
  // يُرسل للمستقبل أولًا، ولا تُحفظ نسختي إلا إذا نجح
  push(ref(db, `private/${m.to}`), m)
    .then(() => push(ref(db, `private/${myUid}`), m))
    .catch((err) => {
      console.error(err);
      input.value = text;
      alert('لم تُرسل الرسالة');
    });
});
