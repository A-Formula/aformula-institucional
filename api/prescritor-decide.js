// POST /api/prescritor-decide — aprovar/recusar cadastro de prescritor (admin autenticado).
// approve: cria usuário no Firebase Auth + prescriber_access/{email} (gate das rules) +
//          e-mail via Resend com link pra definir a senha. Sempre devolve o link ao painel
//          (fallback: enquanto o domínio não estiver verificado no Resend, o envio a terceiros
//          falha — o admin copia o link e manda por WhatsApp/e-mail).
// reject:  desativa o usuário (se existir), remove o prescriber_access e marca rejected — nesta ordem,
//          para uma falha no meio deixar o cadastro como estava e o painel poder tentar de novo.
//          Se OUTRO cadastro aprovado usa o mesmo e-mail, o acesso é dele: só marca este como rejected.
// approve + reenviar:true: só gera e manda outro link de senha; nunca devolve acesso a quem foi revogado.
// registro-visto: o admin viu a troca de registro que o médico fez (ela já vale). Exige "em" (a troca que
//          estava na tela): se o médico trocou de novo nesse meio-tempo, 409.
const crypto = require("crypto");
const { getDb, verifyAdmin, sendMail, admin, FieldValue } = require("./_lib/backend");
const { approvalPrescriber, linkNovaSenha } = require("./_lib/emails");
const { FLOWS } = require("./_lib/flows");
const { enqueueFlow, cancelFlow } = require("./_lib/queue");

const AREA_URL = "https://www.aformulabr.com.br/a-formula-mais";

// P2 da régua institucional. O resetLink é a função do e-mail — vem antes de qualquer conteúdo.
// Reply-To no farmacêutico responsável (REPLY_TO_PRESCRITOR), não no SAC: régua de prescritor é
// par-a-par, e mandar a resposta dele pra central é exatamente o que o Tilt promete não fazer.
function sendApprovalEmail(to, nome, resetLink, dados) {
  const m = approvalPrescriber(nome, resetLink, dados);
  return sendMail(to, m.subject, m.text, m.html, process.env.REPLY_TO_PRESCRITOR, null, { fromNome: "A Fórmula Mais" });
}

async function marcarVisto({ db, ref, em, adminEmail }) {
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref), d = (s.exists && s.data()) || {}, troca = d.trocaRegistro;
    if (!troca) return d.registroVisto && d.registroVisto.em === em ? { repetida: true } : { erro: "este aviso não existe mais; confira a lista de novo" };
    if (troca.em !== em) return { erro: "o médico alterou o registro de novo; confira a lista" };
    tx.set(ref, { trocaRegistro: null, registroVisto: { em, por: adminEmail, vistoEm: new Date().toISOString() } }, { merge: true });
    return {};
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const adminEmail = await verifyAdmin(req);
  if (!adminEmail && req.adminIndisponivel) return res.status(503).json({ ok: false, error: "unavailable" }); // banco fora não é falta de acesso
  if (!adminEmail) return res.status(403).json({ ok: false, error: "not-admin" });

  let body;
  try { body = (typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body) || {}; }
  catch (_) { return res.status(400).json({ ok: false, error: "json" }); }
  const id = String(body.id || "");
  const action = ["approve", "reject", "registro-visto"].includes(body.action) ? body.action : null;
  const deRegistro = action === "registro-visto";
  if (!id || id.includes("/") || !action || (deRegistro && (typeof body.em !== "string" || !body.em))) return res.status(400).json({ ok: false, error: "validation" });

  const db = getDb();
  const ref = db.collection("prescribers").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ ok: false, error: "not-found" });
  const p = snap.data();
  if (!p.email) return res.status(422).json({ ok: false, error: "missing-email" });

  if (deRegistro) {
    try {
      const r = await marcarVisto({ db, ref, em: body.em, adminEmail });
      return r.erro ? res.status(409).json({ ok: false, error: r.erro }) : res.status(200).json({ ok: true, status: "visto", ...r });
    } catch (e) {
      console.error("[decide] registro visto: falhou:", id, e && e.code);
      return res.status(500).json({ ok: false, error: "não foi possível gravar; tente de novo" });
    }
  }

  if (action === "reject") {
    const recusado = { status: "rejected", decidedBy: adminEmail, decidedAt: FieldValue.serverTimestamp() };
    const accRef = db.collection("prescriber_access").doc(p.email);
    try {
      const [acc, mesmos] = await Promise.all([
        accRef.get(), db.collection("prescribers").where("email", "==", p.email).get(),
      ]);
      const aprovados = mesmos.docs.filter((d) => d.id !== id && d.data().status === "approved");
      if (aprovados.length) {
        const dono = acc.exists ? (acc.data() || {}).prescriberId : null;
        if (acc.exists && !aprovados.some((d) => d.id === dono)) { // o acesso apontava para o recusado: passa ao que segue aprovado
          await accRef.set({ prescriberId: aprovados[0].id, nome: aprovados[0].data().nome || "" }, { merge: true });
        }
        await ref.update(recusado);
        return res.status(200).json({ ok: true, status: "rejected", acessoMantido: true });
      }
      await accRef.delete(); // é este documento que libera a área: sem ele, o acesso cai na hora
    } catch (e) {
      console.error("[decide] recusa: falha ao remover acesso:", id, e && e.code);
      return res.status(500).json({ ok: false, error: "não foi possível remover o acesso; tente de novo" });
    }
    try {
      const u = await admin.auth().getUserByEmail(p.email);
      await admin.auth().updateUser(u.uid, { disabled: true });
      // Invalida os ID tokens já emitidos — sem isso, um prescritor logado seguiria válido por até 1h.
      await admin.auth().revokeRefreshTokens(u.uid);
    } catch (e) {
      if (!e || e.code !== "auth/user-not-found") { // nunca criado = ok; qualquer outro erro precisa aparecer
        console.error("[decide] recusa: falha ao desativar usuário:", id, e && e.code);
        return res.status(500).json({ ok: false, error: "não foi possível desativar o login; tente de novo" });
      }
    }
    await ref.update(recusado);
    // Recusado não recebe P3–P6. Sem isto, quem foi reprovado continuaria recebendo conteúdo
    // técnico da Área do Prescritor por 21 dias.
    await cancelFlow(db, { flow: "P", email: p.email, motivo: "cadastro-recusado" })
      .catch((e) => console.error("[decide] cancelFlow falhou:", id, e && e.code));
    return res.status(200).json({ ok: true, status: "rejected" });
  }

  // approve
  const reenviar = body.reenviar === true;
  if (reenviar) {
    const acc = await db.collection("prescriber_access").doc(p.email).get();
    if (p.status !== "approved" || !acc.exists) return res.status(409).json({ ok: false, error: "este cadastro não tem acesso ativo; recuse e aprove de novo" });
  }
  let user;
  try { user = await admin.auth().getUserByEmail(p.email); }
  catch (_) {
    // Senha temporária aleatória (nunca exibida — o acesso é sempre via link de reset). crypto p/ material de credencial.
    const tempPw = "Af1!" + crypto.randomBytes(18).toString("base64url");
    try {
      user = await admin.auth().createUser({ email: p.email, displayName: p.nome, password: tempPw });
    } catch (e) {
      // Corrida (dois approve simultâneos): o outro já criou → segue idempotente.
      if (e.code === "auth/email-already-exists") user = await admin.auth().getUserByEmail(p.email);
      else {
        console.error("[decide] aprovação: falha ao criar usuário:", id, e && e.code);
        return res.status(500).json({ ok: false, error: e && e.code === "auth/invalid-email" ? "o e-mail do cadastro é inválido" : "não foi possível criar o login; tente de novo" });
      }
    }
  }
  // Conta que já existia sem e-mail confirmado pode ter sido criada por terceiro com o e-mail do médico:
  // a senha dela deixa de valer e as sessões caem. O link de senha (que vai para o e-mail) confirma o dono.
  if (!user.emailVerified) {
    await admin.auth().updateUser(user.uid, { password: "Af1!" + crypto.randomBytes(18).toString("base64url") });
    await admin.auth().revokeRefreshTokens(user.uid);
  }
  if (user.disabled) await admin.auth().updateUser(user.uid, { disabled: false });

  if (!reenviar) {
    await db.collection("prescriber_access").doc(p.email).set({
      uid: user.uid, prescriberId: id, nome: p.nome,
      approvedBy: adminEmail, approvedAt: FieldValue.serverTimestamp(),
    });
    await ref.update({ status: "approved", uid: user.uid, decidedBy: adminEmail, decidedAt: FieldValue.serverTimestamp() });
  }

  // continueUrl → depois de definir a senha, o prescritor volta pra área do site. Só funciona se o
  // domínio estiver nos "Authorized domains" do Firebase; se não estiver, cai pro link padrão (que funciona).
  let resetLink;
  try { resetLink = await admin.auth().generatePasswordResetLink(p.email, { url: AREA_URL }); }
  catch (e) {
    console.error("[decide] resetLink com continueUrl falhou (dominio nao autorizado?):", e && e.code);
    try { resetLink = await admin.auth().generatePasswordResetLink(p.email); }
    catch (x) {
      console.error("[decide] resetLink falhou:", id, x && x.code);
      return res.status(500).json({ ok: false, error: "o acesso está liberado, mas o link de senha não pôde ser gerado; use Reenviar link de senha" });
    }
  }
  if (resetLink) resetLink = linkNovaSenha(resetLink); // página própria de criar senha
  const emailSent = await sendApprovalEmail(p.email, p.nome, resetLink, {
    conselho: p.conselho, conselhoNumero: p.conselhoNumero, uf: p.uf,
  }).catch(() => false);
  if (reenviar) return res.status(200).json({ ok: true, status: "approved", emailSent, resetLink });

  // Régua P (P3 a P6) conta da APROVAÇÃO, não do cadastro: antes de ter acesso, nada do conteúdo
  // técnico faz sentido. P4 é pulado automaticamente se o cadastro não trouxe especialidade.
  await enqueueFlow(db, {
    flow: "P", steps: FLOWS.P, email: p.email,
    dados: {
      nome: p.nome, email: p.email, conselho: p.conselho, conselhoNumero: p.conselhoNumero,
      uf: p.uf, especialidade: p.especialidade || null, cidade: p.cidade || null,
    },
    startAt: new Date(),
  }).catch((e) => console.error("[decide] enqueue falhou:", e && e.message));

  return res.status(200).json({ ok: true, status: "approved", emailSent, resetLink });
};
