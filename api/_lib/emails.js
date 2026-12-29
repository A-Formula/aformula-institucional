// Templates dos e-mails enviados ao público. Copy da régua institucional v1 —
// spec e racional em APLICAÇÕES/clientes/a-formula/email/EMAILS-INSTITUCIONAL-v1.md
//   welcomeNewsletter()                          → N1 (opt-in na newsletter)
//   welcomePrescriber(nome, dados)               → P1 (cadastro de prescritor recebido)
//   approvalPrescriber(nome, resetLink, dados)   → P2 (aprovado — carrega o link de senha)
// Objetivo além de acolher: pedir que a pessoa ADICIONE o remetente aos contatos — melhora a
// entregabilidade de todos os e-mails futuros (aprovação de prescritor, avisos, novidades).
// Cada função retorna { subject, text, html } pro sendMail(to, subject, text, html, replyTo).
const SENDER = "no_reply@aformulabrasil.com.br";
const SAC = "sac@aformulabr.com.br";
const SITE = "https://www.aformulabr.com.br";
const AREA_URL = `${SITE}/a-formula-mais`;
const TEAL = "#008896";
const DARK = "#052c32";

const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ── Descadastro ──
// Mora aqui, e não em flows.js, porque este arquivo é o de baixo na hierarquia: flows.js importa
// emails.js, então colocar do outro lado criaria require circular.
// Token = HMAC do e-mail → link não adivinhável e ninguém descadastra terceiro.
function unsubToken(email) {
  const secret = process.env.UNSUB_SECRET || process.env.RESEND_API_KEY || "";
  if (!secret) return "";
  return require("crypto").createHmac("sha256", secret)
    .update(String(email).toLowerCase()).digest("hex").slice(0, 32);
}
function unsubUrl(email) {
  const t = unsubToken(email);
  if (!t) return "";
  return `${SITE}/api/descadastro?e=${encodeURIComponent(String(email).toLowerCase())}&t=${t}`;
}
// Rodapé de saída, em HTML e texto. Usado por todo e-mail de lista.
const unsubHtml = (url) => url
  ? `<p style="margin:18px 0 0;font-size:12px;color:#9aabab;">Não quer mais receber estes e-mails?
     <a href="${url}" style="color:#9aabab;text-decoration:underline;">Descadastrar</a>.</p>` : "";
const unsubText = (url) => url ? `\n\n---\nNão quer mais receber? ${url}` : "";

// Imagens do e-mail. PNG e JPG de propósito: o WebP do site não renderiza no Outlook.
// URL absoluta e no domínio oficial — caminho relativo não existe dentro de cliente de e-mail.
const IMG = `${SITE}/assets`;
const HEROS = {
  boasvindas: { src: `${IMG}/email-hero-boasvindas.jpg`, alt: "Chá, cápsulas e eucalipto sobre bancada de mármore" },
  formula:    { src: `${IMG}/email-hero-formula.jpg`,    alt: "Cápsulas manipuladas e vidraria de laboratório" },
  receita:    { src: `${IMG}/email-hero-receita.jpg`,    alt: "Cápsulas, água e frutas cítricas sobre mármore" },
  unidade:    { src: `${IMG}/email-hero-unidade.jpg`,    alt: "Prateleiras de uma unidade A Fórmula" },
};

// Casca comum: card branco 600px, logo real no topo, banner opcional.
// Regras de e-mail que o código respeita: tabela em vez de flex/grid, largura em atributo além do
// CSS, `display:block` na imagem (senão o Outlook deixa um vão embaixo) e ALT descritivo —
// metade dos clientes bloqueia imagem por padrão, e o e-mail tem que funcionar assim.
// "e-mail" não pode partir no hífen: vira "e-" no fim da linha no celular.
const semQuebra = (h) => h.replace(/>[^<]*</g, (s) => s.replace(/e-mails?/g, '<span style="white-space:nowrap;">$&</span>'));

function layout(bodyHtml, opts) {
  const o = opts || {};
  const hero = o.hero && HEROS[o.hero] ? HEROS[o.hero] : null;
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"></head>
<body style="margin:0;padding:0;background:#eef2f2;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f2;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e0e8e8;">

        ${o.mais ? `<!-- Faixa branca inteira dentro da imagem: no modo escuro o cliente de e-mail troca a cor do fundo, mas não mexe em imagem. -->
        <tr><td align="center" style="padding:0;background:#ffffff;text-align:center;">
          <img src="${IMG}/email-topo-mais.png" width="600" height="150" alt="A Fórmula Mais"
            style="display:block;border:0;outline:none;text-decoration:none;width:100%;max-width:600px;height:auto;
            color:${TEAL};font-size:24px;font-weight:bold;text-align:center;">
        </td></tr>` : `<tr><td style="padding:26px 32px 20px;background:#ffffff;">
          <img src="${IMG}/email-logo.png" width="168" height="43" alt="A Fórmula — Farmácia de Manipulação"
            style="display:block;border:0;outline:none;text-decoration:none;width:168px;height:auto;
            color:${TEAL};font-size:20px;font-weight:bold;">
        </td></tr>`}
        <tr><td style="height:3px;background:${TEAL};line-height:3px;font-size:0;">&nbsp;</td></tr>

        ${hero ? `<tr><td style="padding:0;">
          <img src="${hero.src}" width="600" height="250" alt="${esc(hero.alt)}"
            style="display:block;border:0;width:100%;max-width:600px;height:auto;">
        </td></tr>` : ""}

        <tr><td style="padding:32px;color:${DARK};font-size:${o.mais ? 16 : 15}px;line-height:1.65;">
          ${o.mais ? semQuebra(bodyHtml) : bodyHtml}
        </td></tr>

        ${o.pe || rodape(o.unsub, o.mais)}
      </table>
    </td></tr>
  </table>
</body></html>`;
}

// ── Rodapé ───────────────────────────────────────────────────────────────────
// Enxuto de propósito (2ª rodada de ajuste do operador): saiu a tagline e saiu o bloco de
// navegação inteiro. Sobrou o essencial — as redes, o canal de atendimento e o que a lei pede.
//
// Ícones: PNG rasterizado dos SVGs OFICIAIS de cada marca (simple-icons, CC0), renderizados a
// 88px pelo próprio Chromium. Não são desenhados à mão — a primeira tentativa foi e ficou
// amadora. Ícone em e-mail TEM que ser imagem: cliente de e-mail não renderiza SVG, não carrega
// webfont e não aplica background-image. Compositados no fundo do rodapé, sem canal alfa, porque
// cliente que achata PNG transparente contra BRANCO faria o glifo branco desaparecer.
const FOOT_BG = "#063e47";
const F_CLARO = "#cfe9e9";
// Bloco legal em BRANCO, e com a cor declarada em CADA span. Texto solto dentro de <p> é onde
// alguns clientes (Gmail no app, Outlook) aplicam a cor padrão deles e ignoram a herança do
// elemento pai — foi o que aconteceu: no meu preview aparecia claro, na caixa do operador saiu
// escuro sobre escuro. Cor herdada em e-mail não é confiável; declarar em cada nó é.
const F_LEGAL = "#ffffff";
const F_LINHA = "#0f5763";

const REDES = [
  ["instagram", "https://www.instagram.com/aformulafarmacia/", "Instagram"],
  ["facebook", "https://www.facebook.com/aformulafarmacia", "Facebook"],
  ["youtube", "https://www.youtube.com/@aformulafarmaciaa", "YouTube"],
  ["linkedin", "https://www.linkedin.com/company/aformulafarmacia/", "LinkedIn"],
];

function rodape(unsub, mais) {
  const ico = ([n, href, nome]) =>
    `<td style="padding-right:16px;"><a href="${href}" style="text-decoration:none;">
       <img src="${IMG}/email-ico-${n}.png" width="24" height="24" alt="${nome}"
         style="display:block;border:0;width:24px;height:24px;"></a></td>`;

  return `<tr><td style="padding:28px 32px 26px;background:${FOOT_BG};">

    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
      <tr>${REDES.map(ico).join("")}</tr>
    </table>

    <p style="margin:0 0 8px;font-size:14px;line-height:1.6;">
      <a href="${SITE}" style="color:#ffffff;text-decoration:none;font-weight:bold;">aformulabr.com.br</a>
    </p>

    <p style="margin:0 0 20px;color:${F_CLARO};font-size:13px;line-height:1.7;">
      <a href="mailto:${SAC}" style="color:${F_CLARO};text-decoration:underline;">${SAC}</a>
      &nbsp;·&nbsp; <span style="color:${F_CLARO};">ou responda este e-mail</span>
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
      <tr><td style="height:1px;background:${F_LINHA};line-height:1px;font-size:0;">&nbsp;</td></tr>
    </table>

    <p style="margin:0;color:${F_LEGAL};font-size:12px;line-height:1.8;">
      <span style="color:${F_LEGAL};">Você recebeu este e-mail porque ${mais ? "há um cadastro com este endereço" : "se cadastrou"} em</span>
      <a href="${SITE}" style="color:${F_LEGAL};text-decoration:none;">aformulabr.com.br</a><span style="color:${F_LEGAL};">.</span>${unsub ? `
      <a href="${unsub}" style="color:${F_LEGAL};text-decoration:underline;">Não quero mais receber</a><span style="color:${F_LEGAL};">.</span>` : ""}
      <a href="${SITE}/lgpd" style="color:${F_LEGAL};text-decoration:none;">Privacidade</a><span style="color:${F_LEGAL};">.</span><br>
      <span style="color:${F_LEGAL};">A Fórmula Serviços e Franchise Ltda &nbsp;·&nbsp; CNPJ 10.760.350/0001-00</span><br>
      <span style="color:${F_LEGAL};">Rua Tabapuã, 627 — Itaim Bibi, São Paulo/SP &nbsp;·&nbsp; © 2026</span>
    </p>
  </td></tr>`;
}

// Botão de CTA único (a régua proíbe CTA concorrente no mesmo e-mail).
function btn(href, label) {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;">
    <tr><td style="background:${TEAL};border-radius:8px;">
      <a href="${href}" style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;">${label}</a>
    </td></tr>
  </table>`;
}

// ── A Fórmula Mais (área do prescritor) ── título com a ênfase itálica da marca e botão arredondado, como no site.
const tit = (a, em) => `<h1 style="margin:0 0 16px;font-size:27px;line-height:1.2;letter-spacing:-.3px;color:${DARK};">${a}
      <em style="font-family:'Playfair Display',Georgia,'Times New Roman',serif;font-weight:normal;font-style:italic;color:${TEAL};">${em}</em></h1>`;
const btnMais = (href, label) => btn(href, label).replace("border-radius:8px", "border-radius:999px").replace("padding:14px 28px", "padding:15px 32px").replace("font-size:15px", "font-size:16px");
const previa = (t) => `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(t)}</div>`;
const linkReserva = (l) => `<p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:#5b7276;">Se o botão não funcionar, copie e cole
      este endereço no navegador:<br><span style="word-break:break-all;">${esc(l)}</span></p>`;
const MAIS_REMETENTE = { fromNome: "A Fórmula Mais" };

// Bloco reutilizável: instrução de adicionar o remetente aos contatos (anti-spam).
const addContactHtml = `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;">
    <tr><td style="background:#eef7f6;border-left:4px solid ${TEAL};border-radius:6px;padding:16px 18px;font-size:14px;color:${DARK};">
      <strong>Um pedido prático:</strong> adicione <strong>${SENDER}</strong> aos seus contatos, ou
      arraste este e-mail pra caixa <em>Principal</em>. É o que impede que o próximo caia em
      promoções ou spam.
    </td></tr>
  </table>`;

// PS — segunda seção mais lida depois do assunto. Nunca repete o CTA: acrescenta razão nova.
const ps = (t) => `<p style="margin:22px 0 0;padding-top:16px;border-top:1px solid #edf2f2;font-size:14px;color:${DARK};"><strong>PS:</strong> ${t}</p>`;

// ── N1 · Boas-vindas da NEWSLETTER ──
// A coleção guarda só {email, source, consent} → esta régua NÃO tem primeiro nome disponível.
// 🔴 Decisão do operador 2026-07-27: SEM pedir escolha de tema. Quem se inscreveu já autorizou;
// pedir de novo é fricção, e "responda com o tema" gera trabalho manual que ninguém faz.
// O e-mail agora faz três coisas e para: confirma, combina a frequência e oferece o único
// próximo passo que converte — falar com a unidade mais perto.
function welcomeNewsletter(email) {
  const subject = "Bem-vindo à A Fórmula";
  const pre = "Uma edição por semana. E o WhatsApp da unidade mais perto de você.";
  const lojas = `${SITE}/encontre-uma-loja`;
  // O PS promete que o link de saída está no pé de todas — então tem que estar no pé desta também.
  const unsub = email ? unsubUrl(email) : "";
  const text =
    `Olá!

` +
    `Sua inscrição está confirmada. Bem-vindo.

` +
    `O combinado, pra você não ter surpresa: uma edição por semana, sempre no mesmo dia. ` +
    `Nada de e-mail diário e nada de promoção disfarçada de conteúdo.

` +
    `O que vem: o que a gente aprende no balcão. Por que a mesma dose serve pra um e não pro ` +
    `outro, o que dá e o que não dá pra manipular, o que perguntar pro seu médico. Escrito por ` +
    `quem tem CRF, sem alarmismo e sem promessa de milagre.

` +
    `E se você já precisa de alguma fórmula manipulada, não precisa esperar a próxima edição: ` +
    `a unidade mais perto de você atende no WhatsApp.

` +
    `>> ENCONTRAR MINHA UNIDADE:
   ${lojas}

` +
    `Um pedido prático: adicione ${SENDER} aos seus contatos, ou arraste este e-mail pra caixa ` +
    `Principal. É o que impede que o próximo caia em promoções.

` +
    `PS: Tem uma dúvida de saúde que você nunca conseguiu resposta direta? Responde este e-mail. ` +
    `Eu levo pro farmacêutico e a resposta pode virar a próxima edição — sem citar seu nome.` +
    unsubText(unsub) + `

` +
    `A Fórmula — farmácia de manipulação em 87 cidades.`;
  const html = layout(`
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(pre)}</div>
    <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:${DARK};">Bem-vindo à A Fórmula</h1>
    <p style="margin:0 0 14px;">Sua inscrição está confirmada.</p>
    <p style="margin:0 0 14px;">O combinado, pra você não ter surpresa: <strong>uma edição por
      semana</strong>, sempre no mesmo dia. Nada de e-mail diário e nada de promoção disfarçada
      de conteúdo.</p>
    <p style="margin:0 0 14px;">O que vem é o que a gente aprende no balcão: por que a mesma dose
      serve pra um e não pro outro, o que dá e o que não dá pra manipular, o que perguntar pro seu
      médico. Escrito por quem tem CRF — sem alarmismo e sem promessa de milagre.</p>
    <p style="margin:0 0 14px;">E se você já precisa de alguma fórmula manipulada, não precisa
      esperar a próxima edição: a unidade mais perto de você atende no WhatsApp.</p>
    ${btn(lojas, "Encontrar minha unidade")}
    ${addContactHtml}
    ${ps(`Tem uma dúvida de saúde que você nunca conseguiu resposta direta? Responde este e-mail.
      Eu levo pro farmacêutico e a resposta pode virar a próxima edição — sem citar seu nome.`)}
`, { hero: "boasvindas", unsub });
  return { subject, text, html, unsub };
}

// Primeiro nome pra saudação, pulando títulos (Dr., Dra., Prof.…) que muitos prescritores põem no início.
function firstName(nome) {
  const parts = String(nome || "").trim().split(/\s+/).filter(Boolean);
  const isTitle = (w) => /^(dr|dra|prof|profa|sr|sra|dr\.|dra\.)\.?$/i.test(w);
  const first = parts.find((w) => !isTitle(w));
  return first || parts[0] || "prescritor(a)";
}

// "CRM 12345/SP" a partir do que o cadastro coletou. Vazio se não vier nada — a copy se adapta.
function registro(d) {
  const { conselho, conselhoNumero, uf } = d || {};
  if (!conselho || !conselhoNumero) return "";
  return `${conselho} ${conselhoNumero}${uf ? `/${uf}` : ""}`;
}

// Assinatura institucional, sem nome e sem CRF individual (decisão do operador 2026-07-27:
// nada que exponha uma pessoa específica ou que precise de manutenção quando alguém sai).
// O diferencial que a copy explora não é a IDENTIDADE do farmacêutico — é o ACESSO a ele:
// assinar a fórmula é obrigação legal de qualquer farmácia; deixar você falar com quem assina, não.
const ASSINATURA_LINHA =
  "Toda fórmula manipulada é conferida e assinada pelo farmacêutico responsável da unidade.";

function assinaturaText() {
  return `Equipe A Fórmula\n${ASSINATURA_LINHA}`;
}
function assinaturaHtml() {
  return `<p style="margin:22px 0 0;font-size:14px;line-height:1.5;"><strong>Equipe A Fórmula</strong><br>
       <span style="color:#5b7276;">${ASSINATURA_LINHA}</span></p>`;
}

// ── P1 · CADASTRO DE PRESCRITOR recebido (em análise) ──
// Jargão técnico é OBRIGATÓRIO nesta régua: é par falando com par, e copy de paciente
// reaproveitada queima credibilidade na primeira linha.
function welcomePrescriber(nome, dados) {
  const primeiro = firstName(nome);
  const reg = registro(dados);
  const conselho = (dados && dados.conselho) || "conselho";
  const subject = "Cadastro em análise";
  const text =
    `Dr(a). ${primeiro},\n\n` +
    `Recebemos seu cadastro na A Fórmula Mais. Antes de liberar o acesso conferimos o ` +
    `registro no conselho${reg ? ` — ${reg}, no seu caso` : ""}. É por isso que não é automático: ` +
    `o conteúdo de lá é técnico e restrito a quem prescreve.\n\n` +
    `Prazo: até 3 dias úteis. O link pra definir a senha chega neste mesmo e-mail.\n\n` +
    `O que fica disponível depois da aprovação:\n` +
    `- ativos com faixas de dose usuais e limites de manipulação;\n` +
    `- formas farmacêuticas disponíveis: cápsula, sachê, gel, creme, solução, cápsula de liberação modificada;\n` +
    `- modelo de receituário magistral.\n\n` +
    `Um pedido prático: adicione ${SENDER} aos seus contatos. O e-mail de aprovação é o que ` +
    `carrega o link de acesso, e ele não pode cair em spam.\n\n` +
    `${assinaturaText()}\n\n` +
    `PS: Passou de três dias úteis e nada chegou? Responde este e-mail que eu verifico na hora. ` +
    `Quase sempre é divergência de grafia entre o nome do cadastro e o do ${conselho}.`;
  const html = layout(`
    ${tit("Cadastro em", "análise")}
    <p style="margin:0 0 14px;">Dr(a). <strong>${esc(primeiro)}</strong>,</p>
    <p style="margin:0 0 14px;">Recebemos seu cadastro na <strong>A Fórmula Mais</strong>. Antes de
      liberar o acesso conferimos o registro no conselho${reg ? ` — <strong>${esc(reg)}</strong>, no seu caso` : ""}.
      É por isso que não é automático: o conteúdo de lá é técnico e restrito a quem prescreve.</p>
    <p style="margin:0 0 14px;"><strong>Prazo: até 3 dias úteis.</strong> O link pra definir a senha
      chega neste mesmo e-mail.</p>
    <p style="margin:0 0 8px;">O que fica disponível depois da aprovação:</p>
    <ul style="margin:0 0 14px;padding-left:20px;">
      <li style="margin-bottom:6px;">ativos com faixas de dose usuais e limites de manipulação;</li>
      <li style="margin-bottom:6px;">formas farmacêuticas disponíveis — cápsula, sachê, gel, creme, solução, cápsula de liberação modificada;</li>
      <li>modelo de receituário magistral.</li>
    </ul>
    ${addContactHtml}
    <p style="margin:0;">O e-mail de aprovação é o que carrega o link de acesso — é o único que você
      realmente não pode perder.</p>
    ${assinaturaHtml()}
    ${ps(`Passou de três dias úteis e nada chegou? Responde este e-mail que eu verifico na hora.
      Quase sempre é divergência de grafia entre o nome do cadastro e o do ${esc(conselho)}.`)}`,
    { mais: true });
  return { subject, text, html };
}

// ── P2 · CADASTRO APROVADO ──
// 🔴 O resetLink é a FUNÇÃO deste e-mail: vem primeiro, antes de qualquer conteúdo.
// É daqui que P3–P6 contam o offset (evento de aprovação, não de cadastro).
function approvalPrescriber(nome, resetLink, dados) {
  const primeiro = firstName(nome), reg = registro(dados);
  const subject = "Seu acesso à A Fórmula Mais foi liberado";
  const itens = [
    ["Fórmulas prontas por condição", "busque, ajuste as doses e monte a receita."],
    ["Lâminas técnicas", "o material completo, com as referências."],
    ["Receita em PDF", "com o seu nome, o seu registro e o seu logo."],
    ["Envio direto", "a receita segue por e-mail para a farmácia e para o paciente."],
  ];
  const text =
    `Dr(a). ${primeiro},\n\nSeu cadastro foi aprovado. Boas-vindas à A Fórmula Mais.` +
    `${reg ? ` Registro conferido: ${reg}.` : ""}\n\n` +
    `Crie a sua senha neste link:\n${resetLink}\n\n` +
    `Depois é só entrar em ${AREA_URL} com o seu e-mail e a senha que você criar.\n\n` +
    `O que você encontra lá dentro:\n${itens.map(([a, b]) => `- ${a}: ${b}`).join("\n")}\n\n` +
    `O link vale por pouco tempo. Se ele expirar, entre em ${AREA_URL}, informe o seu e-mail e clique em ` +
    `"Esqueceu sua senha?" para receber outro.\n\nEquipe A Fórmula Mais`;
  const html = layout(`${previa("Cadastro aprovado. Falta só criar a sua senha.")}
    ${tit("Seu acesso foi", "liberado")}
    <p style="margin:0 0 14px;">Dr(a). <strong>${esc(primeiro)}</strong>,</p>
    <p style="margin:0 0 14px;">Seu cadastro foi aprovado. Boas-vindas à <strong>A Fórmula Mais</strong>.${reg ? ` Registro conferido: <strong>${esc(reg)}</strong>.` : ""}</p>
    <p style="margin:0;">Falta só criar a sua senha:</p>
    ${btnMais(resetLink, "Criar minha senha")}
    ${linkReserva(resetLink)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#eef6f7;border-radius:14px;">
      <tr><td style="padding:20px 22px 8px;font-size:16px;font-weight:bold;color:${DARK};">O que você encontra lá dentro</td></tr>
      ${itens.map(([a, b]) => `<tr><td style="padding:6px 22px;font-size:15px;line-height:1.5;color:${DARK};"><strong style="color:#04676f;">${a}:</strong> ${b}</td></tr>`).join("")}
      <tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
    </table>
    <p style="margin:0 0 14px;">O link vale por pouco tempo. Se ele expirar, entre na
      <a href="${AREA_URL}" style="color:${TEAL};">página da A Fórmula Mais</a>, informe o seu e-mail e clique em
      <strong>Esqueceu sua senha?</strong> para receber outro.</p>
    <p style="margin:0;"><strong>Equipe A Fórmula Mais</strong></p>`,
    { mais: true });
  return { subject, text, html };
}

// ── NOVA SENHA ("Esqueci minha senha", ver _lib/senha.js) ──
function novaSenha(nome, link) {
  const primeiro = firstName(nome), ola = primeiro ? `Olá, ${primeiro}.` : "Olá.";
  const subject = "A Fórmula Mais: crie uma nova senha";
  const text = `${ola}\n\nRecebemos um pedido para trocar a sua senha da A Fórmula Mais.\n\n` +
    `Crie a nova senha neste link:\n${link}\n\nO link vale por pouco tempo e só pode ser usado uma vez.\n\n` +
    `Se não foi você, ignore este e-mail: a sua senha continua a mesma.`;
  const html = layout(`
    ${previa("O link vale por pouco tempo e só pode ser usado uma vez.")}
    ${tit("Crie uma nova", "senha")}
    <p style="margin:0 0 14px;">${esc(ola)}</p>
    <p style="margin:0 0 4px;">Recebemos um pedido para trocar a sua senha da A Fórmula Mais.</p>
    ${btnMais(link, "Criar nova senha")}
    ${linkReserva(link)}
    <p style="margin:0 0 14px;">O link vale por pouco tempo e só pode ser usado uma vez.</p>
    <p style="margin:0;">Se não foi você, ignore este e-mail: a sua senha continua a mesma.</p>`,
    { mais: true });
  return { subject, text, html };
}

// Link de senha na página da própria área (?nova-senha=), e não na firebaseapp.com. Sem o código, vale o link do Firebase.
function linkNovaSenha(link) {
  let codigo = "";
  try { codigo = new URL(link).searchParams.get("oobCode") || ""; } catch (_) { /* segue com o original */ }
  return codigo ? `${AREA_URL}?nova-senha=${encodeURIComponent(codigo)}` : String(link || "").replace(/([?&])lang=[^&]*/, "$1lang=pt-BR");
}

// O nome vem de formulário público e o e-mail vai para um endereço ainda não confirmado: só entra se for nome mesmo.
function olaCadastro(nome) {
  const p = firstName(nome);
  return String(nome || "").trim() && /^[\p{L}'’-]{2,30}$/u.test(p) ? `Olá, ${p}.` : "Olá.";
}

// ── CADASTRO RECEBIDO (transacional: sai mesmo com as réguas pausadas) ──
function cadastroRecebido(nome, link) {
  const ola = olaCadastro(nome);
  const subject = "Recebemos o seu cadastro na A Fórmula Mais";
  const text = `${ola}\n\nRecebemos o seu cadastro na A Fórmula Mais.\n\n` +
    `Confirme o seu e-mail neste link:\n${link}\n\n` +
    `Nossa equipe vai conferir os seus dados profissionais. Quando o cadastro for aprovado, você recebe outro e-mail, com o link para criar a senha.\n\n` +
    `Se não foi você, ignore este e-mail.`;
  const html = layout(`
    ${previa("Falta só confirmar que este e-mail é seu.")}
    ${tit("Recebemos o seu", "cadastro")}
    <p style="margin:0 0 14px;">${esc(ola)}</p>
    <p style="margin:0 0 4px;">Recebemos o seu cadastro na A Fórmula Mais. Falta só confirmar que este e-mail é seu:</p>
    ${btnMais(link, "Confirmar meu e-mail")}
    ${linkReserva(link)}
    <p style="margin:0 0 14px;">Nossa equipe vai conferir os seus dados profissionais. Quando o cadastro for aprovado,
      você recebe outro e-mail, com o link para criar a senha.</p>
    <p style="margin:0;">Se não foi você, ignore este e-mail.</p>`,
    { mais: true });
  return { subject, text, html };
}

// ── CADASTRO NÃO APROVADO ── pronto, mas DESLIGADO: ninguém chama. Ligar em prescritor-decide.js só com ok do dono.
function cadastroNaoAprovado(nome) {
  const ola = olaCadastro(nome);
  const subject = "Sobre o seu cadastro na A Fórmula Mais";
  const linhas = [ola, "Não conseguimos aprovar o seu cadastro na A Fórmula Mais com os dados enviados.",
    "Se algum dado estava errado, você pode fazer o cadastro de novo. Se tiver dúvida, responda este e-mail."];
  const html = layout(`
    ${tit("Sobre o seu", "cadastro")}
    ${linhas.map((t) => `<p style="margin:0 0 14px;">${esc(t)}</p>`).join("")}`, { mais: true });
  return { subject, text: linhas.join("\n\n"), html };
}

// ── RECEITA EM ANEXO (área do prescritor) ──
// Unidade da rede e cópia do médico: identidade da A Fórmula Mais. Paciente e outra farmácia: o mesmo desenho, com o nome de quem
// prescreve no lugar do logo. A receita não pode vir com promoção de farmácia: nesses dois, nada de marca, link ou rodapé de cadastro.
//   canal: "farmacia" | "paciente" | "copia" (para o próprio médico) · medico/dados vêm SEMPRE do cadastro, nunca do navegador.
function receitaEmAnexo({ canal, medico, dados, paciente, destinoNome, unidade }) {
  const uma = (s) => String(s || "").replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
  const quem = uma(medico), quemReg = `${quem}, ${uma(registro(dados))}`, pac = uma(paciente), dest = uma(destinoNome);
  const aoPaciente = canal === "paciente";
  const copia = canal === "copia", para = dest || "o paciente";
  const subject = copia ? `Cópia da receita: ${pac}` : aoPaciente ? `Receita em anexo: ${quem}` : `Receita em anexo: ${pac} (${quem})`;
  const linhas = copia
    ? [`Olá, ${quem}.`, `Esta é a sua cópia da receita de ${pac}, enviada agora para ${para}.`, "O PDF está em anexo. Guarde com o prontuário."]
    : aoPaciente
    ? [`Olá, ${pac}.`, `Segue em anexo a receita prescrita por ${quemReg}.`,
       "Em caso de dúvida, responda este e-mail: a resposta vai direto para quem prescreveu."]
    : [dest ? `Olá, equipe ${dest}.` : "Olá.", "Segue receita em anexo.",
       `Quem prescreve: ${quemReg}\nPaciente: ${pac}`,
       "Para falar com quem prescreveu, responda este e-mail."];
  const aviso = "Este e-mail contém dado de saúde. Se você recebeu por engano, apague a mensagem e o anexo.";
  const marca = copia || (canal === "farmacia" && unidade === true);
  const p = (t) => `<p style="margin:0 0 14px;">${esc(t)}</p>`;
  const linha = (a, b, fim) => `<tr><td style="padding:12px 20px;font-size:14px;color:#5b7276;width:110px;vertical-align:top;${fim ? "" : "border-bottom:1px solid #dbe8ea;"}">${a}</td>
        <td style="padding:12px 20px 12px 0;font-size:16px;font-weight:bold;color:${DARK};${fim ? "" : "border-bottom:1px solid #dbe8ea;"}">${esc(b)}</td></tr>`;
  const ficha = [["Paciente", pac], ["Prescrito por", quemReg], ...(copia ? [["Enviada para", para]] : []), ["Receita", "PDF em anexo"]];
  const corpo = `
    ${copia ? tit("Cópia da", "receita") : tit("Receita em", "anexo")}
    ${p(linhas[0])}
    ${p(copia ? "A receita foi enviada agora. Esta é a sua cópia: guarde com o prontuário." : aoPaciente ? "Sua receita está no PDF anexado a este e-mail." : "A receita está no PDF anexado a este e-mail.")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;background:#eef6f7;border-radius:14px;">
      ${ficha.map(([a, b], i) => linha(a, b, i === ficha.length - 1)).join("")}
    </table>
    ${copia ? "" : p(linhas[linhas.length - 1])}
    <p style="margin:0;font-size:13px;line-height:1.5;color:#5b7276;">${aviso}</p>`;
  if (marca) return { subject, text: [...linhas, aviso].join("\n\n"), html: layout(corpo, { mais: true, pe: PE_MAIS }) };
  return {
    subject, text: [...linhas, aviso].join("\n\n"),
    html: `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"></head>
<body style="margin:0;padding:0;background:#eef2f2;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f2;padding:24px 12px;"><tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e0e8e8;">
      <tr><td align="center" style="padding:30px 32px 26px;background:#ffffff;text-align:center;">
        <span style="display:block;font-size:24px;line-height:1.25;font-weight:bold;color:#04676f;">${esc(quem)}</span>
        <span style="display:block;margin-top:4px;font-size:15px;color:#5b7276;">${esc(uma(registro(dados)))}</span></td></tr>
      <tr><td style="height:3px;background:${TEAL};line-height:3px;font-size:0;">&nbsp;</td></tr>
      <tr><td style="padding:32px;color:${DARK};font-size:16px;line-height:1.65;">${semQuebra(corpo)}</td></tr>
    </table></td></tr></table>
</body></html>`,
  };
}
// Rodapé curto dos e-mails de receita com marca.
const PE_MAIS = `<tr><td style="padding:22px 32px;background:${FOOT_BG};font-size:13px;line-height:1.6;color:${F_CLARO};">
      <span style="color:${F_CLARO};">Enviado pela A Fórmula Mais</span> &nbsp;·&nbsp;
      <a href="${AREA_URL}" style="color:#ffffff;text-decoration:none;font-weight:bold;">aformulabr.com.br/a-formula-mais</a></td></tr>`;

module.exports = {
  receitaEmAnexo, novaSenha, linkNovaSenha, cadastroRecebido, cadastroNaoAprovado,
  welcomeNewsletter, welcomePrescriber, approvalPrescriber,
  // Reaproveitados por _lib/flows.js (os 18 e-mails das réguas) — casca e voz únicas.
  layout, btn, ps, esc, firstName, assinaturaText, assinaturaHtml, addContactHtml,
  unsubToken, unsubUrl, unsubHtml, unsubText,
  SENDER, SAC, SITE, AREA_URL, TEAL, DARK, MAIS_REMETENTE,
};
