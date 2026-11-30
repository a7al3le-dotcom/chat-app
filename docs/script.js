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

// الوقت المختصر: 0د، 5د، 2س، 3ي
function relTime(ts) {
  const m = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (m < 60) return m + 'د';
  const h = Math.floor(m / 60); if (h < 24) return h + 'س';
  return Math.floor(h / 24) + 'ي';
}
setInterval(() => times.forEach(({ el, ts }) => { el.textContent = relTime(ts); }), 15000);

// عندما ينضم المستخدم
window.joinChat = function () {
  const name = document.getElementById('username').value.trim().slice(0, 20);
  if (!name || username) return;
  username = name;
  document.getElementById('login').style.display = 'none';
  document.getElementById('chat-room').style.display = 'flex';

  // استقبال آخر الرسائل ثم الجديدة
  onChildAdded(query(messagesRef, limitToLast(100)), (snap) => {
    const msg = snap.val();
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
