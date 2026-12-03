// Recebe as respostas do questionário (proposta.html) e envia por e-mail via Resend.
//
// Variáveis de ambiente (Vercel → Project → Settings → Environment Variables):
//   RESEND_API_KEY  obrigatória. Chave da conta Resend (resend.com → API Keys).
//   LEAD_TO         para onde vão as respostas. Padrão: contato@nivium.com.br
//                   Separe vários destinos por vírgula.
//   LEAD_FROM       remetente. Padrão: "Nivium <onboarding@resend.dev>", o remetente de
//                   teste da Resend, que só entrega no e-mail do dono da conta Resend.
//                   Depois de verificar o domínio nivium.com.br na Resend, use algo como
//                   "Nivium <propostas@nivium.com.br>".
//
// Sem RESEND_API_KEY a função responde 503 e o questionário mostra a mensagem de erro,
// em vez de fingir que a resposta foi recebida.

const MAX_LEN = 4000;

const FIELDS = [
  ['Nome', 'nome'], ['Empresa', 'empresa'], ['Cidade', 'cidade'], ['E-mail', 'email'], ['WhatsApp', 'whatsapp'],
  ['Pacote recomendado', 'pacote_recomendado'], ['Complementos', 'complementos'],
  ['Lead', (d) => `${d.lead_temperatura || '—'} (${d.lead_pontos ?? '—'} pontos)`],
  ['Negócio', 'segmento'], ['Projeto', 'servico'], ['Imóveis', 'volume'], ['Objetivos', 'objetivos'],
  ['Recursos', 'recursos'], ['Tem site', 'tem_site'], ['Site atual', 'site_atual'], ['Fotos e vídeos', 'material'],
  ['Prazo', 'prazo'], ['Investimento', 'investimento'], ['Mensagem', 'mensagem'],
  ['Origem', 'origem'], ['Enviado em', 'enviado_em'],
];

const clean = (v) => {
  if (Array.isArray(v)) return v.map(clean).filter(Boolean).join(', ');
  if (v === null || v === undefined) return '';
  return String(v).slice(0, MAX_LEN).trim();
};
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const value = (d, key) => clean(typeof key === 'function' ? key(d) : d[key]);
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  let d = req.body;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = null; } }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return res.status(400).json({ ok: false, error: 'invalid_body' });

  const nome = clean(d.nome), email = clean(d.email), whatsapp = clean(d.whatsapp);
  if (!nome || !isEmail(email) || whatsapp.replace(/\D/g, '').length < 10) {
    return res.status(400).json({ ok: false, error: 'missing_fields' });
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error('[lead] RESEND_API_KEY não configurada; resposta não enviada.');
    return res.status(503).json({ ok: false, error: 'not_configured' });
  }

  const to = (process.env.LEAD_TO || 'contato@nivium.com.br').split(',').map((s) => s.trim()).filter(Boolean);
  const from = process.env.LEAD_FROM || 'Nivium <onboarding@resend.dev>';

  const rows = FIELDS.map(([label, k]) => [label, value(d, k)]).filter(([, v]) => v);
  const temp = clean(d.lead_temperatura);
  const empresa = clean(d.empresa);
  const subject = `Pedido de proposta: ${nome}${empresa ? ` (${empresa})` : ''}${temp ? ` · lead ${temp}` : ''}`.replace(/[\r\n]+/g, ' ');

  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#111;line-height:1.5">
<h2 style="font-weight:normal;margin:0 0 16px">Novo pedido de proposta</h2>
<table cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-size:14px">
${rows.map(([l, v]) => `<tr><td style="color:#666;vertical-align:top;border-bottom:1px solid #eee;white-space:nowrap">${esc(l)}</td><td style="border-bottom:1px solid #eee;white-space:pre-wrap">${esc(v)}</td></tr>`).join('\n')}
</table>
<p style="color:#666;font-size:12px;margin-top:24px">Responda este e-mail para falar direto com ${esc(nome)}.</p>
</body></html>`;
  const text = `Novo pedido de proposta\n\n${rows.map(([l, v]) => `${l}: ${v}`).join('\n')}\n`;

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, reply_to: email, subject, html, text }),
    });
    if (!r.ok) {
      console.error('[lead] Resend recusou o envio:', r.status, await r.text());
      return res.status(502).json({ ok: false, error: 'send_failed' });
    }
  } catch (err) {
    console.error('[lead] Falha ao chamar a Resend:', err);
    return res.status(502).json({ ok: false, error: 'send_failed' });
  }

  return res.status(200).json({ ok: true });
};
