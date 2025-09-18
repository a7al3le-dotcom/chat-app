const socket = io(); // الاتصال بالخادم باستخدام Socket.io

// عندما ينضم المستخدم
function joinChat() {
  const username = document.getElementById('username').value;
  if (username) {
    document.getElementById('login').style.display = 'none';
    document.getElementById('chat-room').style.display = 'block';
  }
}

// إرسال الرسالة
function sendMessage() {
  const msg = document.getElementById('message').value;
  if (msg) {
    socket.emit('chat message', msg); // إرسال الرسالة إلى الخادم
    document.getElementById('message').value = '';
  }
}

// استلام الرسائل من الخادم وعرضها
socket.on('chat message', (msg) => {
  const messageElement = document.createElement('div');
  messageElement.textContent = msg;
  document.getElementById('messages').appendChild(messageElement);
});

// استقبال الرسائل السابقة عند الاتصال
socket.on('previous messages', (messages) => {
  messages.forEach((msg) => {
    const messageElement = document.createElement('div');
    messageElement.textContent = `${msg.username}: ${msg.message}`;
    document.getElementById('messages').appendChild(messageElement);
  });
});
