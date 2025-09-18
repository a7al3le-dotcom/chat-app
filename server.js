const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');

// إنشاء الخادم
const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// خدمة الملفات الثابتة (مثل HTML و CSS)
app.use(express.static('public'));

// الاتصال بقاعدة بيانات MongoDB
mongoose.connect('your_mongo_connection_string', { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.log('Error connecting to MongoDB:', err));

// نموذج الرسالة
const messageSchema = new mongoose.Schema({
  username: String,
  message: String,
  timestamp: { type: Date, default: Date.now }
});

const Message = mongoose.model('Message', messageSchema);

// استلام الرسائل من العميل وتخزينها في MongoDB
io.on('connection', (socket) => {
  console.log('A user connected');
  
  // إرسال الرسائل من قاعدة البيانات عند الاتصال
  Message.find().then(messages => {
    socket.emit('previous messages', messages);
  });

  // استلام الرسائل من العميل
  socket.on('chat message', (msg) => {
    const newMessage = new Message({
      username: socket.id, // استخدم اسم المستخدم أو معرف آخر بدلاً من socket.id
      message: msg
    });

    newMessage.save().then(() => {
      io.emit('chat message', msg); // إرسال الرسالة إلى جميع المستخدمين
    });
  });

  // عند قطع الاتصال
  socket.on('disconnect', () => {
    console.log('A user disconnected');
  });
});

// تشغيل الخادم على المنفذ 3000
server.listen(process.env.PORT || 3000, () => {
  console.log('Server is running on http://localhost:3000');
});
