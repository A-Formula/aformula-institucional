// "Esqueci minha senha" da Área do Prescritor: POST /api/prescritor-cadastro?senha=1 {email}
// O link sai pelo e-mail da A Fórmula (sendMail), o mesmo caminho da aprovação. O envio padrão do Firebase
// usa remetente firebaseapp.com e assunto com o id do projeto, e some no spam de muito provedor.
// Resposta igual com ou sem cadastro: não revela quem tem conta. Falha de verdade → 502, e a tela tenta o Firebase.
const { getDb, admin, sendMail, guard, isEmail } = require("./backend");
const { novaSenha, linkNovaSenha, AREA_URL, MAIS_REMETENTE } = require("./emails");

const INTERVALO = 60 * 1000, POR_DIA = 10;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const body = guard(req, res, 30); // já há 1 por minuto e 10 por dia para cada e-mail
  if (!body) return;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  if (!isEmail(email) || email.includes("/")) return res.status(400).json({ ok: false, error: "validation" });
  const pronto = () => res.status(200).json({ ok: true });
  try {
    const db = getDb();
    if (!db) return res.status(502).json({ ok: false, error: "envio" });
    const ctrl = db.collection("prescriber_senha").doc(email);
    const [acc, adm] = await Promise.all([
      db.collection("prescriber_access").doc(email).get(), db.collection("admins").doc(email).get(),
    ]);
    if (!acc.exists && !adm.exists) return pronto();
    const agora = Date.now(), dia = new Date(agora).toISOString().slice(0, 10);
    // Reserva antes de enviar, em transação: vários pedidos ao mesmo tempo viram um e-mail só.
    const reservou = await db.runTransaction(async (tx) => {
      const c = await tx.get(ctrl), u = (c.exists && c.data()) || {}, n = u.dia === dia ? u.n || 0 : 0;
      if (agora - (u.em || 0) < INTERVALO || n >= POR_DIA) return false; // já mandamos agora há pouco
      tx.set(ctrl, { em: agora, dia, n: n + 1 });
      return true;
    });
    if (!reservou) return pronto();
    try {
      let link;
      try { link = await admin.auth().generatePasswordResetLink(email, { url: AREA_URL }); }
      catch (e) {
        if (e && e.code === "auth/user-not-found") return pronto();
        link = await admin.auth().generatePasswordResetLink(email);
      }
      const m = novaSenha((acc.exists && acc.data().nome) || "", linkNovaSenha(link));
      if (!(await sendMail(email, m.subject, m.text, m.html, undefined, null, { ...MAIS_REMETENTE, sigilo: true }))) throw new Error("sendMail");
    } catch (e) {
      // Não saiu: libera, para a pessoa poder tentar de novo na hora.
      await db.runTransaction(async (tx) => {
        const c = await tx.get(ctrl), u = (c.exists && c.data()) || {};
        if (u.em === agora) tx.set(ctrl, { em: 0, dia, n: Math.max(0, (u.n || 1) - 1) });
      }).catch(() => {});
      throw e;
    }
    return pronto();
  } catch (e) {
    console.error("[senha] falhou:", (e && (e.code || e.message)) || "?"); // sem o e-mail no log
    return res.status(502).json({ ok: false, error: "envio" });
  }
};
