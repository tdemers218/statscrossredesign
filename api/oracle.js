// Minimal Vercel serverless function skeleton for the Oracle.
// Set OPENAI_API_KEY in Vercel Project > Environment Variables before deploying.

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = req.body || {};
    const { name, birthday, age, question } = body;

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Missing API key' });

    // Build a prompt / messages for the assistant -- tailor this as you like
    const messages = [
      { role: 'system', content: 'You are an ancient oracle. Provide a short, poetic, mysterious reading tailored to the user. Include an answer to the question, and mention any provided name, birthday or age when relevant.' },
      { role: 'user', content: `Name: ${name || '—'}\nBirthday: ${birthday || '—'}\nAge: ${age || '—'}\nQuestion: ${question || '—'}` }
    ];

    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({ model: 'gpt-4o-mini', messages, max_tokens: 700 })
    });

    if (!resp.ok) {
      const text = await resp.text();
      return res.status(502).json({ error: 'Bad upstream', detail: text });
    }

    const json = await resp.json();
    // Return the full response for flexibility; the client will read .reading or choices...
    const reading = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    res.status(200).json({ reading, raw: json });
  } catch (err) {
    res.status(500).json({ error: 'server_error', message: String(err) });
  }
};
