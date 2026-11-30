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
    // bdi يعزل الاسم عن النص فيبقى الترتيب من اليسار لليمين مع العربي
    const name = document.createElement('bdi');
    name.textContent = msg.user;
    const text = document.createElement('bdi');
    text.textContent = msg.text;
    el.append(name, ': ', text);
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
  const text = input.value.trim().slice(0, 1000);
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
