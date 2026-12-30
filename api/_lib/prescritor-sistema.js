// /api/prescritor-sistema — área logada do prescritor (lâminas, fórmulas, perfil, consultório).
// Entrada: header Authorization: Bearer <Firebase ID token> (prescritor aprovado ou admin).
//   GET  ?img=NN-P → página P da lâmina NN (webp).
//   GET           → JSON { ok, perfil, versao, laminas, minhas }. perfil.consultorioCompleto diz se o 2º cadastro foi feito.
//   GET  ?versao=X → se X for a versão atual das lâminas, vem laminasIguais:true no lugar de laminas.
//   POST {favorita:"u:538"|"p:<id>"|""} → farmácia favorita.
//   POST {envio:{para,destino,paciente,pdf}} → receita em PDF por e-mail (ver enviarReceita).
//   POST {perfil:{...}} → grava só as chaves enviadas (ver PERFIL); devolve os valores normalizados.
//   POST {foto|logo:"data:image/...;base64,..."|""} → imagem do perfil ("" apaga).
//   POST {registro:{nome,conselho,conselhoNumero,uf}} → troca nome/registro na hora. Mudou só o nome: livre.
//        Mudou conselho, número ou UF: vale na hora e o painel admin é avisado (trocaRegistro).
//   POST {tutorial:true} → marca que o tutorial já abriu nesta conta.
//   POST {guia:"prescrever"} → idem, para o guia curto de uma tela (lista em GUIAS).
//   POST {consultorio:{...}} → grava os dados do consultório (2ª etapa do cadastro, feita dentro da ferramenta).
// Erros: 401 token ausente/inválido · 403 sem acesso · 400 dados inválidos · 404 imagem inexistente.
// Gravação: só no PRÓPRIO cadastro (prescribers/{prescriberId}); admin sem cadastro grava em
// prescriber_profiles/{email}. Foto e logo ficam em prescriber_midia/{email}. O conteúdo técnico vem de arquivos do deploy, nunca de URL pública
// (fórmula manipulada não pode ficar aberta ao público — RDC 67/2007, 5.14).
const crypto = require("crypto");
const { getDb, admin, FieldValue, sendMail, notify } = require("./backend");
const { geoDoCep, unidadeParaReceita, EMAIL_ESTRITO } = require("./unidade");
const { receitaEmAnexo, SITE } = require("./emails");
const { linkDoPdf } = require("./arquivos");

// Conteúdo técnico no Firestore (o repositório é PÚBLICO — fórmula e lâmina nunca vão para o git):
//   prescriber_laminas/{NN}     → lâmina com fórmulas e tags   (coleção fechada nas rules; só admin SDK lê)
//   prescriber_paginas/{NN-P}   → página da lâmina em webp base64
// Cache em memória por instância (10 min) para economizar leituras.
// Guarda a PROMESSA: pedidos simultâneos dividem a mesma leitura. Falha não fica em cache.
let CACHE = { t: 0, p: null };
function laminas(db) {
  if (CACHE.p && Date.now() - CACHE.t < 10 * 60 * 1000) return CACHE.p;
  const p = db.collection("prescriber_laminas").get().then((snap) => {
    const lista = snap.docs.map((d) => d.data()).sort((a, b) => String(a.n).localeCompare(String(b.n)));
    return { lista, versao: crypto.createHash("sha256").update(estavel(lista)).digest("hex").slice(0, 12) };
  });
  const novo = { t: Date.now(), p };
  CACHE = novo;
  p.catch(() => { if (CACHE === novo) CACHE = { t: 0, p: null }; });
  return p;
}
// JSON com chaves em ordem: a mesma lâmina dá sempre o mesmo hash, em qualquer instância.
const estavel = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.keys(x).sort().reduce((o, k) => { o[k] = x[k]; return o; }, {}) : x));
const GUIAS = ["prescrever", "criar", "pacientes", "receituario"];
const CAMPOS = ["cep", "endereco", "numero", "complemento", "bairro", "cidadeConsultorio", "ufEndereco", "telConsultorio", "emailReceita"];

async function quem(req) {
  const authz = req.headers.authorization || "";
  const token = authz.startsWith("Bearer ") ? authz.slice(7) : null;
  if (!token) return { code: 401 };
  const db = getDb();
  if (!db) return { code: 500 };
  // Só na partida a frio: a leitura das lâminas anda junto com a checagem do token. Nada é devolvido
  // sem permissão, e o cache limita isto a 1 leitura por instância a cada 10 min.
  if (req.method === "GET" && !(req.query && req.query.img) && token.split(".").length === 3) laminas(db).catch(() => {});
  let decoded;
  try { decoded = await admin.auth().verifyIdToken(token); } catch (_) { return { code: 401 }; }
  const email = (decoded.email || "").toLowerCase();
  // Sem e-mail confirmado, qualquer um poderia se cadastrar no Firebase com o endereço de outra pessoa.
  if (!email || decoded.email_verified !== true) return { code: 403 };
  const [acc, adm] = await Promise.all([
    db.collection("prescriber_access").doc(email).get(),
    db.collection("admins").doc(email).get(),
  ]);
  if (!acc.exists && !adm.exists) return { code: 403 };
  // TRAVA DO PILOTO: o sistema só liga para admins do site ou e-mails em PRESCRITOR_PILOTO (separados por vírgula).
  // Todo o resto recebe 403 "piloto" e a página mostra a área do prescritor exatamente como era antes.
  const piloto = String(process.env.PRESCRITOR_PILOTO || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  // 23/11/2026: piloto encerrado — sistema liberado para todo prescritor aprovado (lista mantida só como registro).
  void piloto;
  const access = acc.exists ? acc.data() || {} : {};
  const ref = access.prescriberId ? db.collection("prescribers").doc(access.prescriberId) : db.collection("prescriber_profiles").doc(email);
  return { code: 200, db, email, access, ref };
}

function limpar(c) {
  const t = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const o = {
    cep: t(c.cep, 9).replace(/[^0-9-]/g, ""), endereco: t(c.endereco, 200), numero: t(c.numero, 20), complemento: t(c.complemento, 120),
    bairro: t(c.bairro, 120), cidadeConsultorio: t(c.cidadeConsultorio, 120), ufEndereco: t(c.ufEndereco, 2).toUpperCase(),
    telConsultorio: t(c.telConsultorio, 40), emailReceita: t(c.emailReceita, 200).toLowerCase(),
  };
  const ok = o.cep.replace(/\D/g, "").length === 8 && o.endereco && o.numero && o.bairro && o.cidadeConsultorio && /^[A-Z]{2}$/.test(o.ufEndereco) &&
    o.telConsultorio.replace(/\D/g, "").length >= 10 && (!o.emailReceita || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.emailReceita));
  return ok ? o : null;
}

// ── Geolocalização do consultório ──
// Fica no cadastro como geo {lat,lng,precisao,cep,definitivo,em}; a tela recebe só os 3 primeiros.
const soDigitos = (s) => String(s || "").replace(/\D/g, "");
const comPrazo = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms, null))]);
async function calcularGeo(cep, opts) {
  const g = await geoDoCep(cep, opts).catch(() => null);
  return g ? { ...g, cep: soDigitos(cep), em: Date.now() } : null;
}
const geoPublico = (g) => (g && Number.isFinite(g.lat) && Number.isFinite(g.lng) ? { lat: g.lat, lng: g.lng, precisao: g.precisao } : null);
// Perfil antigo (ou recém-aprovado): calcula 1 vez e grava. Serviço fora do ar → fica a cidade e
// tenta de novo só no dia seguinte, para não pagar o prazo em toda abertura.
async function geoDoPerfil(q, d) {
  const cep = soDigitos(d.cep), g = d.geo;
  if (cep.length !== 8) return null;
  if (g && g.cep === cep && (g.definitivo || Date.now() - (g.em || 0) < 24 * 60 * 60 * 1000)) return geoPublico(g);
  try {
    const novo = await calcularGeo(cep, { prazoMs: 700, completo: false });
    if (!novo) return null;
    await comPrazo(q.ref.set({ geo: novo }, { merge: true }).catch((e) => console.error("[sistema] gravar geo falhou:", e && e.code)), 400);
    return geoPublico(novo);
  } catch (_) { return null; }
}

// ── Envio da receita por e-mail ──
// PRIVACIDADE: PDF, nome do paciente e e-mail de destino nunca vão para banco nem log. prescriber_envios
// guarda só médico, canal, destino (id da unidade ou "email") e data; prescriber_envios_dia, a contagem.
const PDF_MAX = 2.5 * 1024 * 1024, ENVIOS_DIA = 60;
// Texto de campo: string, tamanho dentro do limite, sem quebra de linha nem caractere de controle. null = inválido.
function campo(v, max) {
  if (typeof v !== "string" || /[\u0000-\u001f\u007f\u2028\u2029]/.test(v)) return null;
  const s = v.trim();
  return s.length <= max ? s : null;
}
async function enviarReceita(q, e) {
  const nao = (code, error) => ({ code, error });
  if (!e || typeof e !== "object") return nao(400, "validation");
  const { para } = e, dest = e.destino && typeof e.destino === "object" ? e.destino : {};
  const paciente = campo(e.paciente, 120);
  if ((para !== "farmacia" && para !== "paciente") || !paciente || /:\/\/|www\.|[\/@<>]/i.test(paciente)) return nao(400, "validation"); // link no nome viraria golpe com o e-mail da marca

  let to, destinoNome = "", registro;
  if (dest.tipo === "unidade" && para === "farmacia") {
    const u = await unidadeParaReceita(dest.id);
    if (!u) return nao(400, "unidade");
    to = u.email; destinoNome = u.nome; registro = String(u.id);
  } else if (dest.tipo === "email") {
    to = campo(dest.email, 200); destinoNome = campo(dest.nome == null ? "" : dest.nome, 120); registro = "email";
    if (!to || !EMAIL_ESTRITO.test(to) || destinoNome === null) return nao(400, "validation");
  } else return nao(400, "validation");

  if (suspeito(destinoNome)) destinoNome = ""; // nome digitado pelo médico: com link, sai sem o nome

  if (typeof e.pdf !== "string") return nao(400, "pdf");
  if (e.pdf.length > Math.ceil(PDF_MAX / 3) * 4) return nao(413, "pdf");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(e.pdf)) return nao(400, "pdf");
  const pdf = Buffer.from(e.pdf, "base64");
  if (pdf.length > PDF_MAX) return nao(413, "pdf");
  if (pdf.subarray(0, 4).toString("latin1") !== "%PDF") return nao(400, "pdf");

  const p = await q.ref.get(), d = p.exists ? p.data() || {} : {};
  const medico = d.nome || q.access.nome;
  if (!medico || !d.conselho || !d.conselhoNumero) return nao(400, "perfil"); // receita sem prescritor identificado não sai

  // chave = um envio da tela. A resposta pode se perder no caminho; repetir com a mesma chave não manda em dobro.
  const chave = typeof e.chave === "string" && /^[a-z0-9-]{8,60}$/.test(e.chave) ? e.chave : null;
  const dia = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD
  const cota = q.db.collection("prescriber_envios_dia").doc(`${q.email}_${dia}`);
  const somar = (n) => q.db.runTransaction(async (tx) => {
    const s = await tx.get(cota), total = (s.exists && s.data().total) || 0, chaves = { ...((s.exists && s.data().chaves) || {}) };
    const c = chave && chaves[chave];
    if (n > 0 && c) {
      if (c.ok) return "ja";
      if (Date.now() - c.em < 90 * 1000) return "andamento";
    }
    if (n > 0 && total >= ENVIOS_DIA) return "limite";
    if (chave) { if (n > 0) chaves[chave] = { em: Date.now() }; else if (n < 0) delete chaves[chave]; else chaves[chave] = { em: Date.now(), ok: true }; }
    tx.set(cota, { medico: q.email, dia, total: Math.max(0, total + (n > 0 && c ? 0 : n)), chaves });
    return "";
  });
  const vaga = await somar(1);
  if (vaga === "ja") return { code: 200, em: new Date().toISOString(), copia: false };
  if (vaga) return vaga === "limite" ? nao(429, "limite") : nao(409, "andamento");

  const m = receitaEmAnexo({ canal: para, medico, dados: d, paciente, destinoNome, unidade: dest.tipo === "unidade" });
  const attachments = [{ filename: `receita-${dia}.pdf`, content: pdf, contentType: "application/pdf" }];
  const saiu = await sendMail(to, m.subject, m.text, m.html, q.email, null, {
    attachments,
    fromNome: "A Fórmula Mais",
    sigilo: true,
  }).catch(() => false);
  if (!saiu) {
    await somar(-1).catch(() => {}); // o que não saiu não gasta a cota
    return nao(502, "email");
  }
  if (chave) await somar(0).catch(() => {}); // marca como enviado
  // Já saiu: falha no registro não pode virar erro na tela (o médico enviaria de novo).
  await q.db.collection("prescriber_envios").add({ medico: q.email, canal: para, destino: registro, em: FieldValue.serverTimestamp() })
    .catch((x) => console.error("[sistema] registro de envio falhou:", x && x.code));
  // Cópia para o e-mail da conta do médico, em mensagem separada (quem recebe a receita não vê a cópia).
  // Se só a cópia falhar, o envio continua valendo e a tela não promete a cópia.
  let copia = false;
  if (to.toLowerCase() !== q.email.toLowerCase()) {
    const c = receitaEmAnexo({ canal: "copia", medico, dados: d, paciente, destinoNome: para === "paciente" ? "" : destinoNome || to });
    copia = await sendMail(q.email, c.subject, c.text, c.html, null, null, { attachments, fromNome: "A Fórmula Mais", sigilo: true }).catch(() => false);
  }
  return { code: 200, em: new Date().toISOString(), copia: !!copia };
}

// ── Perfil editável ──
// Cada regra devolve o valor normalizado ou null (inválido). Map, e não objeto: chave vinda do navegador
// ("__proto__", "constructor") não pode achar nada herdado.
function site(v) {
  let s = campo(v, 200);
  if (!s) return s; // "" limpa; null é inválido
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`; // "www.clinica.com.br"
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password && u.hostname.includes(".") && u.href.length <= 200 ? u.href : null;
  } catch (_) { return null; }
}
const PERFIL = new Map([
  ["tratamento", (v) => (["", "Dr.", "Dra."].includes(v) ? v : null)],
  ["nomeExibicao", (v) => campo(v, 80)],
  ["bio", (v) => {
    if (typeof v !== "string") return null;
    const s = v.replace(/\r\n?/g, "\n").replace(/\t/g, " ").trim();
    return campo(s.replace(/\n/g, " "), 280) === null ? null : s;
  }],
  ["especialidade", (v) => campo(v, 120) || null],
  ["rqe", (v) => campo(v, 20)],
  ["telefone", (v) => { const s = campo(v, 40); return s && soDigitos(s).length < 10 ? null : s; }],
  ["instagram", (v) => { // aceita "@nome" e o link colado do perfil
    const s = typeof v === "string" ? v.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^@/, "") : null;
    return s !== null && /^[A-Za-z0-9._]{0,40}$/.test(s) ? s : null;
  }],
  ["site", site],
]);
function limparPerfil(p) {
  const chaves = p && typeof p === "object" && !Array.isArray(p) ? Object.keys(p) : [];
  if (!chaves.length) return { campo: "perfil" };
  const dados = {};
  for (const k of chaves) {
    const v = PERFIL.has(k) ? PERFIL.get(k)(p[k]) : null;
    if (v === null) return { campo: k.slice(0, 40) };
    dados[k] = v;
  }
  return { dados };
}

const MIDIA_MAX = { foto: 80 * 1024, logo: 200 * 1024 };
const ASSINATURA = {
  png: (b) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
  jpeg: (b) => b.subarray(0, 3).toString("hex") === "ffd8ff",
  webp: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};
// Devolve { code } no erro ou { v } com a data URL refeita a partir dos bytes conferidos.
function limparImagem(v, max) {
  if (v === "") return { v };
  if (typeof v !== "string") return { code: 400 };
  if (v.length > Math.ceil(max / 3) * 4 + 30) return { code: 413 }; // 30 = folga do cabeçalho "data:image/...;base64,"
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  if (!m) return { code: 400 };
  const b = Buffer.from(m[2], "base64");
  if (b.length > max) return { code: 413 };
  return ASSINATURA[m[1]](b) ? { v: `data:image/${m[1]};base64,${b.toString("base64")}` } : { code: 400 };
}

// ── Nome e registro profissional ──
// Regra única do cadastro público e da troca pelo perfil.
const REGISTRO = ["nome", "conselho", "conselhoNumero", "uf"];
function limparRegistro(b) {
  const t = (v, n) => String(typeof v === "string" || typeof v === "number" ? v : "")
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim().slice(0, n).trim();
  if (String(b.conselhoNumero || "").trim().length > 20) return null; // número cortado viraria outro registro
  const o = { nome: t(b.nome, 200), conselho: t(b.conselho, 20), conselhoNumero: t(b.conselhoNumero, 20), uf: t(b.uf, 2).toUpperCase() };
  return o.nome && o.conselho && o.conselhoNumero && /^[A-Z]{2}$/.test(o.uf) ? o : null;
}
const regTexto = (r) => `${r.nome}, ${r.conselho} ${r.conselhoNumero}/${r.uf}`;
// O que vale sem revisão e aparece nos e-mails de receita: link viraria golpe com o e-mail da marca.
// \p{Cf} = caracteres invisíveis e inversores de texto.
const suspeito = (v) => /:\/\/|www\.|[\/@<>]|\p{Cf}|\.(com|net|org|br|io|info|app|link|site|online|xyz|ly|shop|store|club|dev)(?![\p{L}\d])/iu.test(v);
async function trocarRegistro(q, pedido) {
  const novo = limparRegistro(pedido && typeof pedido === "object" ? pedido : {});
  if (!novo) return { code: 400, error: "validation" };
  if (!q.access.prescriberId) return { code: 409, error: "sem-cadastro" }; // admin sem cadastro de prescritor
  const accRef = q.db.collection("prescriber_access").doc(q.email);
  const r = await q.db.runTransaction(async (tx) => {
    const [s, acc] = await Promise.all([tx.get(q.ref), tx.get(accRef)]);
    // Acesso revogado ou passado a outro cadastro depois da checagem de entrada: não grava nada.
    if (!acc.exists || (acc.data() || {}).prescriberId !== q.access.prescriberId) return { code: 403, error: "auth" };
    if (!s.exists) return { code: 409, error: "sem-cadastro" };
    const d = s.data() || {};
    const atual = { nome: d.nome || q.access.nome || "", conselho: d.conselho || "", conselhoNumero: d.conselhoNumero || "", uf: d.uf || "" };
    if (REGISTRO.every((k) => novo[k] === atual[k])) return { code: 400, error: "igual" };
    // Só o que mudou: cadastro antigo com "12345/SP" no número continua podendo trocar o nome.
    if (REGISTRO.some((k) => novo[k] !== atual[k] && suspeito(novo[k])) || !/\p{L}/u.test(novo.nome)) return { code: 400, error: "validation" };
    const mudouRegistro = ["conselho", "conselhoNumero", "uf"].some((k) => novo[k] !== atual[k]);
    const em = new Date().toISOString(), aberto = d.trocaRegistro || null;
    // Várias trocas antes de a equipe ver viram um aviso só, que compara com o último registro já visto.
    const trocaRegistro = mudouRegistro ? { em, anterior: aberto ? aberto.anterior : atual } : aberto;
    // 1 e-mail por hora e por médico; o painel mostra sempre.
    const avisar = mudouRegistro && !(Date.now() - (d.registroAvisoEm || 0) < 60 * 60 * 1000);
    tx.set(q.ref, {
      ...novo, trocaRegistro, pendente: null, pendenteRecusado: null,
      ...(mudouRegistro ? { registroHistorico: [...(d.registroHistorico || []), { em, anterior: atual, novo }].slice(-50) }
        : { nomeHistorico: [...(d.nomeHistorico || []), { em, anterior: atual.nome, novo: novo.nome }].slice(-20) }),
      ...(avisar ? { registroAvisoEm: Date.now() } : {}),
    }, { merge: true });
    if (novo.nome !== atual.nome) tx.set(accRef, { nome: novo.nome }, { merge: true });
    return { code: 200, atual, avisar, registroNovo: !!trocaRegistro };
  });
  if (r.avisar) {
    const saiu = await notify(`[Prescritor] Registro alterado: ${r.atual.nome}`,
      `Antes: ${regTexto(r.atual)}\nAgora: ${regTexto(novo)}\nE-mail: ${q.email}\n\nA troca já está valendo. Conferir e marcar como vista: ${SITE}/admin (menu Prescritores).`)
      .catch((e) => { console.error("[sistema] aviso de registro falhou:", e && e.code); return false; });
    if (!saiu) await q.ref.set({ registroAvisoEm: 0 }, { merge: true }).catch(() => {}); // não saiu: a próxima troca tenta de novo
  }
  return { ...r, novo };
}

const MAX_MINHAS = 300;
// Texto maior que o limite recusa a gravação: cortar mudaria a dose ou a posologia sem o médico ver.
function limparMinhas(lista) {
  if (!Array.isArray(lista) || lista.length > MAX_MINHAS) return null;
  let longo = false;
  const t = (v, n) => { const s = String(v == null ? "" : v).trim(); if (s.length > n) longo = true; return s; };
  const out = [];
  for (const f of lista) {
    if (!f || typeof f !== "object") return null;
    const comp = (Array.isArray(f.componentes) ? f.componentes : []).filter(Boolean)
      .map((c) => ({ ativo: t(c.ativo, 200), dose: t(c.dose, 120) })).filter((c) => c.ativo);
    if (comp.length > 40) return null;
    const o = { id: t(f.id, 40), nome: t(f.nome, 160), indicacao: t(f.indicacao, 300), forma: t(f.forma, 80), via: t(f.via, 40),
      componentes: comp, quantidade: t(f.quantidade, 200), posologia: t(f.posologia, 1500),
      tags: (Array.isArray(f.tags) ? f.tags : []).slice(0, 12).map((x) => String(x == null ? "" : x).trim().slice(0, 40).toLowerCase()).filter(Boolean), criadaEm: t(f.criadaEm, 30) };
    if (longo || !/^[a-z0-9-]{4,40}$/.test(o.id) || o.nome.length < 3 || !comp.length) return null;
    out.push(o);
  }
  return out;
}

const MAX_PACIENTES = 3000;
// Só o cadastro do paciente (identificação e contato) vai para a conta. Observações e histórico de receitas
// são dado de saúde: ficam no navegador do médico e não chegam aqui. Campo fora do padrão recusa a gravação.
function limparPacientes(lista) {
  if (!Array.isArray(lista) || lista.length > MAX_PACIENTES) return null;
  const out = [], vistos = new Set();
  for (const p of lista) {
    if (!p || typeof p !== "object") return null;
    const t = (v) => String(v == null ? "" : v).trim();
    const o = { id: t(p.id), nome: t(p.nome), cpf: t(p.cpf), nascimento: t(p.nascimento), telefone: t(p.telefone), email: t(p.email) };
    if (!/^[a-z0-9-]{4,40}$/.test(o.id) || vistos.has(o.id)) return null;
    if (o.nome.length < 2 || o.nome.length > 160 || /[\u0000-\u001f\u007f]/.test(o.nome)) return null;
    if (!/^\d{0,11}$/.test(o.cpf) || !/^(\d{4}-\d{2}-\d{2})?$/.test(o.nascimento) || !/^\d{0,20}$/.test(o.telefone)) return null;
    if (o.email.length > 160 || /[\s<>"\u0000-\u001f]/.test(o.email)) return null;
    vistos.add(o.id); out.push(o);
  }
  return out;
}

// Banco fora do ar vira 503 com texto, nunca resposta pela metade: perfil sem registro faria sair receita sem o
// número do conselho, e lista vazia faria a tela dizer que o médico não tem fórmulas.
module.exports = async (req, res) => {
  try { return await atender(req, res); }
  catch (e) {
    console.error("[sistema] falhou:", (e && (e.code || e.message)) || "?");
    if (!res.headersSent) return res.status(503).json({ ok: false, error: "banco" });
  }
};
async function atender(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const q = await quem(req);
  if (q.code !== 200) return res.status(q.code).json({ ok: false, error: q.piloto ? "piloto" : "auth" });

  if (req.method === "POST") {
    let body;
    try { body = (typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body) || {}; }
    catch (_) { return res.status(400).json({ ok: false, error: "json" }); }
    if (body.envio !== undefined) {
      const r = await enviarReceita(q, body.envio);
      return res.status(r.code).json(r.code === 200 ? { ok: true, em: r.em, copia: r.copia } : { ok: false, error: r.error });
    }
    if (body.favorita !== undefined) {
      const f = body.favorita;
      if (typeof f !== "string" || !/^(u:\d{1,9}|p:[A-Za-z0-9_-]{1,60})?$/.test(f)) return res.status(400).json({ ok: false, error: "validation" });
      await q.ref.set({ favorita: f }, { merge: true });
      return res.status(200).json({ ok: true });
    }
    if (body.perfil !== undefined) {
      const p = limparPerfil(body.perfil);
      if (!p.dados) return res.status(400).json({ ok: false, error: "validation", campo: p.campo });
      // telefoneDigits (trava de duplicado do cadastro público) não muda aqui: senão um médico poderia
      // digitar o número de outra pessoa e impedir o cadastro dela.
      await q.ref.set(p.dados, { merge: true });
      return res.status(200).json({ ok: true, perfil: p.dados });
    }
    if (body.foto !== undefined || body.logo !== undefined) {
      const nova = {};
      for (const k of ["foto", "logo"]) {
        if (body[k] === undefined) continue;
        const i = limparImagem(body[k], MIDIA_MAX[k]);
        if (i.code) return res.status(i.code).json({ ok: false, error: i.code === 413 ? "tamanho" : "validation", campo: k });
        nova[k] = i.v;
      }
      await q.db.collection("prescriber_midia").doc(q.email).set({ ...nova, em: FieldValue.serverTimestamp() }, { merge: true });
      return res.status(200).json({ ok: true });
    }
    if (body.registro !== undefined) {
      const r = await trocarRegistro(q, body.registro);
      return res.status(r.code).json(r.code === 200 ? { ok: true, registro: r.novo, registroNovo: r.registroNovo } : { ok: false, error: r.error });
    }
    if (body.pacientes !== undefined) {
      const m = limparPacientes(body.pacientes);
      if (!m) return res.status(400).json({ ok: false, error: "validation" });
      if (Buffer.byteLength(JSON.stringify(m)) > 700000) return res.status(413).json({ ok: false, error: "tamanho" }); // teto do documento no Firestore: 1 MiB
      // revPac = versão que a tela tinha. Outro aparelho gravou depois: devolve 409 com a lista atual, e a tela junta as duas.
      const alvo = q.db.collection("prescriber_pacientes").doc(q.email);
      const r = await q.db.runTransaction(async (tx) => {
        const d = await tx.get(alvo), atual = d.exists ? d.data() : {}, rev = atual.rev || 0;
        if (!Number.isInteger(body.revPac) || body.revPac !== rev) return { velho: true, rev, pacientes: atual.itens || [] };
        tx.set(alvo, { itens: m, rev: rev + 1, em: FieldValue.serverTimestamp() });
        return { rev: rev + 1 };
      });
      if (r.velho) return res.status(409).json({ ok: false, error: "rev", rev: r.rev, pacientes: r.pacientes });
      return res.status(200).json({ ok: true, total: m.length, rev: r.rev });
    }
    if (body.minhas) {
      const m = limparMinhas(body.minhas);
      if (!m) return res.status(400).json({ ok: false, error: "validation" });
      if (Buffer.byteLength(JSON.stringify(m)) > 700000) return res.status(413).json({ ok: false, error: "tamanho" }); // teto do documento no Firestore: 1 MiB
      // rev = versão da lista que a tela tinha. Se outro aparelho gravou depois, devolve 409 com a lista atual em vez de apagar.
      const alvo = q.db.collection("prescriber_minhas").doc(q.email);
      const r = await q.db.runTransaction(async (tx) => {
        const s = await tx.get(alvo), atual = s.exists ? s.data() : {}, rev = atual.rev || 0;
        if (Number.isInteger(body.rev) && body.rev !== rev) return { velho: true, rev, minhas: atual.itens || [] };
        tx.set(alvo, { itens: m, rev: rev + 1, em: FieldValue.serverTimestamp() });
        return { rev: rev + 1 };
      });
      if (r.velho) return res.status(409).json({ ok: false, error: "rev", rev: r.rev, minhas: r.minhas });
      return res.status(200).json({ ok: true, total: m.length, rev: r.rev });
    }
    if (body.tutorial === true) {   // tutorial aberto: não abre sozinho de novo nesta conta, em nenhum aparelho
      await q.ref.set({ tutorialEm: FieldValue.serverTimestamp() }, { merge: true });
      return res.status(200).json({ ok: true });
    }
    if (body.guia !== undefined) {   // guia de uma tela: mesma regra do tutorial
      if (!GUIAS.includes(body.guia)) return res.status(400).json({ ok: false, error: "validation" });
      await q.ref.set({ ["guia_" + body.guia]: true }, { merge: true });
      return res.status(200).json({ ok: true });
    }
    const c = limpar(body.consultorio || {});
    if (!c) return res.status(400).json({ ok: false, error: "validation" });
    const geo = await calcularGeo(c.cep, { prazoMs: 2500 }); // nunca lança; null apaga a coordenada do CEP anterior
    await q.ref.set({ ...c, geo, consultorioEm: FieldValue.serverTimestamp() }, { merge: true });
    return res.status(200).json({ ok: true, geo: geoPublico(geo) });
  }

  // PDF original da lâmina: link assinado de curta duração (o arquivo fica em bucket privado).
  const pdf = String((req.query && req.query.pdf) || "");
  if (pdf) {
    if (!/^\d{2,3}$/.test(pdf)) return res.status(404).end();
    const l = (await laminas(q.db)).lista.find((x) => String(x.n) === pdf);
    if (!l) return res.status(404).end();
    const nome = "Lamina " + l.n + " - " + String(l.titulo || "").split(/\s[–—-]\s/)[0];
    const url = await linkDoPdf(pdf, nome).catch((e) => { console.error("[laminas] link do PDF falhou:", e && e.message); return null; });
    if (!url) return res.status(404).json({ ok: false, error: "sem-pdf" });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ ok: true, url });
  }

  const img = String((req.query && req.query.img) || "");
  if (img) {
    if (!/^\d{2,3}-\d{1,3}$/.test(img)) return res.status(404).end();
    const pg = await q.db.collection("prescriber_paginas").doc(img).get();
    if (!pg.exists || !pg.data().b64) return res.status(404).end();
    res.setHeader("Content-Type", "image/webp");
    return res.status(200).send(Buffer.from(pg.data().b64, "base64"));
  }

  // Perfil: cadastro aprovado (coleção só-admin; lida aqui pelo servidor) + consultório.
  // Tudo ao mesmo tempo; só a geolocalização espera o cadastro (é dele que sai o CEP).
  let d = {}, minhas = [], minhasRev = 0, midia = null, pacientes = [], pacientesRev = 0;
  const [geo, lam] = await Promise.all([
    q.ref.get().then((p) => { if (p.exists) d = p.data() || {}; return geoDoPerfil(q, d); }),
    laminas(q.db),
    q.db.collection("prescriber_minhas").doc(q.email).get()
      .then((m) => { if (m.exists) { minhas = m.data().itens || []; minhasRev = m.data().rev || 0; } }),
    q.db.collection("prescriber_pacientes").doc(q.email).get()
      .then((m) => { if (m.exists) { pacientes = m.data().itens || []; pacientesRev = m.data().rev || 0; } }),
    comPrazo(q.db.collection("prescriber_midia").doc(q.email).get().then((m) => (m.exists && m.data()) || {}), 1500)
      .then((m) => { midia = m; }).catch(() => {}), // null = falhou ou demorou: a tela abre sem as imagens
  ]);
  const perfil = {
    nome: d.nome || q.access.nome || "", email: q.email,
    conselho: d.conselho || "", registroNumero: d.conselhoNumero || "", uf: d.uf || "", especialidade: d.especialidade || "",
    cidade: d.cidade || "", telefone: d.telefone || "",
  };
  CAMPOS.forEach((k) => { perfil[k] = d[k] || ""; });
  perfil.tutorialVisto = !!d.tutorialEm;
  perfil.guias = GUIAS.filter((g) => d["guia_" + g] === true);
  perfil.consultorioCompleto = !!(d.cep && d.endereco && d.numero && d.cidadeConsultorio);
  perfil.geo = geo;
  perfil.favorita = d.favorita || "";
  ["tratamento", "nomeExibicao", "bio", "rqe", "instagram", "site"].forEach((k) => { perfil[k] = d[k] || ""; });
  ["foto", "logo"].forEach((k) => { perfil[k] = (midia && midia[k]) || ""; });
  if (!midia) perfil.midiaFalhou = true;
  perfil.registroNovo = !!d.trocaRegistro; // trocado e ainda não visto pela equipe
  const iguais = !!(req.query && req.query.versao === lam.versao);
  return res.status(200).json({ ok: true, perfil, versao: lam.versao, ...(iguais ? { laminasIguais: true } : { laminas: lam.lista }), minhas, minhasRev, pacientes, pacientesRev });
}
module.exports.limparRegistro = limparRegistro;
