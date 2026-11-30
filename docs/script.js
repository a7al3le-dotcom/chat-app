import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, push, onChildAdded, query, limitToLast, serverTimestamp }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

// الاتصال بـ Firebase بدل خادم Socket.io
const app = initializeApp({
  apiKey: 'AIzaSyAFjqlvsjHaaLnWsX40KUx2CKCgSZfvQ3g',
  authDomain: 'my-new-chat-app-532c4.firebaseapp.com',
  databaseURL: 'https://my-new-chat-app-532c4-default-rtdb.firebaseio.com',
  projectId: 'my-new-chat-app-532c4',
  appId: '1:621626717073:web:c0ce047d95e9279dcea030'
});
const messagesRef = ref(getDatabase(app), 'messages');

let username = '';
const times = []; // لتحديث الوقت المعروض

// الوقت: الآن، ث، د، س، ي
function relTime(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 5) return 'الآن';
  if (s < 60) return s + ' ث';
  const m = Math.floor(s / 60); if (m < 60) return m + ' د';
  const h = Math.floor(m / 60); if (h < 24) return h + ' س';
  return Math.floor(h / 24) + ' ي';
}
setInterval(() => times.forEach(({ el, ts }) => { el.textContent = relTime(ts); }), 15000);

// عندما ينضم المستخدم
window.joinChat = function () {
  const name = document.getElementById('username').value.trim().slice(0, 20);
  if (!name || username) return;
  username = name;
  document.getElementById('login').style.display = 'none';
  document.getElementById('chat-room').style.display = 'block';

  // استقبال آخر الرسائل ثم الجديدة
  onChildAdded(query(messagesRef, limitToLast(100)), (snap) => {
    const msg = snap.val();
    const el = document.createElement('div');
    // bdi يعزل الاسم والنص فيبقى الترتيب من اليسار لليمين مع العربي
    const part = (value) => {
      const bdi = document.createElement('bdi');
      bdi.textContent = value;
      return bdi;
    };
    el.append(part(msg.user), ': ', part(msg.text));
    const ts = Number(msg.timestamp);
    if (ts) {
      const time = part(relTime(ts));
      times.push({ el: time, ts });
      el.append(' · ', time);
    }
    const box = document.getElementById('messages');
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
  }, (err) => {
    console.error(err);
    alert('تعذر تحميل الرسائل');
  });
};

// إرسال الرسالة
window.sendMessage = function () {
  const input = document.getElementById('message');
  const text = input.value.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000);
  if (!text || !username) return;
  input.value = '';
  push(messagesRef, {
    user: username,
    text,
    timestamp: serverTimestamp()
  }).catch((err) => {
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
