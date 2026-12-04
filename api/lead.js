// Recebe as respostas do questionário (proposta.html):
//   1. envia o aviso interno com todas as respostas para contato@ (LEAD_TO);
//   2. envia uma confirmação para quem respondeu, saindo de contato@ (CONFIRM_FROM).
//
// Variáveis de ambiente (Vercel → Project → Settings → Environment Variables):
//   RESEND_API_KEY  obrigatória. Chave só de envio da Resend, restrita a nivium.com.br.
//   LEAD_TO         para onde vão as respostas. Padrão: contato@nivium.com.br (vírgula separa vários).
//   LEAD_FROM       remetente do aviso interno. Padrão: "Nivium <propostas@nivium.com.br>".
//   CONFIRM_FROM    remetente da confirmação ao cliente. Padrão: "Nivium <contato@nivium.com.br>".
//
// Sem RESEND_API_KEY a função responde 503 e o questionário mostra a mensagem de erro,
// em vez de fingir que a resposta foi recebida. Se o aviso interno falhar, a resposta é
// erro; se só a confirmação ao cliente falhar, o lead já está salvo e a resposta é sucesso.

const MAX_LEN = 4000;
const SITE = 'https://www.nivium.com.br';
const PHONE = { label: '(42) 99166-7003', href: 'tel:+5542991667003' };
const CONTACT = 'contato@nivium.com.br';

// Só estes pacotes entram na confirmação ao cliente; qualquer outro valor é ignorado,
// para que o formulário não sirva de disparador de texto livre em nome da Nivium.
const PACKAGES = {
  'Vitrine': '15 a 20 dias úteis',
  'Atelier': '25 a 35 dias úteis',
  'Obra Completa': '40 a 60 dias úteis',
};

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
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const value = (d, key) => clean(typeof key === 'function' ? key(d) : d[key]);
const isEmail = (s) => s.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// Aceita só chamadas feitas pelo próprio site (mesmo domínio da requisição).
function sameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

// Primeiro nome, só letras (com acento), apóstrofo e hífen; senão, sem nome.
function firstName(nome) {
  const w = (nome || '').trim().split(/\s+/)[0] || '';
  return /^[\p{L}'-]{1,30}$/u.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : '';
}

async function send(key, payload) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
  return r.json();
}

function internalEmail(d, nome, email) {
  const rows = FIELDS.map(([label, k]) => [label, value(d, k)]).filter(([, v]) => v);
  const temp = clean(d.lead_temperatura);
  const empresa = clean(d.empresa);
  const subject = `Pedido de proposta: ${nome}${empresa ? ` (${empresa})` : ''}${temp ? ` · lead ${temp}` : ''}`.replace(/[\r\n]+/g, ' ').slice(0, 200);
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#111;line-height:1.5">
<h2 style="font-weight:normal;margin:0 0 16px">Novo pedido de proposta</h2>
<table cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-size:14px">
${rows.map(([l, v]) => `<tr><td style="color:#666;vertical-align:top;border-bottom:1px solid #eee;white-space:nowrap">${esc(l)}</td><td style="border-bottom:1px solid #eee;white-space:pre-wrap">${esc(v)}</td></tr>`).join('\n')}
</table>
<p style="color:#666;font-size:12px;margin-top:24px">Responda este e-mail para falar direto com ${esc(nome)}.</p>
</body></html>`;
  const text = `Novo pedido de proposta\n\n${rows.map(([l, v]) => `${l}: ${v}`).join('\n')}\n`;
  return { subject, html, text, reply_to: email };
}

function confirmationEmail(d) {
  const first = firstName(clean(d.nome));
  const pkg = Object.prototype.hasOwnProperty.call(PACKAGES, clean(d.pacote_recomendado)) ? clean(d.pacote_recomendado) : '';
  const hello = first ? `Olá, ${first}.` : 'Olá.';
  const pkgText = pkg ? `Pelo que você contou, o ponto de partida é o pacote ${pkg}, com prazo estimado de ${PACKAGES[pkg]}. Na proposta detalhamos escopo, investimento e cronograma.` : 'Na proposta detalhamos escopo, investimento e cronograma.';

  const p = (t) => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#2b2925">${t}</p>`;
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Recebemos suas respostas</title></head>
<body style="margin:0;padding:0;background:#f4f1ec">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f1ec"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:12px">
<tr><td style="padding:36px 36px 8px">
  <a href="${SITE}"><img src="${SITE}/src/email/logo-assinatura.png" width="56" height="30" alt="Nivium" style="display:block;border:0;width:56px;height:30px"></a>
</td></tr>
<tr><td style="padding:24px 36px 8px;font-family:Arial,Helvetica,sans-serif">
  <h1 style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:26px;line-height:32px;color:#0b0b0a">Recebemos suas respostas.</h1>
  ${p(esc(hello) + ' Obrigado por contar sobre o seu projeto. Em até <b>um dia útil</b> enviamos a proposta completa para este e-mail.')}
  ${p(esc(pkgText))}
  ${p(`Se quiser adiantar a conversa, é só responder este e-mail ou ligar para <a href="${PHONE.href}" style="color:#0b0b0a">${PHONE.label}</a>.`)}
  <p style="margin:28px 0 0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:16px;line-height:24px;color:#0b0b0a">Comece pela planta. Nós entregamos as chaves.</p>
</td></tr>
<tr><td style="padding:28px 36px 36px;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #b89a6a;width:100%"><tr><td style="padding-top:16px;font-size:12px;line-height:18px;color:#5e5a53">
    Nivium · Design impecável. Imóveis extraordinários.<br>
    <a href="${PHONE.href}" style="color:#5e5a53;text-decoration:none">${PHONE.label}</a> &nbsp;·&nbsp;
    <a href="mailto:${CONTACT}" style="color:#5e5a53;text-decoration:none">${CONTACT}</a> &nbsp;·&nbsp;
    <a href="${SITE}" style="color:#5e5a53;text-decoration:none">nivium.com.br</a>
  </td></tr></table>
</td></tr>
</table>
<p style="font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;color:#8a857c;margin:16px 0 0">Você recebeu este e-mail porque respondeu ao questionário em nivium.com.br.</p>
</td></tr></table>
</body></html>`;

  const text = `Recebemos suas respostas.

${hello} Obrigado por contar sobre o seu projeto. Em até um dia útil enviamos a proposta completa para este e-mail.

${pkgText}

Se quiser adiantar a conversa, é só responder este e-mail ou ligar para ${PHONE.label}.

Comece pela planta. Nós entregamos as chaves.

--
Nivium · Design impecável. Imóveis extraordinários.
${PHONE.label} · ${CONTACT} · nivium.com.br
`;
  return { subject: 'Recebemos suas respostas · Nivium', html, text };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'forbidden' });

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

  const to = (process.env.LEAD_TO || CONTACT).split(',').map((s) => s.trim()).filter(Boolean);
  const from = process.env.LEAD_FROM || 'Nivium <propostas@nivium.com.br>';
  const confirmFrom = process.env.CONFIRM_FROM || `Nivium <${CONTACT}>`;

  try {
    await send(key, { from, to, ...internalEmail(d, nome, email) });
  } catch (err) {
    console.error('[lead] Falha no aviso interno:', err.message);
    return res.status(502).json({ ok: false, error: 'send_failed' });
  }

  try {
    await send(key, { from: confirmFrom, to: [email], reply_to: CONTACT, ...confirmationEmail(d) });
  } catch (err) {
    console.error('[lead] Aviso interno enviado, mas a confirmação ao cliente falhou:', err.message);
  }

  return res.status(200).json({ ok: true });
};
