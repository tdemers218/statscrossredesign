// Minimal Vercel serverless function skeleton for the Oracle.
// Set OPENAI_API_KEY in Vercel Project > Environment Variables before deploying.

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { name, birthday, question } = body;

    if (!question || !String(question).trim()) {
      return res.status(400).json({ error: 'Missing question' });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Missing API key' });

    let derivedAge = null;
    if (birthday) {
      const birth = new Date(birthday);
      if (!Number.isNaN(birth.getTime())) {
        const now = new Date();
        let age = now.getUTCFullYear() - birth.getUTCFullYear();
        const hasHadBirthdayThisYear =
          now.getUTCMonth() > birth.getUTCMonth() ||
          (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() >= birth.getUTCDate());
        if (!hasHadBirthdayThisYear) age -= 1;
        if (age >= 0 && age < 130) derivedAge = age;
      }
    }

    const messages = [
      { role: 'system', content: 'You are an ancient oracle. Provide a mysterious, poetic reading in 2-4 short paragraphs. Answer the question clearly while preserving mystic tone. Avoid markdown headings and lists.' },
      { role: 'user', content: `Name: ${name || '—'}\nBirth date: ${birthday || '—'}\nDerived age: ${derivedAge ?? '—'}\nQuestion: ${String(question).trim()}` }
    ];

    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({ model: 'gpt-4o-mini', messages, temperature: 0.8, max_tokens: 700 })
    });

    if (!resp.ok) {
      const text = await resp.text();
      return res.status(502).json({ error: 'Bad upstream', detail: text });
    }

    const json = await resp.json();
    // Return the full response for flexibility; the client will read .reading or choices...
    const reading = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (!reading) {
      return res.status(502).json({ error: 'Empty model response', raw: json });
    }
    res.status(200).json({ reading, raw: json });
  } catch (err) {
    res.status(500).json({ error: 'server_error', message: String(err) });
  }
};
