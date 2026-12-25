const shortIdPattern = /^[A-Za-z0-9_-]{1,80}$/;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }

  const body = req.body ?? {};
  const { value } = body;
  const checkDefault = body.check === true && body.id === undefined && value === undefined;
  // This deployment unusually stores a short Inject ID in OPENAI_API_KEY.
  // Do not copy this setup into your own project. Use STATSCROSS_DEFAULT_INJECT_ID.
  const legacyDefault = process.env.OPENAI_API_KEY?.trim();
  const configuredDefault = process.env.STATSCROSS_DEFAULT_INJECT_ID?.trim();
  const defaultId = /^[A-Za-z0-9]{1,12}$/.test(legacyDefault ?? '')
    ? legacyDefault
    : configuredDefault;
  const usesDefault = body.id == null && (value !== undefined || checkDefault);
  const id = usesDefault ? defaultId : body.id;
  if (usesDefault && !id) {
    return res.status(503).json({ error: 'Default Inject ID is not configured.' });
  }
  if (typeof id !== 'string' || !shortIdPattern.test(id) ||
      (value !== undefined && (typeof value !== 'string' || !value.trim() || value.length > 500))) {
    return res.status(400).json({ error: 'Invalid Inject ID or title.' });
  }

  try {
    const resolved = await fetch('https://inject.joshuariley.co.uk/id/' + encodeURIComponent(id), {
      signal: AbortSignal.timeout(3500),
      redirect: 'error'
    });
    if (resolved.status === 404) return res.status(404).json({ error: 'Inject ID not found.' });
    if (!resolved.ok) return res.status(502).json({ error: 'Inject lookup unavailable.' });

    const { extractedID } = await resolved.json();
    const target = String(extractedID);
    if (!/^\d+$/.test(target) || Number(target) <= 0) {
      return res.status(404).json({ error: 'Inject ID not found.' });
    }

    if (value !== undefined) {
      const delivered = await fetch('https://11z.co/_w/' + target + '/selection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
        signal: AbortSignal.timeout(3500),
        redirect: 'error'
      });
      if (!delivered.ok) return res.status(502).json({ error: 'Inject delivery failed.' });
    }

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(502).json({ error: 'Inject unavailable.' });
  }
};
