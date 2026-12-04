// Recebe inscrições da newsletter (rodapé da home) e salva como contato na Resend,
// dentro do segmento da newsletter. Os envios depois são feitos como Broadcast na Resend,
// que já inclui o link de descadastro.
//
// Variáveis de ambiente (Vercel → Project → Settings → Environment Variables):
//   RESEND_CONTACTS_KEY    obrigatória. Chave da Resend com acesso total (contatos exigem
//                          full_access; a chave só de envio do questionário não serve aqui).
//   NEWSLETTER_SEGMENT_ID  obrigatória. ID do segmento "Newsletter" na Resend.

const isEmail = (s) => typeof s === 'string' && s.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

function sameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

async function resend(key, method, path, body) {
  const r = await fetch(`https://api.resend.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  return { ok: r.ok, status: r.status, text };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'forbidden' });

  let d = req.body;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = null; } }
  if (!d || typeof d !== 'object') return res.status(400).json({ ok: false, error: 'invalid_body' });

  // Campo-isca: invisível para pessoas; se vier preenchido, é robô. Responde sucesso sem salvar.
  if (d.site) return res.status(200).json({ ok: true });

  const email = String(d.email || '').trim().toLowerCase();
  if (!isEmail(email)) return res.status(400).json({ ok: false, error: 'invalid_email' });

  const key = process.env.RESEND_CONTACTS_KEY;
  const segment = process.env.NEWSLETTER_SEGMENT_ID;
  if (!key || !segment) {
    console.error('[newsletter] RESEND_CONTACTS_KEY ou NEWSLETTER_SEGMENT_ID não configurada.');
    return res.status(503).json({ ok: false, error: 'not_configured' });
  }

  try {
    const created = await resend(key, 'POST', '/contacts', {
      email, unsubscribed: false, segments: [{ id: segment }],
    });
    if (created.ok) return res.status(200).json({ ok: true });

    // Contato já existente (por exemplo, quem já pediu proposta): só garante o segmento.
    const added = await resend(key, 'POST', `/contacts/${encodeURIComponent(email)}/segments/${encodeURIComponent(segment)}`);
    if (added.ok) return res.status(200).json({ ok: true });

    console.error('[newsletter] Falha ao salvar contato:', created.status, created.text, '|', added.status, added.text);
    return res.status(502).json({ ok: false, error: 'save_failed' });
  } catch (err) {
    console.error('[newsletter] Falha ao chamar a Resend:', err);
    return res.status(502).json({ ok: false, error: 'save_failed' });
  }
};
