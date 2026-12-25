const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

// এগুলো Render-এর Environment Variables-এ বসাবেন (কোডে সরাসরি লিখবেন না)
const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// ১. Meta Webhook ভেরিফিকেশন
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('WEBHOOK_VERIFIED');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// ২. মেসেজ রিসিভ ও রিপ্লাই
app.post('/webhook', async (req, res) => {
  const body = req.body;

  if (body.object === 'page') {
    res.status(200).send('EVENT_RECEIVED');

    for (const entry of body.entry) {
      const event = entry.messaging && entry.messaging[0];
      if (!event || !event.message || event.message.is_echo || !event.message.text) continue;

      const senderId = event.sender.id;
      const userMessage = event.message.text;

      try {
        // Gemini API থেকে উত্তর আনা
        const aiReply = await getGeminiReply(userMessage);
        // Messenger-এ রিপ্লাই পাঠানো
        await sendMessage(senderId, aiReply);
      } catch (err) {
        console.error('Error handling message:', err.message);
      }
    }
  } else {
    res.sendStatus(404);
  }
});

// Gemini API কল করার ফাংশন
async function getGeminiReply(userText) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

  const systemPrompt =
    "তুমি সামিহা বিউটি শপ (Samiha Beauty Shop)-এর কাস্টমার সার্ভিস AI অ্যাসিস্ট্যান্ট। " +
    "কাস্টমারের সাথে ভদ্র, সংক্ষিপ্ত ও প্রাকৃতিক বাংলায় কথা বলবে। " +
    "দাম, অর্ডার বা প্রোডাক্টের বিস্তারিত জানতে চাইলে সাহায্য করবে।";

  const response = await axios.post(url, {
    contents: [
      {
        role: 'user',
        parts: [{ text: `${systemPrompt}\n\nকাস্টমারের মেসেজ: ${userText}` }]
      }
    ]
  });

  return (
    response.data?.candidates?.[0]?.content?.parts?.[0]?.text ||
    'দুঃখিত, এই মুহূর্তে উত্তর দিতে পারছি না। একটু পর আবার চেষ্টা করুন।'
  );
}

// Facebook Messenger-এ মেসেজ পাঠানোর ফাংশন
async function sendMessage(recipientId, text) {
  const url = `https://graph.facebook.com/v21.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`;
  await axios.post(url, {
    recipient: { id: recipientId },
    message: { text }
  });
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
