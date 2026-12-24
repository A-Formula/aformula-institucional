// POST /api/prescritor-cadastro — pré-cadastro da Área do Prescritor (decisão 2026-07-16):
// CNPJ obrigatório · grava no Firestore (status pending) · linha na planilha Google Sheets
// (fila de aprovação) · notificação p/ NOTIFY_EMAIL. Login só é liberado após aprovação.
// Env extra: GOOGLE_SHEET_ID (planilha compartilhada com o e-mail da service account)
const { getDb, notify, sendMail, guard, isEmail, isBlockedEmail, verifyCaptcha, FieldValue } = require("./_lib/backend");
const { welcomePrescriber, SITE } = require("./_lib/emails");
const { flowsAtivas } = require("./_lib/flows");
const { JWT } = require("google-auth-library");

function validCNPJ(v) {
  const c = String(v || "").replace(/\D/g, "");
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (base) => {
    let f = base.length - 7, s = 0;
    for (const d of base) { s += d * f--; if (f < 2) f = 9; }
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(c.slice(0, 12)) === +c[12] && dv(c.slice(0, 13)) === +c[13];
}

async function appendToSheet(row) {
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT, sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sa || !sheetId) return false;
  let creds;
  try { creds = JSON.parse(sa); } catch (_) { console.error("[cadastro] FIREBASE_SERVICE_ACCOUNT inválido (conteúdo omitido)"); return false; }
  const jwt = new JWT({
    email: creds.client_email, key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const { token } = await jwt.getAccessToken();
  const r = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/A:Z:append?valueInputOption=USER_ENTERED`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // USER_ENTERED executa fórmula: texto do público começando com = + - @ vai com apóstrofo (vira texto).
      body: JSON.stringify({ values: [row.map((v) => (/^[=+\-@]/.test(String(v)) ? `'${v}` : v))] }),
    }
  );
  return r.ok;
}

// Sistema do prescritor (piloto) responde por esta mesma função via ?sistema=1 — evita uma 13ª
// função na Vercel. Sem esse parâmetro, o cadastro abaixo segue exatamente como antes.
const sistema = require("./_lib/prescritor-sistema");

module.exports = async (req, res) => {
  if (req.query && req.query.sistema === "1") {
    // Portal do prescritor (site próprio) chama esta API de outro domínio: libera só as origens do portal.
    const origem = String(req.headers.origin || "");
    if (/^https:\/\/portal-do-prescritor(-[a-z0-9]+-a-formula1988)?\.vercel\.app$/.test(origem)) { // só o portal (produção + previews do time A Fórmula)
      res.setHeader("Access-Control-Allow-Origin", origem);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Max-Age", "86400");
    }
    if (req.method === "OPTIONS") return res.status(204).end();
    return sistema(req, res);
  }
  if (req.query && req.query.senha === "1") return require("./_lib/senha")(req, res); // esqueci minha senha
  const body = guard(req, res);
  if (!body) return;

  const registro = sistema.limparRegistro(body);
  const cnpj = String(body.cnpj || "").replace(/\D/g, "");
  const especialidade = String(body.especialidade || "").trim().slice(0, 120);
  const cidade = String(body.cidade || "").trim().slice(0, 120);
  const telefone = String(body.telefone || "").trim().slice(0, 40);
  const email = String(body.email || "").trim().toLowerCase().slice(0, 200);
  const cepDigits = String(body.cep || "").replace(/\D/g, "");
  // Com hífen: é o formato da 2ª etapa e impede a planilha de ler "01310100" como número (perderia o zero).
  const cep = `${cepDigits.slice(0, 5)}-${cepDigits.slice(5)}`;

  const telefoneDigits = telefone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""); // "+55 11 9..." e "(11) 9..." são o mesmo número
  // CNPJ virou OPCIONAL (decisão do operador 2026-07-16): valida só se enviado.
  if (!registro || !isEmail(email) ||
      telefoneDigits.length < 10 || (cnpj && !validCNPJ(cnpj))) {
    return res.status(400).json({ ok: false, error: "validation" });
  }
  if (cepDigits.length !== 8) return res.status(400).json({ ok: false, error: "validation", campo: "cep" });
  if (body.aceite !== true) return res.status(400).json({ ok: false, error: "validation", campo: "aceite" });
  const { nome, conselho, conselhoNumero, uf } = registro; // conselho: CRM/CRO/CRF/CRMV

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "?";
  if (!(await verifyCaptcha(body.captcha, ip))) {
    return res.status(400).json({ ok: false, error: "captcha" });
  }

  const db = getDb();
  if (!db) return res.status(503).json({ ok: false, error: "backend-offline" });

  // E-mail corporativo de concorrente → recusa e registra a tentativa (visível só no Firestore).
  if (isBlockedEmail(email)) {
    await db.collection("prescriber_blocked_attempts").add({
      nome, email, cnpj, ip, createdAt: FieldValue.serverTimestamp(),
    }).catch(() => {});
    return res.status(403).json({ ok: false, error: "blocked-domain" });
  }

  // Evita duplicata por E-MAIL ou TELEFONE (dígitos normalizados). Cadastros RECUSADOS não contam
  // como duplicata — a pessoa pode se recadastrar (ex.: corrigir dado que causou a recusa).

  const doc = {
    nome, cnpj: cnpj || "", conselho, conselhoNumero, uf, especialidade, cidade, cep, telefone, telefoneDigits, email,
    status: "pending", createdAt: FieldValue.serverTimestamp(), aceiteLgpdEm: FieldValue.serverTimestamp(),
  };
  // Consulta e gravação na mesma transação: dois envios ao mesmo tempo não criam dois cadastros.
  const col = db.collection("prescribers"), ref = col.doc();
  const novo = await db.runTransaction(async (tx) => {
    const achados = [await tx.get(col.where("email", "==", email).limit(5)), await tx.get(col.where("telefoneDigits", "==", telefoneDigits).limit(5))];
    if (achados.some((s) => s.docs.some((d) => d.data().status !== "rejected"))) return false;
    tx.set(ref, doc);
    return true;
  });
  if (!novo) return res.status(409).json({ ok: false, error: "duplicate" });

  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  // Planilha e e-mail são "best effort" (o Firestore já é a fonte de verdade), mas logamos a falha
  // pra aparecer nos logs da Vercel — sem isso, a fila da planilha pode parar de atualizar em silêncio.
  await appendToSheet([stamp, nome, cnpj, `${conselho} ${conselhoNumero}/${uf}`.trim(),
    especialidade, telefone, email, "pending", ref.id, cidade, cep]).catch((e) => console.error("[cadastro] appendToSheet falhou:", e && e.message));

  await notify(
    `[Prescritor] Novo cadastro: ${nome}`,
    `Nome: ${nome}\nCNPJ: ${cnpj || "—"}\nConselho: ${conselho} ${conselhoNumero}/${uf}\n` +
    `Especialidade: ${especialidade || "—"}\nCidade: ${cidade || "—"}/${uf}\nCEP: ${cep}\nTelefone: ${telefone || "—"}\nE-mail: ${email}\n\n` +
    `Status: pendente de aprovação (planilha atualizada).\nAprovar ou recusar: ${SITE}/admin (menu Prescritores).`
  ).catch((e) => console.error("[cadastro] notify falhou:", e && e.message));

  // Boas-vindas ao próprio prescritor (confirma recebimento + pede p/ adicionar o remetente aos
  // contatos, pra que o e-mail de APROVAÇÃO com o link de senha não caia no spam). Best effort.
  // ⚠️ Pausado pelo interruptor geral (flows.js). Efeito colateral aceito pelo operador em 28/07:
  // sem este e-mail o prescritor não é convidado a salvar o remetente nos contatos, então o e-mail
  // de APROVAÇÃO (P2, que segue saindo — carrega o link de senha) tem mais chance de cair no spam.
  if (flowsAtivas()) {
    const wm = welcomePrescriber(nome, { conselho, conselhoNumero, uf });
    await sendMail(email, wm.subject, wm.text, wm.html, process.env.REPLY_TO_PRESCRITOR)
      .catch((e) => console.error("[cadastro] boas-vindas falhou:", e && e.message));
  } else {
    console.log("[cadastro] réguas pausadas — P1 não enviado:", email);
  }

  return res.status(200).json({ ok: true });
};
