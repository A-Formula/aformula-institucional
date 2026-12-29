// Cadastro de prescritor: validação dos campos e confirmação do e-mail.
// GET /api/prescritor-cadastro?confirmar=ID.TOKEN só mostra a página com o botão; quem confirma é o POST. Assim o
// robô do provedor de e-mail, que abre todos os links, não confirma por ninguém. No banco fica só o hash do token.
// Não confirmar NÃO impede a aprovação: é uma informação a mais para quem analisa.
const crypto = require("crypto");
const { getDb, sendMail, FieldValue } = require("./backend");
const { cadastroRecebido, SITE, AREA_URL, MAIS_REMETENTE } = require("./emails");

const INTERVALO = 60 * 1000; // no máximo um reenvio por minuto
// As mesmas listas do formulário (area-do-prescritor.html).
const CONSELHOS = ["CRM", "CRO", "CRF", "CRN", "CRMV", "CREFITO", "Outro"];
const UFS = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"];

// Só o que com certeza não existe; o formato do registro varia por conselho e estado ("12.345", "SP-12345", "3-12345").
function campoRuim({ conselho, conselhoNumero, uf, telefoneDigits, cepDigits }) {
  if (/^(\d)\1+$/.test(telefoneDigits) || /^\d{2}0+$/.test(telefoneDigits)) return "telefone";
  if (!CONSELHOS.includes(conselho)) return "conselho";
  if (!/[1-9]/.test(conselhoNumero)) return "conselhoNumero";
  if (!UFS.includes(uf)) return "uf";
  if (/^00/.test(cepDigits)) return "cep"; // o menor CEP do país é 01000-000
  return null;
}

const hashDe = (t) => crypto.createHash("sha256").update(t).digest("hex");
function novoToken() { const t = crypto.randomBytes(32).toString("base64url"); return { t, hash: hashDe(t) }; }

function mandarConfirmacao(email, nome, id, token) {
  const m = cadastroRecebido(nome, `${SITE}/api/prescritor-cadastro?confirmar=${id}.${token.t}`);
  return sendMail(email, m.subject, m.text, m.html, process.env.REPLY_TO_PRESCRITOR, null, { ...MAIS_REMETENTE, sigilo: true })
    .catch(() => false).then((ok) => { if (!ok) console.error("[cadastro] confirmação não saiu:", id); return !!ok; });
}
// O e-mail não saiu: a próxima tentativa não precisa esperar um minuto.
const liberarReenvio = (ref) => ref.set({ confirmaEnviadoEm: 0 }, { merge: true }).catch(() => {});

function pagina(res, code, titulo, texto, acao) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  res.setHeader("Referrer-Policy", "same-origin"); // o token está no endereço: não vai para outro site
  return res.status(code).end(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${titulo} | A Fórmula Mais</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#f4f8f8;color:#063237;font-family:Avenir,"Segoe UI",system-ui,Arial,sans-serif}
main{width:100%;max-width:460px;overflow:hidden;padding:0 28px 32px;border-radius:24px;background:#fff;box-shadow:0 18px 44px -20px rgba(0,40,48,.35);text-align:center}
.f{position:relative;overflow:hidden;height:120px;margin:0 -28px 28px;background:linear-gradient(135deg,#063e47,#008896)}.f img{position:absolute;display:block;height:auto}.f .l{left:28px;top:38px;width:170px}.f .c{right:-10px;bottom:-8px;width:190px}h1{margin:0;font-size:28px;line-height:1.15}p{margin:12px 0 24px;font-size:17px;line-height:1.5;color:#51686c}
button,a{display:block;width:100%;padding:16px;border:0;border-radius:999px;background:#007f8c;color:#fff;font-family:inherit;font-weight:700;font-size:17px;line-height:1.2;text-decoration:none;cursor:pointer}
:focus-visible{outline:3px solid #35b6c2;outline-offset:3px}</style></head>
<body><main><div class="f"><img class="c" src="/area-do-prescritor_assets/a27.webp" alt="" width="665" height="472"><img class="l" src="/assets/logo-a-formula-mais-branco.svg" alt="A Fórmula Mais" width="904" height="227"></div><h1>${titulo}</h1><p>${texto.replace(/e-mail/g, '<span style="white-space:nowrap">e-mail</span>')}</p>${acao || `<a href="${AREA_URL}">Ir para A Fórmula Mais</a>`}</main></body></html>`);
}
const botao = (t) => `<form method="post"><button type="submit">${t}</button></form>`; // sem action: volta para o mesmo endereço

async function paginaConfirmar(req, res) {
  if (!["GET", "HEAD", "POST"].includes(req.method)) return res.status(405).json({ ok: false, error: "method" });
  const [, id, t] = /^([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]{20,100})$/.exec(String(req.query.confirmar)) || [];
  const invalido = () => pagina(res, 400, "Link inválido", "Este link está incompleto ou não vale mais. Abra o e-mail mais recente e toque no botão de novo.");
  if (!id) return invalido();
  if (req.method !== "POST") return pagina(res, 200, "Confirme o seu e-mail", "Toque no botão para confirmar que este e-mail é seu.", botao("Confirmar meu e-mail"));
  try {
    const db = getDb();
    if (!db) throw new Error("sem banco");
    const ref = db.collection("prescribers").doc(id), hash = hashDe(t);
    const ok = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref), d = (s.exists && s.data()) || {};
      if (!(d.confirmaHashes || []).includes(hash)) return false;
      if (d.emailConfirmado !== true) tx.set(ref, { emailConfirmado: true, emailConfirmadoEm: FieldValue.serverTimestamp() }, { merge: true });
      return true;
    });
    return ok ? pagina(res, 200, "E-mail confirmado", "Obrigado. Quando o seu cadastro for aprovado, você recebe um e-mail com o link para criar a senha.") : invalido();
  } catch (e) {
    console.error("[cadastro] confirmar e-mail falhou:", e && (e.code || e.message));
    return pagina(res, 503, "Não deu certo agora", "O nosso sistema está fora do ar no momento. Tente de novo em alguns minutos.", botao("Tentar de novo"));
  }
}

module.exports = { campoRuim, novoToken, mandarConfirmacao, liberarReenvio, paginaConfirmar, INTERVALO };
