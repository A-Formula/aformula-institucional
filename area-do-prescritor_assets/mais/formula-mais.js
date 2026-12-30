/* Sistema do prescritor — v3
   Entrada: AFPresc.mount(container, getToken, accessData). getToken() → Promise<ID token>.
   Dados: GET /api/prescritor-sistema (perfil + lâminas) e ?img=NN-P (páginas, webp).
   Receita = lista de CÓPIAS editáveis das fórmulas (o original da lâmina nunca muda).
   Privacidade: nada do paciente sai do navegador; receituário (logo, rodapé, farmácia) e a receita
   em andamento ficam no navegador (localStorage). Nenhuma escrita no Firestore. */
(function () {
  "use strict";
  var esc = function (s) { return (s == null ? "" : String(s)).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var norm = function (s) { return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); };
  var LS_CFG = "afp-receituario-v1", LS_RX = "afp-receita-v1", LS_TOUR = "afp-tour-v1", LS_DADOS = "afp-dados-v1";
  function lsGet(k, d) { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch (_) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } }

  var S = { laminas: [], perfil: {}, lojas: [], tab: "inicio", q: "", esp: null, rx: [], imgCache: {}, open: null, paciente: "" };

  var ICON = {
    aviso: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/>',
    inicio: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    formulas: '<path d="M9 3h6"/><path d="M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3"/><path d="M7.5 15h9"/>',
    laminas: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    prescrever: '<path d="M9 4H6.5A1.5 1.5 0 0 0 5 5.5v14A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-14A1.5 1.5 0 0 0 17.5 4H15"/><rect x="9" y="2.5" width="6" height="3.5" rx="1"/><path d="M12 10v7M8.5 13.5h7"/>',
    receituario: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="9" r="2.5"/><path d="M8 16c.8-1.6 2.2-2.4 4-2.4s3.2.8 4 2.4"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    mais: '<path d="M12 5v14M5 12h14"/>', ok: '<path d="m5 12 5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    doses: '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M12 8v8"/>',
    escudo: '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>',
    editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
    sair: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>',
    lixo: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    voltar: '<path d="M15 18l-6-6 6-6"/>', loja: '<path d="M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    baixar: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v4h16v-4"/>',
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>', ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 1 1 3.9 2.9c-.9.5-1.3 1-1.3 1.9"/><path d="M12 17h.01"/>',
    filtro: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    grade: '<g fill="currentColor" stroke="none"><circle cx="5.5" cy="5.5" r="2"/><circle cx="12" cy="5.5" r="2"/><circle cx="18.5" cy="5.5" r="2"/><circle cx="5.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18.5" cy="12" r="2"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="12" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/></g>',
    site: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.6 6 3.6 9S15 18 12 21c-3-3-3.6-6-3.6-9S9 6 12 3z"/>', carta: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    paciente: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'
  };
  ICON.alerta = '<path d="M12 4 2.800 19.500h18.400z"/><path d="M12 10v4.500M12 17.200h.01"/>'; ICON.camera = '<path d="M4 8h3l1.6-2.5h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>'; ICON.paciente2 = '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.3 18.8c1-2.4 3-3.6 5.7-3.6s4.700 1.200 5.700 3.600"/>'; ICON.copia = '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'; ICON.estrela = '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'; ICON.zap = '<path d="M4 20l1.3-3.9A8 8 0 1 1 8.2 19z"/><path d="M9 9.2c0 3 2.8 5.8 5.8 5.8l1-1.6-2-1.1-.9.8a5 5 0 0 1-2-2l.8-.9-1.1-2z"/>'; ICON.email = '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/>';
  // desenhos maiores dos cartões do início (64×64, linha + detalhe na cor da marca em .c)
  var GRANDE = {
    formulas: '<path d="M22 8h16M25 8v17L11.500 49a5 5 0 0 0 4.400 7.500h21"/><path d="M35 8v13"/><path class="c" d="M17 43c5-3.500 9 2.500 14-.5"/><circle class="c" cx="24" cy="50" r="1.500"/><circle cx="43" cy="37" r="11.500"/><path d="m51.500 45.500 7.500 8"/><path class="c" d="M37 37a6 6 0 0 1 6-6"/>',
    minhas: '<path d="M46 27v25a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4h20"/><path class="c" d="M18 40h20M18 47h13"/><path d="m24 32 1.500-8L46 4.500a3.500 3.500 0 0 1 5 0l2.500 2.500a3.500 3.500 0 0 1 0 5L33 31z"/><path d="m42 9 7 7"/>',
    laminas: '<path d="M32 16c-5-5-13-6.500-24-6v39c11-.500 19 1 24 6 5-5 13-6.500 24-6V10c-11-.500-19 1-24 6zM32 16v39"/><path class="c" d="M15 20c4 0 7 .600 10 2M15 28c4 0 7 .600 10 2M15 36c4 0 7 .600 10 2M49 20c-4 0-7 .600-10 2M49 28c-4 0-7 .600-10 2"/>',
    prescrever: '<path d="M21 11h-6a4 4 0 0 0-4 4v38a4 4 0 0 0 4 4h27a4 4 0 0 0 4-4v-9M36 11h6a4 4 0 0 1 4 4v10"/><rect x="21" y="6" width="15" height="10" rx="3"/><path class="c" d="M19 26h18M19 34h12M19 42h8"/><rect x="29.500" y="31.500" width="28" height="12" rx="6" transform="rotate(-38 43.500 37.500)"/><path class="c" d="m39.800 32.800 7.400 9.400"/>',
    pacientes: '<circle cx="25" cy="20" r="10.500"/><path d="M6 55c1.500-12 9-18 19-18s17.500 6 19 18z"/><path d="M40 10.500a10 10 0 0 1 2 19.300M47 37c6 2.300 10 8 11 17"/><path class="c" d="M17 48h6l2.500-5 3.500 8 2-3h3"/>',
    farmacias: '<path d="M9 27v26a3 3 0 0 0 3 3h40a3 3 0 0 0 3-3V27"/><path d="M12 9h40l6 14a6.500 6.500 0 0 1-13 0 6.500 6.500 0 0 1-13 0 6.500 6.500 0 0 1-13 0 6.500 6.500 0 0 1-13 0z"/><path class="c" d="M32 36v13M25.500 42.500h13"/>'
  };
  function icG(n) { return '<svg class="afp-icg" width="68" height="68" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + GRANDE[n] + "</svg>"; }
  function ic(n, sz) { return '<svg class="afp-ic" width="' + (sz || 20) + '" height="' + (sz || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[n] + "</svg>"; }

  /* Formas farmacêuticas da manipulação — ícone + nome (o nome sempre aparece). via = sugestão automática. */
  var P = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
  var FI = {
    capsula: '<g transform="rotate(-40 16 16)"><rect x="5" y="11" width="22" height="10" rx="5"/><path d="M16 11v10"/></g>',
    gastro: '<g transform="rotate(-40 16 16)"><rect x="5" y="11" width="22" height="10" rx="5"/><path d="M16 11v10"/></g><path d="M24 19.5l4 1.5v3c0 2.4-1.7 4.2-4 4.8-2.3-.6-4-2.4-4-4.8v-3z"/>',
    vegetal: '<g transform="rotate(-40 16 16)"><rect x="5" y="11" width="22" height="10" rx="5"/><path d="M16 11v10"/></g><path d="M21 28c0-4 3-7 7-7 0 4-3 7-7 7zM21 28l4-4"/>',
    softgel: '<ellipse cx="16" cy="16" rx="11" ry="7" transform="rotate(-30 16 16)"/><path d="M12 17c0-2 2-4 2-4s2 2 2 4a2 2 0 0 1-4 0z"/>',
    comprimido: '<circle cx="16" cy="16" r="10"/><path d="M9 16h14"/>',
    sublingual: '<circle cx="16" cy="12" r="6"/><path d="M6 22c3 4 7 6 10 6s7-2 10-6"/><path d="M11 22c2 2 3.5 2.5 5 2.5s3-.5 5-2.5"/>',
    po: '<path d="M6 14h14l-2 12H8z"/><path d="M20 16l7-5"/><path d="M11 10l1-2M15 9l.5-3M9 6l.5 1"/>',
    sache: '<path d="M8 7l2-2 2 2 2-2 2 2 2-2 2 2 2-2 2 2v18a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z"/><path d="M12 15h8M12 19h5"/>',
    goma: '<circle cx="11" cy="9" r="3"/><circle cx="21" cy="9" r="3"/><path d="M9 13c-1.5 2-2 4-1 6l-1 5c0 2 2 3 4 2l2-1h6l2 1c2 1 4 0 4-2l-1-5c1-2 .5-4-1-6-2-2-4-3-7-3s-5 1-7 3z"/>',
    pirulito: '<circle cx="13" cy="12" r="8"/><path d="M13 12c0-2.5 2-4 4-3M13 12c0 2.5-2.5 4-4.5 3"/><path d="M19 18l8 9"/>',
    chocolate: '<rect x="6" y="5" width="20" height="22" rx="2"/><path d="M6 12h20M6 19h20M13 5v22M19 5v22"/>',
    strip: '<rect x="4" y="11" width="24" height="10" rx="2" transform="rotate(-12 16 16)"/><path d="M9 15l14-3" opacity=".5"/>',
    cafe: '<path d="M6 12h16v7a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z"/><path d="M22 14h2a3 3 0 0 1 0 6h-2"/><path d="M11 4c-1 2 1 3 0 5M16 4c-1 2 1 3 0 5"/>',
    gotas: '<path d="M16 4c5 6 8 10 8 14a8 8 0 0 1-16 0c0-4 3-8 8-14z"/><path d="M12 19a4 4 0 0 0 4 4"/>',
    xarope: '<path d="M13 4h6v4l3 3v15a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V11l3-3z"/><path d="M10 17h12"/>',
    shot: '<path d="M12 4h8M13 4v5l-2 3v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V12l-2-3V4"/><path d="M11 18h10"/>',
    creme: '<rect x="6" y="14" width="20" height="13" rx="3"/><rect x="8" y="9" width="16" height="5" rx="1.5"/><path d="M11 20h10"/>',
    gel: '<path d="M9 5h14l-2 18h-10z"/><path d="M13 23h6v3h-6z"/><path d="M11 10h10"/>',
    locao: '<path d="M14 4h6M17 4v4M12 8h10v3l2 3v12a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V14l2-3z"/><path d="M20 4v-1h4"/>',
    serum: '<path d="M14 3h4v5h-4z"/><path d="M12 8h8v2l2 3v13a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V13l2-3z"/><path d="M16 15v6"/><circle cx="16" cy="23" r="1"/>',
    shampoo: '<path d="M12 6h8v4l3 4v12a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V14l3-4z"/><path d="M14 3h4v3h-4z"/><path d="M13 18c2-2 4 2 6 0"/>',
    transdermico: '<path d="M8 20V11a2 2 0 0 1 4 0v6M12 15V8a2 2 0 0 1 4 0v8M16 12V9a2 2 0 0 1 4 0v8M20 14a2 2 0 0 1 4 0v4c0 5-3 9-8 9-3 0-5-1-7-4l-3-4a2 2 0 0 1 3-2l2 2"/>',
    stick: '<rect x="11" y="13" width="10" height="15" rx="2"/><path d="M12 13V8c0-2 1.5-4 4-4s4 2 4 4v5"/><path d="M11 18h10"/>',
    spray: '<path d="M12 12h8v14a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z"/><path d="M13 12V8h6v4M19 8h3M25 6h.01M25 9h.01M27 7.5h.01"/>',
    ovulo: '<path d="M16 4c5 0 8 7 8 13a8 8 0 0 1-16 0c0-6 3-13 8-13z"/><path d="M12 15c1-3 2-5 4-6"/>',
    colirio: '<path d="M14 4h4v4l3 3v6H11v-6l3-3z"/><path d="M11 17h10v7a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2z"/><path d="M16 28v2"/>',
    outra: '<circle cx="16" cy="16" r="11"/><path d="M11 16h.01M16 16h.01M21 16h.01"/>'
  };
  var FOTO = { capsula: "produto-capsulas", gastro: "produto-capsulas", vegetal: "produto-capsulas", goma: "forma-goma", pirulito: "forma-pirulito",
    chocolate: "forma-chocolate", strip: "forma-filme", gel: "forma-gel", gotas: "forma-gotas", sache: "forma-sache", shot: "forma-shot",
    // spray, sublingual, xarope, café, creme e comprimido: fotos não existem no repo (404) — usam o ícone desenhado
  };
  function foto(n, sz) {
    if (!FOTO[n]) return '<span class="afp-ph afp-ph-ic" style="width:' + sz + 'px;height:' + sz + 'px">' + fic(n, Math.round(sz * .55)) + "</span>";
    return '<span class="afp-ph" style="width:' + sz + 'px;height:' + sz + 'px"><img alt="" src="/area-do-prescritor_assets/mais/fotos/' + FOTO[n] + '-thumb.webp"></span>';
  }
  function fic(n, sz) { return '<svg class="afp-ic" width="' + (sz || 30) + '" height="' + (sz || 30) + '" viewBox="0 0 32 32" ' + P + ' aria-hidden="true">' + (FI[n] || FI.outra) + "</svg>"; }
  var FORMAS = [
    { g: "Cápsulas e comprimidos", itens: [
      ["capsula", "Cápsula", "oral"], ["gastro", "Cápsula gastrorresistente", "oral"], ["vegetal", "Cápsula vegetal", "oral"],
      ["softgel", "Cápsula oleosa (softgel)", "oral"], ["comprimido", "Comprimido", "oral"], ["sublingual", "Comprimido sublingual", "sublingual"]] },
    { g: "Formas diferenciadas", itens: [
      ["goma", "Goma (gummy)", "oral"], ["pirulito", "Pirulito", "oral"], ["chocolate", "Chocolate funcional", "oral"],
      ["strip", "Strip oral (filme)", "oral"], ["cafe", "Café funcional", "oral"], ["sache", "Sachê", "oral"], ["po", "Pó", "oral"]] },
    { g: "Líquidos", itens: [
      ["gotas", "Gotas", "oral"], ["xarope", "Xarope / solução oral", "oral"], ["shot", "Shot / flaconete", "oral"]] },
    { g: "Uso tópico", itens: [
      ["creme", "Creme", "tópica"], ["gel", "Gel", "tópica"], ["locao", "Loção", "tópica"], ["serum", "Sérum", "tópica"],
      ["shampoo", "Shampoo", "tópica"], ["stick", "Stick", "tópica"], ["spray", "Spray", "tópica"], ["transdermico", "Gel transdérmico", "transdérmica"]] },
    { g: "Outras vias", itens: [
      ["ovulo", "Óvulo vaginal", "vaginal"], ["colirio", "Colírio", "oftálmica"]] }
  ];
  var FORMA_LIST = []; FORMAS.forEach(function (g) { g.itens.forEach(function (i) { FORMA_LIST.push({ id: i[0], nome: i[1], via: i[2] }); }); });
  // reconhece a forma escrita na lâmina ("cápsula gastrorresistente", "creme vaginal"…) — a mais específica vence
  function formaDe(txt) {
    var t = norm(txt); if (!t) return null;
    var cab = /^\s*(creme|gel|pomada|locao|serum|shampoo)\b/.exec(t);   // "gel de cafeína" é gel, não café
    if (cab && !/transderm|pentravan|\bplo\b/.test(t)) return cab[1] === "pomada" ? "creme" : cab[1];
    var regras = [["gastro", /gastro/], ["vegetal", /caps.*veg/], ["softgel", /oleos|softgel/], ["sublingual", /sublingual/], ["goma", /goma|gummy|gomin/],
      ["pirulito", /pirulito/], ["chocolate", /chocolate/], ["outra", /oclusiv/], ["strip", /strip|filme/], ["cafe", /\bcafe\b/], ["sache", /sache/], ["ovulo", /ovulo/],
      ["transdermico", /transderm|pentravan|\bplo\b/], ["shampoo", /shampoo/], ["serum", /serum/], ["locao", /locao/], ["spray", /spray/], ["stick", /stick/],
      ["colirio", /colirio/], ["gotas", /gota/], ["xarope", /xarope|solucao oral|suspens/], ["shot", /shot|flaconete/], ["gel", /\bgel\b/],
      ["creme", /creme|pomada/], ["comprimido", /comprimido/], ["po", /\bpo\b/], ["capsula", /capsula/]];
    for (var i = 0; i < regras.length; i++) if (regras[i][1].test(t)) return regras[i][0];
    return null;
  }

  // A API do sistema responde pela função de cadastro (?sistema=1) — sem 13ª função na Vercel.
  var API_URL = location.origin + "/api/prescritor-cadastro?sistema=1";
  // toda chamada tem prazo: sem resposta, a tela avisa em vez de ficar esperando para sempre
  function comPrazo(p, ms) { return new Promise(function (ok, erro) { var t = setTimeout(function () { erro({ code: "tempo" }); }, ms); p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); erro(e); }); }); }
  function api(qs) {
    return comPrazo(S.getToken().then(function (t) { return fetch(API_URL + (qs ? "&" + qs.replace(/^\?/, "") : ""), { headers: { Authorization: "Bearer " + t } }); }), 40000);
  }

  function enviar(dados, vez) {
    return comPrazo(S.getToken(!!vez).then(function (t) { return fetch(API_URL, { method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(dados) }); }), 45000)
      .then(function (r) {
        if (r.status === 401 && !vez) return enviar(dados, 1);
        // acesso cortado com a tela aberta: avisa, sai e limpa. Só vale o 403 da nossa API: o de proxy ou firewall não apaga nada.
        if (r.status === 403) r.clone().json().then(function (x) {
          var b = document.getElementById("pa-sair"); if (!x || x.error !== "auth" || !b) return;
          alert("O seu acesso à A Fórmula Mais foi encerrado. Se foi engano, fale com a nossa equipe."); b.click();
        }).catch(function () {});
        return r;
      });
  }

  /* ---------- montagem ---------- */
  function mount(el, getToken, access) {
    S.root = el; S.getToken = getToken; S.access = access || {}; S.perfil = {}; S.pac = null; S.pacRev = null; S.pacUlt = null; S.farm = null; S.pacId = null;
    el.innerHTML = '<div class="afp-loading" role="status" style="display:flex;flex-direction:column;align-items:center;gap:14px;padding:18vh 20px;color:#64748b;font:500 15px system-ui,sans-serif"><span style="width:34px;height:34px;border-radius:50%;border:3px solid currentColor;border-right-color:transparent;animation:afpspin .8s linear infinite"></span>Carregando…<style>@keyframes afpspin{to{transform:rotate(360deg)}}</style></div>';
    // TRAVA: fora do piloto (403) ou com qualquer erro, o sistema some e a página fica exatamente como antes.
    function sair() { if (el.parentNode) el.parentNode.removeChild(el); document.dispatchEvent(new Event("afp-off")); }
    var dono = norm(S.access.email || ""), chave = LS_DADOS + ":" + dono, guarda = dono ? lsGet(chave, null) : null, abriu = false;
    if (guarda && norm((guarda.perfil || {}).email || "") !== dono) guarda = null;   // cache só vale para a própria conta
    if (guarda && guarda.laminas && guarda.perfil && guarda.perfil.consultorioCompleto) try { abrir(guarda); } catch (_) { abriu = false; }
    function busca(vez) {   // falha passageira do banco ou da rede: tenta mais uma vez antes de desistir
      return api(guarda && guarda.versao ? "versao=" + encodeURIComponent(guarda.versao) : "").then(function (r) { if (!r.ok) throw new Error("api " + r.status); return r.json(); })
        .catch(function (e) { if (vez || /api 4/.test(e && e.message)) throw e; return new Promise(function (ok) { setTimeout(ok, 2000); }).then(function () { return busca(1); }); });
    }
    busca().then(function (x) {
      try { sessionStorage.removeItem("afp-volta"); } catch (_) {}   // abriu: zera as voltas automáticas da página
      if (x.laminasIguais && guarda) x.laminas = guarda.laminas;
      if ((x.midiaFalhou || (x.perfil || {}).midiaFalhou) && guarda) { x.perfil.foto = guarda.perfil.foto; x.perfil.logo = guarda.perfil.logo; }
      if (dono) lsSet(chave, { versao: x.versao || "", laminas: x.laminas, perfil: x.perfil, minhas: x.minhas, minhasRev: x.minhasRev });
      if (!abriu) { abrir(x); juntaPac(x.pacientes, x.pacientesRev); if (S.tab === "pacientes" && !document.querySelector(".afp-modal")) render(); return; }
      // já aberto pelo cache: troca os dados sem atrapalhar quem está usando
      var igual = JSON.stringify([guarda.perfil, guarda.minhas, guarda.versao]) === JSON.stringify([x.perfil, x.minhas, x.versao]);
      juntaPac(x.pacientes, x.pacientesRev); if (S.tab === "pacientes" && !document.querySelector(".afp-modal") && !S.tourOn) render();
      if (S.rev !== (guarda.minhasRev || 0)) return;   // a pessoa já salvou algo nesta sessão: o que está na tela é mais novo
      S.laminas = x.laminas || []; S.minhas = x.minhas || []; S.rev = x.minhasRev || 0; invalidar(); aplicarPerfil(x.perfil || {});
      if (!igual && !document.querySelector(".afp-modal") && !S.tourOn && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) { if (S.perfil.consultorioCompleto) render(); else viewConsultorio(false); }
    }).catch(function (e) {
      if (window.console) console.warn("[area-prescritor] sistema desligado:", e && e.message);
      if (abriu && !/api 40[13]/.test(e && e.message)) { toast("Sem conexão: mostrando a última versão salva"); return; }
      try { localStorage.removeItem(chave); } catch (_) {}
      sair();
    });
    function abrir(x) {
      S.laminas = x.laminas || []; S.minhas = x.minhas || []; S.rev = x.minhasRev || 0; invalidar();
      aplicarPerfil(x.perfil || {});
      S.rx = lerRx(); var pv = lsU(LS_RX + "-pac", null); if (pv) { S.pacId = pv.id || null; S.paciente = pv.nome || ""; S.destK = pv.farm || ""; }
      el.innerHTML = '<header class="afp-bar"></header><div class="afp-corpo"></div>'; S.el = el.lastChild; montarBarra(el.firstChild); abriu = true;
      var hs = history.state || {}; if (hs.afp) { S.tab = hs.afp; S.open = hs.open || null; }
      if (!S.perfil.consultorioCompleto) return viewConsultorio(false);   // 2ª etapa obrigatória
      render();
    }
  }
  // Tudo aqui vem do perfil da conta (tela Meu perfil).
  function aplicarPerfil(p) {
    S.perfil = p;
    var salvo = lsU(LS_CFG, {}), cid = p.cidadeConsultorio || p.cidade, uf = p.ufEndereco || p.uf;
    var linha1 = [[p.endereco, p.numero, p.complemento].filter(Boolean).join(", "), p.bairro, [cid, uf].filter(Boolean).join("/"), p.cep ? "CEP " + p.cep : ""].filter(Boolean).join(" — ");
    var linha2 = [p.telConsultorio || p.telefone, p.emailReceita || p.email].filter(Boolean).join(" · ");
    S.cfg = {
      nome: ((p.tratamento ? p.tratamento + " " : "") + (p.tratamento ? semTitulo(p.nome || S.access.nome) : p.nome || S.access.nome || "")).trim(),
      exibe: ((p.tratamento ? p.tratamento + " " : "") + (semTitulo(p.nomeExibicao) || (p.tratamento ? semTitulo(p.nome || S.access.nome) : p.nome || S.access.nome || ""))).trim(),
      registro: [p.conselho, p.registroNumero].filter(Boolean).join(" ") + (p.uf ? "/" + p.uf : ""),
      especialidade: p.especialidade || "",
      rodape: [linha1, linha2].filter(Boolean).join("\n"),
      logo: fotoOk(p.logo) || fotoOk(salvo.logo)
    };
    pintarConta();
  }

  /* ---------- 2ª etapa do cadastro: consultório (obrigatória antes de usar) ---------- */
  var UFS = ["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"];
  function viewConsultorio(editando) {
    var p = S.perfil, el = S.el; S.root.setAttribute("data-tab", "consultorio"); S.root.classList.toggle("so-conta", !p.consultorioCompleto); fecharPops();
    function fld(id, rotulo, val, extra) { return '<label class="afp-full"><span>' + rotulo + '</span><input class="afp-in" id="' + id + '" value="' + esc(val || "") + '" ' + (extra || "") + "></label>"; }
    el.innerHTML = '<div class="afp-onb"><div class="afp-onb-card">' +
      (editando ? '<button class="afp-link afp-back" data-voltar>' + ic("voltar", 16) + " Voltar</button>" : "") +
      '<span class="afp-onb-ic">' + ic("receituario", 26) + "</span>" +
      "<h2>" + (editando ? "Dados do consultório" : "Falta pouco: complete seu cadastro") + "</h2>" +
      "<p>" + (editando ? "Esses dados aparecem no rodapé da sua receita." : "Para liberar as formulações, as lâminas e o receituário, informe o consultório. Esses dados aparecem no rodapé da sua receita.") + "</p>" +
      '<div class="afp-onb-id">' + ic("escudo", 16) + "<span><b>" + esc(S.cfg.nome) + "</b> · " + esc(S.cfg.registro) + (S.cfg.especialidade ? " · " + esc(S.cfg.especialidade) : "") + "</span></div>" +
      '<form id="afp-cons" novalidate>' +
      '<div class="afp-onb-g"><div class="afp-g-cep">' + fld("c-cep", "CEP *", p.cep, 'inputmode="numeric" autocomplete="postal-code" placeholder="00000-000"') + "</div>" +
      '<div class="afp-g-end">' + fld("c-end", "Endereço *", p.endereco, 'autocomplete="address-line1" placeholder="Rua, avenida"') + "</div>" +
      '<div class="afp-g-num">' + fld("c-num", "Número *", p.numero, 'placeholder="123"') + "</div>" +
      '<div class="afp-g-comp">' + fld("c-comp", "Complemento", p.complemento, 'placeholder="Sala, andar"') + "</div>" +
      '<div class="afp-g-bai">' + fld("c-bai", "Bairro *", p.bairro) + "</div>" +
      '<div class="afp-g-cid">' + fld("c-cid", "Cidade *", p.cidadeConsultorio || p.cidade) + "</div>" +
      '<div class="afp-g-uf"><label class="afp-full"><span>Estado *</span><select class="afp-in" id="c-uf"><option value="">UF</option>' +
      UFS.map(function (u) { return '<option' + ((p.ufEndereco || p.uf) === u ? " selected" : "") + ">" + u + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="afp-g-tel">' + fld("c-tel", "Telefone do consultório *", p.telConsultorio || p.telefone, 'type="tel" placeholder="(11) 3000-0000"') + "</div>" +
      '<div class="afp-g-mail">' + fld("c-mail", "E-mail na receita", p.emailReceita, 'type="email" placeholder="Opcional — se diferente do e-mail de acesso"') + "</div></div>" +
      '<p class="afp-msg" id="c-msg"></p>' +
      '<button class="afp-btn afp-btn-lg" type="submit">' + ic("ok", 18) + (editando ? " Salvar" : " Concluir cadastro e entrar") + "</button></form></div></div>";
    var cepAntes = p.endereco ? (p.cep || "").replace(/\D/g, "") : "", f = el.querySelector("#afp-cons"), msgEl = el.querySelector("#c-msg"), g = function (id) { return el.querySelector("#" + id); };
    function val() { return [].map.call(f.querySelectorAll("input,select"), function (i) { return i.value; }).join("\u0001"); }
    var val0 = val(), vb = el.querySelector("[data-voltar]"); if (vb) vb.addEventListener("click", function () { if (val() !== val0 && !confirm(SEM_SALVAR)) return; S.tab = S.tab === "receituario" ? "receituario" : "perfil"; render(); });
    // CEP → preenche endereço (ViaCEP; só o CEP sai do navegador)
    g("c-cep").addEventListener("input", function () {
      mascara(this, cepFmt); var d = soDig(this.value), rua = g("c-end").value, bai = g("c-bai").value, num = g("c-num").value, comp = g("c-comp").value, cid = g("c-cid").value;
      if (d.length !== 8) return;
      fetch("https://viacep.com.br/ws/" + d + "/json/").then(function (r) { return r.json(); }).then(function (j) {
        if (!f.isConnected || soDig(g("c-cep").value) !== d) return;   // resposta de um CEP que já foi trocado
        if (!j || j.erro) { msgEl.className = "afp-msg on"; msgEl.textContent = "CEP não encontrado. Confira ou preencha o endereço à mão."; g("c-cep").classList.add("afp-bad"); return; }
        msgEl.className = "afp-msg";
        // o que foi digitado enquanto o CEP carregava fica como está
        var poe = function (id, antes, novo) { if (g(id).value === antes) g(id).value = novo; };
        if (d !== cepAntes) { poe("c-end", rua, j.logradouro || ""); poe("c-bai", bai, j.bairro || ""); if (cepAntes) { poe("c-num", num, ""); poe("c-comp", comp, ""); } cepAntes = d; }
        if (j.localidade) poe("c-cid", cid, j.localidade); if (j.uf) g("c-uf").value = j.uf;
        if (document.activeElement === g("c-cep") || document.activeElement === document.body) (g("c-end").value ? g("c-num") : g("c-end")).focus();
      }).catch(function () {});
    });
    if (!p.endereco && p.cep) g("c-cep").dispatchEvent(new Event("input"));   /* CEP do cadastro já traz a rua */
    f.addEventListener("input", function (e) { e.target.classList && e.target.classList.remove("afp-bad"); });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var c = { cep: g("c-cep").value.trim(), endereco: g("c-end").value.trim(), numero: g("c-num").value.trim(), complemento: g("c-comp").value.trim(),
        bairro: g("c-bai").value.trim(), cidadeConsultorio: g("c-cid").value.trim(), ufEndereco: g("c-uf").value, telConsultorio: g("c-tel").value.trim(), emailReceita: g("c-mail").value.trim() };
      var regras = [["c-cep", c.cep.replace(/\D/g, "").length === 8], ["c-end", !!c.endereco], ["c-num", !!c.numero], ["c-bai", !!c.bairro], ["c-cid", !!c.cidadeConsultorio],
        ["c-uf", !!c.ufEndereco], ["c-tel", c.telConsultorio.replace(/\D/g, "").length >= 10], ["c-mail", !c.emailReceita || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.emailReceita)]];
      var ruim = regras.filter(function (r) { g(r[0]).classList.toggle("afp-bad", !r[1]); return !r[1]; });
      if (ruim.length) { msgEl.className = "afp-msg on"; msgEl.textContent = "Confira os campos destacados."; g(ruim[0][0]).focus(); return; }
      var btn = f.querySelector("button[type=submit]"); btn.disabled = true; msgEl.className = "afp-msg";
      enviar({ consultorio: c }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (rj) {
        var np = Object.assign({}, S.perfil, c, { consultorioCompleto: true }); if (rj.geo || soDig(c.cep) !== soDig(S.perfil.cep)) np.geo = rj.geo || null; aplicarPerfil(np); try { localStorage.removeItem(LS_DADOS + ":" + norm(S.access.email || "")); } catch (_) {}
        if (!editando) S.tab = "inicio";
        render(); toast(editando ? "Dados do consultório atualizados" : "Cadastro concluído");
      }).catch(function () { btn.disabled = false; msgEl.className = "afp-msg on"; msgEl.textContent = "Não foi possível salvar agora. Tente de novo em instantes."; });
    });
    g(p.cep ? "c-num" : "c-cep").focus();
  }
  function lerRx() { var l = lsU(LS_RX, []); return (Array.isArray(l) ? l : []).filter(function (f) { return f && Array.isArray(f.componentes); }); }
  function saveRx() { if (!S.rx.length) S.destK = ""; if (S.tourOn) return; lsUSet(LS_RX, S.rx); lsUSet(LS_RX + "-pac", { id: S.pacId, nome: S.paciente || "", farm: S.destK || "" }); }   // o tutorial simula, não grava

  /* ---------- início + tutorial guiado ---------- */
  function irPara(tab) { S.tab = tab; S.open = null; render(); window.scrollTo(0, 0); }
  function viewInicio(v) {
    var nF = todas().filter(function (it) { return !it.minha; }).length;
    var acts = [
      ["formulas", "formulas", "Buscar fórmula", "Encontre por condição, ativo ou nome e ajuste as doses.", "Buscar fórmula"],
      ["minhas", "editar", "Criar fórmula", "Monte do zero e guarde os seus protocolos.", "Criar fórmula"],
      ["laminas", "laminas", "Lâminas técnicas", "Leia o material completo, com as referências.", "Ler lâminas"],
      ["prescrever", "prescrever", "Montar receita", S.rx.length ? "Você tem " + plural(S.rx.length, "fórmula", "fórmulas") + " na receita em andamento." : "Emita em PDF e envie para a farmácia.", S.rx.length ? "Continuar receita" : "Montar receita"],
      ["pacientes", "paciente", "Pacientes", "Cadastre, importe a planilha e veja o histórico.", "Ver pacientes"],
      ["farmacias", "loja", "Farmácias próximas", "Escolha a favorita para receber a receita.", "Ver farmácias"]
    ];
    v.innerHTML = head("Olá, *" + esc(primeiros(S.cfg.exibe)) + "*", "O que você quer fazer agora?") +
      '<div class="afp-hc">' + acts.map(function (a) {
        return '<article class="afp-hcard"><span class="afp-hc-i">' + icG(a[0]) + "</span><h3>" + a[2] + "</h3><p>" + a[3] + '</p><button type="button" class="afp-btn" data-go-tab="' + a[0] + '">' + a[4] + "</button></article>";
      }).join("") + "</div>" +
      '<p class="afp-hc-r">' + ["<b>" + S.laminas.length + "</b> lâminas técnicas", "<b>" + nF + "</b> fórmulas prontas", "<b>" + (S.minhas || []).length + "</b> " + ((S.minhas || []).length === 1 ? "fórmula sua" : "fórmulas suas")].map(function (x) { return "<span>" + x + "</span>"; }).join("<i></i>") + "</p>";
    v.querySelectorAll("[data-go-tab]").forEach(function (b) { b.addEventListener("click", function () { var tb = b.getAttribute("data-go-tab"); irPara(tb); if (tb === "minhas") { var nv = S.root.querySelector("[data-nova]"); if (nv) nv.click(); } }); });   // "Criar fórmula" já abre o formulário
  }
  // "Já vi": gravado na conta ANTES de abrir (vale em qualquer aparelho); o navegador guarda junto e cobre falha de rede.
  function viu(id) { return id ? (S.perfil.guias || []).indexOf(id) > -1 || lsU(LS_TOUR + "-" + id, false) : S.perfil.tutorialVisto || lsU(LS_TOUR, false); }
  function marcar(id) {
    if (id) { S.perfil.guias = (S.perfil.guias || []).concat(id); lsUSet(LS_TOUR + "-" + id, true); }
    else { S.perfil.tutorialVisto = true; lsUSet(LS_TOUR, true); }
    enviar(id ? { guia: id } : { tutorial: true }).catch(function () {});
  }
  // o que este navegador já viu e a conta não sabe (a gravação falhou na hora): manda de novo, uma vez por visita
  function acertaVistos() {
    if (S.vistosOk) return; S.vistosOk = true;
    if (lsU(LS_TOUR, false) && !S.perfil.tutorialVisto) marcar();
    Object.keys(GUIAS).forEach(function (id) { if (lsU(LS_TOUR + "-" + id, false) && (S.perfil.guias || []).indexOf(id) < 0) marcar(id); });
  }
  /* guias curtos: cada tela explica a si mesma na primeira vez que é usada */
  var GUIAS = {
    prescrever: [
      { sel: ".afp-cart", t: "Fórmulas da receita", d: "Toque em uma fórmula para ajustar ativos, doses e posologia, ou remova na lixeira." },
      { sel: "#afp-pac", t: "Para quem é", d: "Escolha um paciente do cadastro ou digite o nome. A prévia da receita atualiza na hora." },
      { sel: "#afp-pdf", t: "Emita o PDF", d: "A receita sai com os seus dados e o seu logo. Se faltar algo, o aviso aparece antes de emitir." },
      { sel: "#afp-envio", t: "Escolha a farmácia e envie", d: "Marque a farmácia que vai receber. Se você tiver uma favorita, ela já vem marcada. Também dá para mandar ao paciente." }
    ],
    criar: [
      { sel: ".afp-dlg .afp-title-in", t: "Dê um nome", d: "É só para você achar depois. O nome não sai na receita." },
      { sel: ".afp-dlg #afp-forma .afp-two", alt: ".afp-dlg #afp-forma", t: "Forma e via de uso", d: "Escolha a via primeiro: só aparecem as formas que combinam com ela. Depois de salva, a via não muda." },
      { sel: ".afp-dlg #afp-rows", t: "Ativos e doses", d: "Um ativo por linha, com a dose e a unidade (ex.: 100 mg). Avisamos se algo não combinar com a via." },
      { sel: '.afp-dlg [data-f="posologia"]', t: "Posologia", d: "Escreva como usar ou toque em uma das sugestões logo abaixo." },
      { sel: ".afp-dlg .afp-dlg-fa", t: "Salve ou prescreva", d: "Guarde no seu receituário para usar de novo ou adicione direto à receita." }
    ],
    pacientes: [
      { sel: "#afp-view [data-novo]", t: "Cadastre um paciente", d: "Nome e contato bastam. As receitas dele ficam no histórico, e você repete com um toque." },
      { sel: "#afp-view [data-imp]", t: "Ou traga a sua lista", d: "Importe a planilha do sistema da clínica, em CSV ou Excel." }
    ],
    receituario: [
      { sel: "#afp-lbtn", t: "Coloque o seu logo", d: "Ele sai no canto superior direito de todas as receitas." },
      { sel: "#afp-prev2", t: "Veja como fica", d: "Esta é a receita que o paciente recebe. Use os botões Editar para mudar cada parte." }
    ]
  };
  // qual guia serve para o que está na tela agora
  function guiaDaTela() {
    if (document.querySelector(".afp-modal")) return null;
    if (S.tab === "prescrever") return S.rx.length ? "prescrever" : null;
    return S.tab === "minhas" ? "criar" : GUIAS[S.tab] ? S.tab : null;
  }
  function guiaAuto(id) {   // sozinho: uma vez por conta, nunca junto do tutorial geral nem antes dele
    if (!id || S.tourOn || !viu() || viu(id)) return;
    var tab = S.tab, modal = id === "criar";
    setTimeout(function () { if (S.tourOn || viu(id) || S.tab !== tab || modal !== !!document.querySelector(".afp-modal")) return; marcar(id); passear(GUIAS[id]); }, 450);
  }
  function verGuia(id) { if (id === "criar") novaFormula(true); if (!viu(id)) marcar(id); setTimeout(function () { passear(GUIAS[id]); }, 200); }
  function tour() {
    if (S.tourOn) return;
    var m0 = document.querySelector(".afp-modal"); if (m0) { if (m0.fechar) m0.fechar(); else m0.remove(); document.body.classList.remove("afp-lock"); }
    var rxAntes = S.rx.length, simulou = false;
    var steps = [
      { sel: ".afp-bar", t: "Boas-vindas à A Fórmula Mais", d: "Conheça o essencial em menos de um minuto. Pule quando quiser." },
      { sel: ".afp-side nav", alt: '[data-pop="ferr"]', t: "Tudo fica neste menu", d: "Formulações, Meu receituário, Lâminas técnicas, Prescrever, Pacientes, Farmácias e Modelo da receita." },
      { go: "formulas", sel: ".afp-busca", alt: "[data-lupa]", t: "Busque uma fórmula", d: "Por ativo, condição ou nome, de qualquer tela. " + (innerWidth > 900 ? "O botão ao lado mostra os filtros de forma e via." : "Os filtros de forma e via ficam acima da lista.") },
      { act: function () { var c = document.querySelector("#afp-view [data-det]"); if (c) c.click(); }, sel: ".afp-dlg #afp-rows", t: "Ajuste à vontade", d: "Ativos, doses e forma são editáveis. A via de uso é a da lâmina e não muda." },
      { act: function () { var n0 = S.rx.length, b = document.querySelector(".afp-dlg [data-save]"); if (b) { b.click(); if (S.rx.length === n0) b.click(); } if (S.rx.length === n0) { var it = todas().filter(function (x) { return !x.minha; })[0]; if (it) { S.rx.push(copia(it.key)); saveRx(); } } simulou = S.rx.length > n0; }, go: "prescrever", sel: ".afp-cart", t: "Pronto, está na receita", d: "Adicionamos uma só para mostrar; ela sai ao terminar. Aqui você revisa, escolhe o paciente e emite o PDF." },
      { sel: '[data-pop="conta"]', t: "Sua conta", d: "Seu perfil, o modelo da receita e a saída ficam aqui. Para rever, use “Ver tutorial” " + (((document.querySelector('[data-pop="ajuda"]') || {}).offsetParent) ? "na ajuda (?)." : "neste menu.") }
    ];
    passear(steps, function () {
      var m = document.querySelector(".afp-modal"); if (m) { if (m.fechar) m.fechar(); else m.remove(); } document.body.classList.remove("afp-lock");
      if (simulou && S.rx.length > rxAntes) S.rx.length = rxAntes;
      S.tourOn = false; saveRx(); S.tab = "inicio"; render(); window.scrollTo({ top: 0, behavior: "smooth" });
    }, function () { S.tab = "inicio"; S.open = null; render(); window.scrollTo(0, 0); });
  }
  // motor dos guias: destaca um elemento por vez. aoFim só no tutorial geral, que simula uma receita e volta ao início.
  function passear(steps, aoFim, antes) {
    if (S.tourOn) return; S.tourOn = true; if (antes) antes();
    var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); }, foco = document.activeElement;
    if (!aoFim) steps = steps.filter(function (st) { return document.querySelector(st.sel) || st.alt && document.querySelector(st.alt); });
    var ov = document.createElement("div"); ov.className = "afp-tour";
    ov.innerHTML = '<div class="afp-tour-hole"></div><div class="afp-tour-tip" role="dialog" aria-modal="true" aria-live="polite"><span class="afp-tour-n"></span><b></b><p></p><div class="afp-tour-bt"><button type="button" class="afp-link" data-skip>Pular</button><button type="button" class="afp-btn" data-next>Próximo</button></div></div>';
    document.body.appendChild(ov);
    var hole = ov.querySelector(".afp-tour-hole"), tip = ov.querySelector(".afp-tour-tip"), cur = null, i = -1;
    function place() {
      if (!cur) return; var r = cur.getBoundingClientRect(), pad = 8;
      hole.style.cssText = "top:" + (r.top - pad) + "px;left:" + (r.left - pad) + "px;width:" + (r.width + pad * 2) + "px;height:" + (r.height + pad * 2) + "px";
      var tw = Math.min(360, innerWidth - 32), th = tip.offsetHeight, below = r.bottom + pad + 14, x = Math.max(16, Math.min(r.left, innerWidth - tw - 16));
      var y = below + th < innerHeight - 16 ? below : Math.max(16, r.top - pad - 14 - th);
      if (y + th > innerHeight - 16) y = innerHeight - th - 16;
      tip.style.cssText = "width:" + tw + "px;left:" + x + "px;top:" + y + "px";
    }
    function fim() {
      if (!ov.isConnected) return;
      removeEventListener("scroll", onScroll, true); removeEventListener("resize", onScroll); document.removeEventListener("keydown", onKey, true);
      ov.remove(); S.tourOn = false; if (aoFim) aoFim(); else if (foco && foco.isConnected) foco.focus({ preventScroll: true });
    }
    function passo() {
      i++; if (i >= steps.length) return fim();
      var st = steps[i], p = Promise.resolve(); ocupado = true;
      if (st.act) p = p.then(function () { st.act(); return wait(180); });
      if (st.go) p = p.then(function () { var m = document.querySelector(".afp-modal"); if (m) { if (m.fechar) m.fechar(); else m.remove(); } document.body.classList.remove("afp-lock"); S.tab = st.go; render(); return wait(120); });
      p.then(function () {
        if (!ov.isConnected) return;
        var vis = function (q) { var e = q && document.querySelector(q); return e && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" ? e : null; };
        cur = vis(st.sel) || vis(st.alt);
        if (!cur) return passo();
        var r = cur.getBoundingClientRect(), dentro = !!cur.closest(".afp-bar,.afp-side") || r.top >= 70 && r.bottom <= innerHeight - 40;
        if (!dentro) { if (!cur.closest(".afp-modal")) window.scrollTo({ top: Math.max(0, r.top + scrollY - Math.max(110, (innerHeight - r.height) / 2 - 60)), behavior: "instant" }); else cur.scrollIntoView({ block: "center", behavior: "instant" }); }
        return wait(dentro ? 0 : 320).then(function () {
          tip.querySelector(".afp-tour-n").textContent = (i + 1) + " de " + steps.length;
          tip.querySelector("b").textContent = st.t; tip.querySelector("p").textContent = st.d;
          tip.querySelector("[data-next]").textContent = i === steps.length - 1 ? (aoFim ? "Começar" : "Entendi") : "Próximo";
          tip.querySelector("[data-skip]").style.visibility = i === steps.length - 1 ? "hidden" : "";
          place(); ocupado = false; if (ov.isConnected) tip.querySelector("[data-next]").focus({ preventScroll: true });
        });
      });
    }
    var ocupado = false;
    ov.querySelector("[data-next]").addEventListener("click", function () { if (!ocupado) passo(); });
    ov.querySelector("[data-skip]").addEventListener("click", fim);
    var raf = 0; function onScroll() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; place(); }); }
    // com o guia aberto, o teclado é dele: Esc fecha só o guia (não a janela de baixo) e Tab fica nos dois botões
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fim(); }
      else if (e.key === "Tab") { e.preventDefault(); e.stopPropagation(); var b = [].filter.call(ov.querySelectorAll("button"), function (x) { return x.style.visibility !== "hidden"; }); b[(b.indexOf(document.activeElement) + 1) % b.length].focus({ preventScroll: true }); }
    }
    addEventListener("scroll", onScroll, { capture: true, passive: true }); addEventListener("resize", onScroll); document.addEventListener("keydown", onKey, true);
    passo();
  }

  function render() {
    S.root.setAttribute("data-tab", S.tab); S.root.classList.remove("so-conta");
    S.el.innerHTML = '<div class="afp-shell"><aside class="afp-side" id="afp-lado"><div class="afp-lado-logo"><button type="button" class="afp-bar-logo" data-inicio aria-label="A Fórmula Mais, ir para o início">' + LOGO + "</button>" + SITE + '</div><nav aria-label="Ferramentas">' + ferramentas().map(function (t) {
      return '<button class="afp-nav" aria-current="' + (S.tab === t[0]) + '" data-tab="' + t[0] + '" title="' + esc(t[2]) + '" aria-label="' + esc(t[2]) + '"><span class="afp-navic">' + ic(t[1]) + "</span>" +
        "<span><b>" + esc(t[2]) + "</b><small>" + esc(t[3]) + "</small></span>" +
        (t[0] === "prescrever" && S.rx.length ? '<i class="afp-badge">' + S.rx.length + "</i>" : "") + "</button>";
    }).join("") + '</nav><p class="afp-aviso">' + ic("escudo", 16) + "<span>Material exclusivo para prescritores habilitados (RDC 67/2007, item 5.14).</span></p></aside>" +
      '<section class="afp-main" id="afp-view"></section></div>';
    S.el.querySelector("[data-inicio]").addEventListener("click", function () { fecharPops(); trocarAba("inicio"); });
    S.el.querySelectorAll("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () { S.root.classList.remove("gaveta"); var nt = b.getAttribute("data-tab"); if (nt !== S.tab) { S.q = ""; S.f = { esp: null, forma: null, via: null, tag: null, origem: "todas" }; S.lim = 48; } S.tab = nt; S.open = null; render(); window.scrollTo(0, 0); });
    });
    var v = S.el.querySelector("#afp-view");
    ({ inicio: viewInicio, formulas: viewFormulas, minhas: viewMinhas, laminas: viewLaminas, prescrever: viewPrescrever, pacientes: viewPacientes, farmacias: viewFarmacias, receituario: viewReceituario, perfil: viewPerfil })[S.tab](v);
    carrinho();
    var navEl = S.el.querySelector(".afp-side nav"), atv = navEl && navEl.querySelector('[aria-current="true"]');
    if (atv && navEl.scrollWidth > navEl.clientWidth + 4) navEl.scrollLeft = Math.max(0, atv.offsetLeft - (navEl.clientWidth - atv.offsetWidth) / 2);
    barra(); historia();
    // Tutorial geral no Início e guias por tela: cada um abre sozinho UMA vez por conta.
    acertaVistos();
    if (S.tab === "inicio" && !S.tourOn && !viu()) setTimeout(function () { if (S.tab !== "inicio" || S.tourOn || viu() || document.querySelector(".afp-modal")) return; marcar(); tour(); }, 600);
    else if (S.tab !== "minhas") guiaAuto(guiaDaTela());
  }
  /* ---------- barra da plataforma (fica fora do render: a busca nunca perde o foco) ---------- */
  var LOGO = '<img class="afp-marca" src="/assets/logo-a-formula-mais.svg" alt="A Fórmula Mais" width="904" height="227">';
  // volta ao site institucional: texto, sem logo
  var SITE = '<a class="afp-site" href="/">' + ic("voltar", 18) + "<span>Voltar ao site</span></a>";
  function primeiros(n) { var p = (n || "").split(" ").filter(Boolean); return /^dra?\.?$/i.test(p[0] || "") ? p.slice(0, 2).join(" ") : p[0] || ""; }
  function iniciais(n) { return (n || "").split(" ").filter(function (w) { return w && !/^dra?\.?$/i.test(w); }).filter(function (_, i, l) { return i === 0 || i === l.length - 1; }).map(function (w) { return w.charAt(0).toUpperCase(); }).join("") || "?"; }
  function plural(n, um, mais, vazio) { return n ? n + " " + (n > 1 ? mais : um) : vazio; }
  function ferramentas() {
    return [
      ["inicio", "inicio", "Início", "Visão geral"],
      ["formulas", "formulas", "Formulações", "Fórmulas por condição"],
      ["minhas", "editar", "Meu receituário", plural((S.minhas || []).length, "fórmula sua", "fórmulas suas", "Seus protocolos")],
      ["laminas", "laminas", "Lâminas técnicas", "Material completo"],
      ["prescrever", "prescrever", "Prescrever", plural(S.rx.length, "na receita", "na receita", "Monte a receita")],
      ["pacientes", "paciente", "Pacientes", plural(pacientes().length, "cadastrado", "cadastrados", "Cadastro e histórico")],
      ["farmacias", "loja", "Farmácias", plural(farmacias().length, "cadastrada", "cadastradas", "Para enviar a receita")],
      ["receituario", "receituario", "Modelo da receita", "Como ela sai"],
      ["perfil", "paciente2", "Meu perfil", "Foto, dados e registro"]
    ];
  }
  function sairConta() {
    var some = [pacientes().some(function (p) { return (p.historico || []).length || p.obs; }) ? "o histórico de receitas e as observações dos pacientes (o cadastro deles continua na sua conta)" : "", plural(farmacias().length, "farmácia parceira", "farmácias parceiras", ""), lsU(LS_POS, []).length ? "posologias salvas" : "", S.rx.length ? "a receita em andamento" : ""].filter(Boolean);
    if (some.length && !confirm("Estes dados ficam neste navegador e serão apagados ao sair: " + some.join(", ") + ".\n\nSair mesmo assim?")) return;
    var b = document.getElementById("pa-sair"); if (b) b.click();
  }
  function fecharPops(foco) {
    if (!S.bar) return; S.root.classList.remove("gaveta");
    S.bar.querySelectorAll(".afp-pop").forEach(function (p) { p.hidden = true; });
    S.bar.querySelectorAll("[data-pop]").forEach(function (b) { if (foco && b.getAttribute("aria-expanded") === "true") b.focus(); b.setAttribute("aria-expanded", "false"); });
  }
  function trocarAba(tab) { if (tab !== S.tab) { S.q = ""; S.f = { esp: null, forma: null, via: null, tag: null, origem: "todas" }; S.lim = 48; } irPara(tab); }
  function montarBarra(bar) {
    S.bar = bar; var nome = S.cfg.exibe, ini = rosto();
    function item(attr, icone, txt, extra) { return "<button type=\"button\" class=\"afp-pop-it" + (extra || "") + "\" " + attr + ">" + ic(icone, 20) + "<span>" + txt + "</span></button>"; }
    bar.innerHTML =
      '<div class="afp-bar-e"><button type="button" class="afp-bt" data-menu aria-label="Menu" aria-controls="afp-lado">' + ic("menu", 24) + '</button><button type="button" class="afp-bar-logo" data-ini aria-label="A Fórmula Mais, ir para o início">' + LOGO + "</button></div>" +
      '<form class="afp-busca" role="search"><button type="button" class="afp-bt afp-fechaq" data-fechaq aria-label="Fechar a busca">' + ic("voltar", 21) + "</button>" + ic("busca", 21) + '<input type="search" enterkeyhint="search" autocomplete="off" aria-label="Buscar" role="combobox" aria-expanded="false" aria-controls="afp-sug" aria-autocomplete="list">' +
        '<button type="button" class="afp-bt" data-limpaq aria-label="Limpar busca" hidden>' + ic("x", 18) + '</button><button type="button" class="afp-bt" data-filtros aria-label="Mostrar ou esconder filtros" title="Filtros">' + ic("filtro", 21) + '</button><div class="afp-sug" id="afp-sug" role="listbox" aria-label="Sugestões" hidden></div></form>' +
      '<div class="afp-bar-d">' + SITE + '<button type="button" class="afp-bt afp-lupa" data-lupa aria-label="Buscar" title="Buscar">' + ic("busca", 23) + "</button>" +
        '<div class="afp-popw afp-so-g"><button type="button" class="afp-bt" data-pop="ajuda" aria-expanded="false" aria-label="Ajuda" title="Ajuda">' + ic("ajuda", 24) + '</button><div class="afp-pop afp-pop-m" hidden>' +
          item("data-guia hidden", "ajuda", "Guia desta tela") + item("data-tour", "ok", "Ver tutorial") + '<a class="afp-pop-it" href="mailto:sac@aformulabr.com.br">' + ic("carta", 20) + "<span>Falar com a equipe técnica</span></a></div></div>" +
        '<button type="button" class="afp-bt afp-so-g" data-receita aria-label="Receita em andamento" title="Receita em andamento">' + ic("prescrever", 23) + '<i class="afp-bt-n" hidden></i></button>' +
        '<div class="afp-popw"><button type="button" class="afp-bt" data-pop="ferr" aria-expanded="false" aria-label="Ferramentas" title="Ferramentas">' + ic("grade", 24) + '</button><div class="afp-pop afp-pop-f" hidden></div></div>' +
        '<div class="afp-popw"><button type="button" class="afp-eu" data-pop="conta" aria-expanded="false" aria-label="Sua conta: ' + esc(nome) + '" title="Sua conta">' + ini + '</button><div class="afp-pop afp-pop-c" hidden>' +
          '<div class="afp-pop-id"><span class="afp-eu">' + ini + "</span><b data-pn>" + esc(nome) + "</b><small data-pr>" + esc([S.cfg.registro, S.cfg.especialidade].filter(Boolean).join(" · ")) + "</small><small>" + esc(S.perfil.email || "") + "</small></div>" +
          item('data-ir="perfil"', "editar", "Meu perfil", " afp-so-ok") + item('data-ir="receituario"', "receituario", "Modelo da receita", " afp-so-ok") +
          item("data-guia hidden", "ajuda", "Guia desta tela", " afp-so-p afp-so-ok") + item("data-tour", "ok", "Ver tutorial", " afp-so-p afp-so-ok") + '<a class="afp-pop-it afp-so-p" href="mailto:sac@aformulabr.com.br">' + ic("carta", 20) + "<span>Falar com a equipe técnica</span></a>" +
          '<a class="afp-pop-it" href="/">' + ic("site", 20) + "<span>Ir para o site A Fórmula</span></a>" + item("data-sair", "sair", "Sair da conta", " afp-pop-sair") + "</div></div>" +
      "</div>";
    var inp = bar.querySelector(".afp-busca input"), tm;
    function buscar() {
      clearTimeout(tm);
      var antes = S.tab === "pacientes" ? S.qPac : S.q; if ((antes || "") !== inp.value && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });   // resultado novo começa no topo
      if (S.tab === "pacientes") S.qPac = inp.value;
      else { S.q = inp.value; S.lim = 48; if (S.tab !== "formulas" && S.tab !== "minhas") { if (!S.q.trim()) return; S.tab = "formulas"; S.open = null; window.scrollTo(0, 0); } }
      render();
    }
    // sugestões enquanto digita: condição, ativo, fórmula ou especialidade, com quantas fórmulas cada uma traz
    var sg = bar.querySelector(".afp-sug"), sel = -1;
    function fechaSug() { sg.hidden = true; sg.innerHTML = ""; sel = -1; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); }
    function abreSug() {
      var q = inp.value.trim(); if (q.length < 2 || S.tab === "pacientes" || document.activeElement !== inp) return fechaSug();
      var l = AFBusca.sugerir(bidx(), q, 6); if (!l.length) return fechaSug();
      sg.innerHTML = l.map(function (x, i) { return '<button type="button" role="option" tabindex="-1" id="afp-sg' + i + '" data-sg="' + esc(x.rotulo) + '">' + ic({ ativo: "doses", "fórmula": "formulas", especialidade: "receituario" }[x.tipo] || "busca", 19) + "<b>" + esc(x.rotulo.charAt(0).toUpperCase() + x.rotulo.slice(1)) + "</b><small>" + esc(x.tipo) + " · " + x.n + "</small></button>"; }).join("");
      sel = -1; sg.hidden = false; inp.setAttribute("aria-expanded", "true");
    }
    function usaSug(b) { inp.value = b.getAttribute("data-sg"); bar.querySelector("[data-limpaq]").hidden = false; fechaSug(); buscar(); if (innerWidth < 900) inp.blur(); }
    inp.addEventListener("input", function () { bar.querySelector("[data-limpaq]").hidden = !inp.value; clearTimeout(tm); tm = setTimeout(function () { buscar(); abreSug(); }, 180); });
    inp.addEventListener("keydown", function (e) {
      var o = sg.querySelectorAll("[data-sg]"); if (sg.hidden || !o.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + o.length + (sel < 0 && e.key === "ArrowUp" ? 1 : 0)) % o.length; o.forEach(function (b, i) { b.setAttribute("aria-selected", i === sel); }); inp.setAttribute("aria-activedescendant", "afp-sg" + sel); }
      else if (e.key === "Enter" && sel > -1) { e.preventDefault(); usaSug(o[sel]); }
      else if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); fechaSug(); }
    });
    inp.addEventListener("blur", function () { setTimeout(fechaSug, 150); });
    bar.querySelector(".afp-busca").addEventListener("focusout", function () { setTimeout(buscaCel, 150); });
    sg.addEventListener("mousedown", function (e) { e.preventDefault(); });
    sg.addEventListener("click", function (e) { var b = e.target.closest("[data-sg]"); if (b) usaSug(b); });
    bar.querySelector(".afp-busca").addEventListener("submit", function (e) { e.preventDefault(); fechaSug(); buscar(); if (innerWidth < 900) inp.blur(); });
    bar.addEventListener("click", function (e) {
      var q = function (s) { return e.target.closest(s); }, pb = q("[data-pop]");
      if (pb) { var abre = pb.getAttribute("aria-expanded") !== "true"; fecharPops(); if (abre) { bar.querySelectorAll("[data-guia]").forEach(function (g) { g.hidden = !guiaDaTela(); }); pb.setAttribute("aria-expanded", "true"); pb.nextElementSibling.hidden = false; } return; }
      if (q("[data-menu]")) {
        if (innerWidth <= 900) { var g = !S.root.classList.contains("gaveta"); fecharPops(); S.root.classList.toggle("gaveta", g); }
        else { S.menuMin = !S.root.classList.contains("min"); S.root.classList.toggle("min", S.menuMin); }
        return;
      }
      if (q("[data-lupa]")) { fecharPops(); bar.classList.add("buscando"); inp.focus(); return; }   // celular: a lupa abre o campo na barra toda
      if (q("[data-fechaq]")) { inp.blur(); fechaSug(); bar.classList.remove("buscando"); bar.querySelector("[data-lupa]").focus({ preventScroll: true }); return; }
      if (q("[data-limpaq]")) { inp.value = ""; buscar(); inp.focus(); return; }
      if (q("[data-filtros]")) { var naLista = S.tab === "formulas" || S.tab === "minhas"; S.filtros = naLista ? !filtrosOn() : true; if (!naLista) S.tab = "formulas"; render(); return; }
      var ir = q("[data-ir]"); if (!ir && !q("[data-ini],[data-receita],[data-tour],[data-guia],[data-sair]")) return;
      fecharPops();
      if (S.root.classList.contains("so-conta") && !q("[data-sair]")) return;
      if (ir) trocarAba(ir.getAttribute("data-ir")); else if (q("[data-ini]")) trocarAba("inicio"); else if (q("[data-receita]")) trocarAba("prescrever");
      else if (q("[data-tour]")) tour(); else if (q("[data-guia]")) verGuia(guiaDaTela()); else sairConta();
    });
    document.addEventListener("click", function (e) { if (!e.target.closest(".afp-popw,.afp-side,[data-menu]")) fecharPops(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") fecharPops(true); });
    if (innerWidth <= 1180) S.root.classList.add("min");
  }
  // voltar/avançar do navegador anda entre as ferramentas; recarregar continua na mesma
  function historia() {
    var h = history.state || {}, novo = { afp: S.tab, open: S.open || null }; if (h.afp === novo.afp && h.open === novo.open) return;
    history[h.afp && !S.tourOn ? "pushState" : "replaceState"](novo, "");
  }
  var SEM_SALVAR = "Fechar sem salvar o que você digitou?";
  window.addEventListener("popstate", function (e) {
    if (!S.bar || S.tourOn || !e.state || !e.state.afp) return;
    var ms = [].slice.call(document.querySelectorAll(".afp-modal"));
    var menu = S.root.classList.contains("gaveta") || S.bar.querySelector(".afp-pop:not([hidden])");
    if (ms.length || menu) {   // com janela ou menu aberto, "voltar" fecha o que está por cima e a pessoa continua na mesma tela
      history.pushState({ afp: S.tab, open: S.open || null }, "");
      if (!ms.length) fecharPops(); else if (!ms.some(function (m) { return m.mudou && m.mudou(); }) || confirm(SEM_SALVAR)) ms.forEach(function (m) { if (m.fechar) m.fechar(); });
      return;
    }
    fecharPops(); S.tab = e.state.afp; S.open = e.state.open; render(); window.scrollTo(0, 0);
  });
  // outra aba do navegador mudou pacientes, farmácias ou receita: relê em vez de sobrescrever
  window.addEventListener("storage", function (e) {
    if (!S.bar || S.tourOn || !e.key || e.key.indexOf("afp-") !== 0 || e.newValue === null || e.key.slice(-uid().length) !== uid()) return;
    S.pac = null; S.farm = null; S.rx = lerRx(); var pv = lsU(LS_RX + "-pac", null) || {}; S.pacId = pv.id || null; S.paciente = pv.nome || ""; S.destK = pv.farm || "";
    if (!document.querySelector(".afp-modal") && S.root.getAttribute("data-tab") !== "consultorio") render();
  });
  function filtrosOn() { return S.filtros == null ? innerWidth > 900 : S.filtros; }
  // no celular o campo só fica aberto enquanto está em uso; com busca ativa, a lupa ganha um ponto
  function buscaCel() { var f = S.bar.querySelector(".afp-busca"); S.bar.classList.toggle("buscando", f.contains(document.activeElement)); S.bar.querySelector("[data-lupa]").classList.toggle("tem", !!f.querySelector("input").value); }
  function barra() {
    var b = S.bar; if (!b) return; var inp = b.querySelector(".afp-busca input"), pac = S.tab === "pacientes", v = (pac ? S.qPac : S.q) || "", lista = S.tab === "formulas" || S.tab === "minhas";
    if (inp.value !== v) inp.value = v;
    buscaCel();
    inp.placeholder = pac ? (innerWidth < 700 ? "Buscar paciente" : "Buscar paciente por nome, CPF, telefone ou e-mail") : S.tab === "minhas" ? innerWidth < 700 ? "Buscar nas minhas" : "Buscar no meu receituário" : innerWidth < 700 ? "Buscar fórmula" : "Buscar fórmula, ativo ou condição";
    b.querySelector("[data-limpaq]").hidden = !v;
    var bf = b.querySelector("[data-filtros]"); bf.hidden = pac; bf.setAttribute("aria-pressed", lista && filtrosOn()); bf.classList.toggle("tem", !!(S.f.esp || S.f.forma || S.f.via || S.f.tag));
    var n = b.querySelector(".afp-bt-n"); n.hidden = !S.rx.length; n.textContent = S.rx.length;
    b.querySelector(".afp-pop-f").innerHTML = ferramentas().map(function (t) {
      return '<button type="button" class="afp-app" data-ir="' + t[0] + '"' + (S.tab === t[0] ? ' aria-current="page"' : "") + '><span class="afp-navic">' + ic(t[1], 24) + (t[0] === "prescrever" && S.rx.length ? '<i class="afp-bt-n">' + S.rx.length + "</i>" : "") + "</span>" + esc(t[2]) + "</button>";
    }).join("");
  }
  function head(t, p, extra) { t = t.replace(/\*(.+?)\*/g, "<em>$1</em>"); return '<header class="afp-vh"><div><h2>' + t + "</h2>" + (p ? "<p>" + p + "</p>" : "") + "</div>" + (extra || "") + "</header>"; }

  /* ---------- helpers de fórmula ---------- */
  function lamina(n) { return S.laminas.filter(function (x) { return x.n === n; })[0]; }
  function original(key) {
    if (!key) return null;
    if (key.indexOf("m:") === 0) { var id = key.slice(2), mf = (S.minhas || []).filter(function (x) { return x.id === id; })[0]; return mf ? { l: MINHA_L, f: mf } : null; }
    var p = key.split(":"), l = lamina(p[0]); return l && l.formulas[+p[1]] ? { l: l, f: l.formulas[+p[1]] } : null;
  }
  function isBase(a) { return /^(excipiente|base\b|ve[ií]culo)/i.test(a || "") || /qsp/i.test(a || ""); }
  function ativos(f) { return (f.componentes || []).filter(function (c) { return !isBase(c.ativo); }).map(function (c) { return (c.ativo || "").replace(/\s*\(.*?\)/g, "").trim(); }); }
  function doses(f) {
    var q = f.quantidade || "", m = q.match(/(\d+)\s*(doses?|c[áa]psulas?|sach[êe]s?|unidades?)/i);
    if (m) return m[1] + " " + m[2].toLowerCase();
    m = q.match(/(\d+[.,]?\d*\s*(g|ml|mL))\b/); return m ? m[1] : "";
  }
  var VIA_AC = { topica: "tópico", topico: "tópico", transdermica: "transdérmico", transdermico: "transdérmico", oftalmica: "oftálmico", oftalmico: "oftálmico", dermica: "dérmico", otologica: "otológico", intravaginal: "intravaginal" };
  function viaNome(v) { var k = norm(v || ""); return "Uso " + (VIA_AC[k] || (v || "").toLowerCase()); }
  function viaLabel(f) { return f.via ? "Uso " + f.via.toLowerCase().replace(/(ic|ér|érm)a\b/, "$1o").replace(/ica\b/, "ico") : ""; }
  function copia(key) {
    var o = original(key).f;
    var fq = (o.quantidade || "").match(/\(([^)]+)\)/), forma = o.forma || (fq && formaDe(fq[1]) ? fq[1] : "");
    return { src: key, nome: o.nome, indicacao: o.indicacao || "", tags: (o.tags || []).slice(), forma: forma, via: o.via || "", viaO: o.via || "", componentes: (o.componentes || []).map(function (c) { return { ativo: c.ativo, dose: c.dose }; }), quantidade: o.quantidade || "", posologia: o.posologia || "" };
  }
  function naReceita(key) { return S.rx.some(function (r) { return r.src === key; }); }

  /* ---------- editor (pop-up) ---------- */
  function editor(item, idx) {
    // item = cópia editável; idx = posição na receita (null = novo)
    var src = original(item.src), l = src && src.l, f = JSON.parse(JSON.stringify(item));
    var modo = !item.src ? "nova" : item.src.indexOf("m:") === 0 ? "minha" : "lamina";
    var d = document.createElement("div"); d.className = "afp-modal";
    function rows() {
      return f.componentes.map(function (c, i) {
        return '<div class="afp-row"><input class="afp-in" maxlength="200" data-k="ativo" data-i="' + i + '" value="' + esc(c.ativo) + '" aria-label="Ativo">' +
          '<input class="afp-in afp-in-dose" maxlength="120" data-k="dose" data-i="' + i + '" value="' + esc(c.dose) + '" aria-label="Dose">' +
          '<button class="afp-icbtn" data-rm="' + i + '" aria-label="Remover ativo">' + ic("x", 16) + "</button></div>";
      }).join("");
    }
    d.innerHTML = '<div class="afp-dlg" role="dialog" aria-modal="true" aria-label="Editar fórmula">' +
      '<header class="afp-dlg-h"><div><span class="afp-tag">' + esc(modo === "nova" ? "Nova fórmula" : l ? l.titulo : "") + '</span><textarea class="afp-title-in" rows="1" maxlength="160" data-f="nome" placeholder="Nome da fórmula" aria-label="Nome da fórmula">' + esc(f.nome) + '</textarea></div>' +
      '<button class="afp-icbtn" data-close aria-label="Fechar">' + ic("x") + "</button></header>" +
      '<div class="afp-dlg-b">' +
      (modo === "lamina" && src && src.f.indicacao ? '<p class="afp-ind">' + esc(src.f.indicacao) + "</p>" : "") +
      (modo !== "lamina" ? '<label class="afp-full"><span>Indicação / descrição curta</span><input class="afp-in" maxlength="300" data-f="indicacao" value="' + esc(f.indicacao || "") + '" placeholder="Ex.: dor articular crônica"></label>' +
        '<label class="afp-full"><span>Tags para achar depois (separe por vírgula)</span><input class="afp-in" data-tags value="' + esc((f.tags || []).join(", ")) + '" placeholder="Ex.: articulações, dor, inflamação"></label>' : "") +
      '<div class="afp-forma" id="afp-forma"></div>' +
      '<div class="afp-comp-h"><span>Ativo</span><span>Dose</span></div><div id="afp-rows">' + rows() + "</div>" +
      '<button class="afp-ghost" data-addrow>' + ic("mais", 16) + " Adicionar ativo</button>" +
      '<label class="afp-full"><span>Quantidade</span><input class="afp-in" maxlength="200" data-f="quantidade" value="' + esc(f.quantidade) + '" placeholder="ex.: Fazer 30 doses"></label>' +
      '<label class="afp-full"><span>Posologia</span><textarea class="afp-in" maxlength="1500" data-f="posologia" rows="2">' + esc(f.posologia) + "</textarea></label>" +
      '<div class="afp-pos" id="afp-pos"></div>' +
      (src && src.f.observacoes ? '<p class="afp-obs">' + esc(src.f.observacoes) + "</p>" : "") +
      (modo === "lamina" && src ? (function () {
        var o = src.f, chips = [];
        tagsUso(o).forEach(function (t) { chips.push('<button type="button" class="afp-tagchip" data-tag="' + esc(t) + '">' + esc(t) + "</button>"); });
        ativos(o).forEach(function (t) { chips.push('<button type="button" class="afp-tagchip afp-tag-at" data-tag="' + esc(t) + '">' + esc(t) + "</button>"); });
        var vistos = {}; chips = chips.filter(function (c) { var k = norm(c.replace(/<[^>]+>/g, "")); if (vistos[k]) return false; vistos[k] = 1; return true; });
        var rel = relacionadas(item.src, 4);
        return '<div class="afp-relbox"><p class="afp-fg">Relacionado a</p><div class="afp-tags">' + chips.join("") +
          '<button type="button" class="afp-tagchip afp-tag-lam" data-lamtag>' + esc(src.l.titulo) + "</button></div>" +
          (rel.length ? '<p class="afp-fg">Fórmulas relacionadas</p><div class="afp-rel">' + rel.map(function (r) {
            return '<button type="button" class="afp-relit" data-relk="' + esc(r.key) + '"><b>' + esc(r.f.nome) + "</b><small>" + esc(r.l.titulo) + "</small></button>";
          }).join("") + "</div>" : "") + "</div>";
      })() : "") +
      "</div>" +
      '<div class="afp-val" id="afp-val" aria-live="polite"></div>' +
      '<footer class="afp-dlg-f">' + (modo === "lamina" && src ? '<button class="afp-link" data-lam>' + ic("laminas", 16) + " Ver lâmina</button>" : "<span></span>") +
      '<div class="afp-dlg-fa">' + (item.src ? '<button class="afp-ghost" data-reset title="Voltar ao original">Redefinir</button>' : "") +
      (modo === "minha" ? '<button class="afp-link afp-del" data-del>' + ic("lixo", 16) + " Excluir</button>" : "") + '<button class="afp-ghost" data-minha>' + ic("editar", 16) + (modo === "minha" ? " Atualizar no meu receituário" : " Salvar no meu receituário") + "</button>" +
      '<button class="afp-btn" data-save>' + ic(idx != null ? "ok" : "mais", 18) + (idx != null ? " Salvar na receita" : " Adicionar à receita") + "</button></div></footer></div>";
    document.body.appendChild(d); document.body.classList.add("afp-lock");
    var solta = prende(d), tt = d.querySelector(".afp-title-in"), alt = function () { tt.style.height = "auto"; tt.style.height = tt.scrollHeight + "px"; };
    tt.addEventListener("input", function () { if (/\n/.test(tt.value)) { tt.value = tt.value.replace(/\s*\n\s*/g, " "); f.nome = tt.value; } alt(); }); tt.addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); }); alt();
    function close() { d.remove(); solta(); document.removeEventListener("keydown", k); }
    d.fechar = close; var antes = JSON.stringify(f); d.mudou = function () { return JSON.stringify(f) !== antes; };
    function pode() { return !d.mudou() || confirm(SEM_SALVAR); }
    function k(e) { if (e.key === "Escape" && noTopo(d) && pode()) close(); }
    // atalhos de dentro da janela que levam para outro lugar também perguntam antes
    d.addEventListener("click", function (e) { if (e.target.closest("[data-tag],[data-lamtag],[data-relk],[data-lam],[data-reset]") && !pode()) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    document.addEventListener("keydown", k);
    function wireRows() {
      d.querySelectorAll("[data-i]").forEach(function (inp) { inp.addEventListener("input", function () { f.componentes[+inp.getAttribute("data-i")][inp.getAttribute("data-k")] = inp.value; }); });
      d.querySelectorAll("[data-rm]").forEach(function (b) { b.addEventListener("click", function () { f.componentes.splice(+b.getAttribute("data-rm"), 1); d.querySelector("#afp-rows").innerHTML = rows(); wireRows(); }); });
    }
    wireRows();
    // seletor de forma farmacêutica — fechado por padrão; mantém a forma que vem da fórmula
    var aberto = !f.forma && modo === "nova", sug = src ? copia(f.src) : { forma: item.forma || "", via: item.via || "" }, viaFixa = !!grupoVia(item.via) && (modo !== "nova" || idx != null);
    if (viaFixa) f.via = item.via;
    function mudou() { return (f.forma || "") !== (sug.forma || "") || (f.via || "") !== (sug.via || ""); }
    function formaUI() {
      var cur = formaDe(f.forma), box = d.querySelector("#afp-forma");
      box.innerHTML = '<div class="afp-forma-cur">' + foto(cur || "outra", 46) +
        '<div class="afp-forma-txt"><small>Forma farmacêutica</small><b>' + (esc(f.forma) || (modo === "lamina" ? "Não informada na lâmina" : "Não informada")) + "</b>" + (f.via ? "<span>" + esc(viaLabel(f)) + "</span>" : "") + "</div>" +
        (mudou() ? '<button type="button" class="afp-link afp-reset" data-freset title="Voltar para a forma sugerida na lâmina">Redefinir</button>' : "") + '<button type="button" class="afp-ghost" data-ftog>' + (aberto ? "Fechar" : f.forma ? "Alterar" : "Escolher forma") + "</button></div>" +
        (aberto ? '<div class="afp-forma-pick"><div class="afp-two"><label><span>Forma (escreva ou escolha abaixo)</span><input class="afp-in" data-f2="forma" value="' + esc(f.forma) + '"></label>' +
          (viaFixa ? '<div class="afp-viafixa"><span>Via de uso</span><b>' + ic("escudo", 16) + esc(viaLabel(f)) + "</b></div></div>" +
              '<p class="afp-hint afp-viahint">' + ic("escudo", 14) + "A via não muda: as doses e a base foram definidas para " + esc(GRUPO_NOME[grupoVia(f.via)] || "uso " + f.via) + ". Para outra via, crie uma fórmula nova.</p>"
            : '<label><span>Via de uso</span><select class="afp-in" data-f2="via"><option value="">Escolha a via</option>' + VIAS.filter(function (o) { return !ehNutri() || viaNutri(o[0]); }).map(function (o) { return '<option value="' + o[0] + '"' + (grupoVia(f.via) === grupoVia(o[0]) ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label></div>" +
              (grupoVia(f.via) ? '<p class="afp-hint afp-viahint">' + ic("escudo", 14) + "Mostrando só formas de " + esc(GRUPO_NOME[grupoVia(f.via)]) + ". Depois de salva, a via não muda mais.</p>" : "")) +
          FORMAS.map(function (g) {
            var itens = g.itens.filter(function (i) { return formaServe(i[0], f.via); });
            if (!itens.length) return "";
            return '<p class="afp-fg">' + esc(g.g) + '</p><div class="afp-fgrid">' + itens.map(function (i) {
              return '<button type="button" class="afp-fopt" aria-pressed="' + (cur === i[0]) + '" data-fo="' + i[0] + '">' + foto(i[0], 52) + "<span>" + esc(i[1]) + "</span></button>";
            }).join("") + "</div>";
          }).join("") + "</div>" : "");
      var fr = box.querySelector("[data-freset]"); if (fr) fr.addEventListener("click", function () { f.forma = sug.forma; f.via = sug.via; aberto = false; formaUI(); posUI(); });
      box.querySelector("[data-ftog]").addEventListener("click", function () { aberto = !aberto; formaUI(); });
      box.querySelectorAll("[data-f2]").forEach(function (inp) { inp.addEventListener("change", function () {
        var k = inp.getAttribute("data-f2"); f[k] = inp.value;
        if (k === "via") {   // via nova: o que não combina sai, para a pessoa escolher de novo
          if (conflitoVia(f)) { f.forma = ""; aberto = true; }
          if (conflitoPos(f.posologia, f.via)) { f.posologia = ""; d.querySelector('[data-f="posologia"]').value = ""; }
        }
        formaUI(); posUI();
      }); });
      box.querySelectorAll("[data-fo]").forEach(function (b) { b.addEventListener("click", function () {
        var it = FORMA_LIST.filter(function (x) { return x.id === b.getAttribute("data-fo"); })[0];
        if (!grupoVia(f.via)) f.via = it.via;
        f.forma = it.nome.replace(/\s*\(.*?\)/, ""); if (["vaginal", "nasal"].indexOf(grupoVia(f.via)) > -1 && !/vaginal/.test(f.forma)) f.forma += it.id === "gotas" ? " nasais" : " " + grupoVia(f.via); aberto = false; box.classList.remove("afp-bad"); formaUI(); posUI();
      }); });
    }
    formaUI();
    function posUI() {
      var box = d.querySelector("#afp-pos"), sg = posSugestoes(f), ta = d.querySelector('[data-f="posologia"]');
      box.innerHTML = '<span class="afp-pos-l">Posologia rápida</span>' +
        sg.minhas.map(function (p) { return '<span class="afp-poschip minha"><button type="button" data-pos="' + esc(p) + '">' + esc(p) + '</button><button type="button" class="afp-posx" data-posx="' + esc(p) + '" aria-label="Remover atalho">' + ic("x", 12) + "</button></span>"; }).join("") +
        sg.base.map(function (p) { return '<button type="button" class="afp-poschip" data-pos="' + esc(p) + '">' + esc(p) + "</button>"; }).join("") +
        '<button type="button" class="afp-link" data-possave>' + ic("mais", 14) + " Salvar a posologia atual como atalho</button>";
      box.querySelectorAll("[data-pos]").forEach(function (b) { b.addEventListener("click", function () { ta.value = b.getAttribute("data-pos"); f.posologia = ta.value; ta.classList.remove("afp-bad"); }); });
      box.querySelectorAll("[data-posx]").forEach(function (b) { b.addEventListener("click", function () { lsUSet(LS_POS, lsU(LS_POS, []).filter(function (x) { return x !== b.getAttribute("data-posx"); })); posUI(); }); });
      box.querySelector("[data-possave]").addEventListener("click", function () {
        var t = (ta.value || "").trim(); if (t.length < 4) { ta.classList.add("afp-bad"); ta.focus(); return; }
        var l = lsU(LS_POS, []); if (l.indexOf(t) < 0) { l.unshift(t); lsUSet(LS_POS, l.slice(0, 20)); } posUI(); toast("Posologia salva como atalho");
      });
    }
    posUI();
    d.querySelectorAll("[data-f]").forEach(function (inp) { inp.addEventListener("input", function () { f[inp.getAttribute("data-f")] = inp.value; }); });
    d.querySelector("[data-addrow]").addEventListener("click", function () { var pos = f.componentes.length; for (var bi = 0; bi < f.componentes.length; bi++) if (isBase(f.componentes[bi].ativo) || /qsp/i.test(f.componentes[bi].dose || "")) { pos = bi; break; } f.componentes.splice(pos, 0, { ativo: "", dose: "" }); d.querySelector("#afp-rows").innerHTML = rows(); wireRows(); var ins = d.querySelectorAll('[data-k="ativo"]'); ins[pos].focus(); });
    d.addEventListener("click", function (e) { if (((e.target === d && d.fora) || e.target.closest("[data-close]")) && pode()) close(); });
    d.addEventListener("input", function (e) { if (e.target.classList) e.target.classList.remove("afp-bad"); });
    // dose zerada ou fora do possível: o campo fica vermelho e um aviso pequeno aparece embaixo dele
    d.addEventListener("change", function (e) {
      var x = e.target; if (!x.getAttribute || x.getAttribute("data-k") !== "dose") return;
      var r = regrasAtivo(f).filter(function (r) { return r.comp === +x.getAttribute("data-i") && /^DOSE-/.test(r.codigo); })[0];
      if (!r) return;
      x.classList.add("afp-bad"); tiraDica(x);
      x.parentNode.insertAdjacentHTML("beforeend", '<small class="afp-dose-av" role="alert">' + (r.codigo === "DOSE-ZERO" ? "A dose não pode ser zero" : "Dose muito alta. Confira o número e a unidade") + "</small>");
    });
    function tiraDica(x) { var a = x.parentNode && x.parentNode.querySelector(".afp-dose-av"); if (a) a.remove(); }
    d.addEventListener("input", function (e) { if (e.target.getAttribute && e.target.getAttribute("data-k") === "dose") tiraDica(e.target); });
    var ti = d.querySelector("[data-tags]"); if (ti) ti.addEventListener("input", function () { f.tags = ti.value.split(",").map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean).slice(0, 12); });
    var confirmado = "";
    function checar(acao) {
      var v = validar(f), box = d.querySelector("#afp-val");
      d.querySelectorAll(".afp-bad").forEach(function (x) { x.classList.remove("afp-bad"); });
      if (!(f.nome || "").trim() || f.nome.trim().length < 3) d.querySelector(".afp-title-in").classList.add("afp-bad");
      d.querySelectorAll('[data-k="dose"]').forEach(function (x) { if (!x.value.trim() && d.querySelector('[data-k="ativo"][data-i="' + x.getAttribute("data-i") + '"]').value.trim()) x.classList.add("afp-bad"); });
      regrasAtivo(f).forEach(function (r) { var x = r.comp == null ? null : d.querySelector('[data-k="dose"][data-i="' + r.comp + '"]'); if (x) x.classList.add("afp-bad"); });
      ["quantidade", "posologia"].forEach(function (k) { var x = d.querySelector('[data-f="' + k + '"]'); if (x && (!x.value.trim() || (k === "posologia" && conflitoPos(x.value, f.via)))) x.classList.add("afp-bad"); });
      var fbox = d.querySelector("#afp-forma");
      if (!(f.forma || "").trim() || !grupoVia(f.via) || conflitoVia(f)) { fbox.classList.add("afp-bad"); if (!aberto) { aberto = true; formaUI(); } fbox.scrollIntoView({ block: "center", behavior: "smooth" }); }
      else fbox.classList.remove("afp-bad");
      if (v.erros.length) { box.innerHTML = '<div class="afp-val-err"><b>Antes de continuar:</b><ul>' + v.erros.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul></div>"; confirmado = ""; return false; }
      if (v.avisos.length && confirmado !== acao + v.avisos.join()) {
        box.innerHTML = '<div class="afp-val-av"><b>Confira antes de seguir</b> (clique de novo para confirmar):<ul>' + v.avisos.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul></div>";
        confirmado = acao + v.avisos.join(); return false;
      }
      box.innerHTML = ""; return true;
    }
    // depois do primeiro aviso, a lista acompanha o que a pessoa corrige
    function reve(e) {
      if (e.target.closest("[data-save],[data-minha]")) return;
      setTimeout(function () {
        var box = d.querySelector("#afp-val"); if (!box || !box.firstChild) return;
        var ul = box.querySelector(".afp-val-err ul"), er = validar(f).erros;
        if (ul && er.length) ul.innerHTML = er.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
        else if (ul || e.type === "input") { box.innerHTML = ""; confirmado = ""; }
      }, 0);
    }
    d.addEventListener("input", reve); d.addEventListener("change", reve); d.addEventListener("click", reve);
    // outra aba pode ter mexido na receita: só troca a fórmula se ela ainda for a mesma que foi aberta
    var naRx = idx != null, era = JSON.stringify(item);
    function poeNaRx() { if (!naRx || JSON.stringify(S.rx[idx]) !== era) return false; S.rx[idx] = f; return true; }
    d.querySelector("[data-save]").addEventListener("click", function () {
      if (!checar("rx")) return;
      f.componentes = f.componentes.filter(function (c) { return (c.ativo || "").trim(); });
      if (!naRx && f.src && naReceita(f.src) && !confirm("Esta fórmula já está na receita. Adicionar de novo?")) return;
      var trocou = poeNaRx() || (S.rx.push(f), false);
      saveRx(); close(); render(); toast(trocou ? "Fórmula atualizada" : "Adicionada à receita");
    });
    d.querySelector("[data-minha]").addEventListener("click", function () {
      if (!checar("minha")) return;
      f.componentes = f.componentes.filter(function (c) { return (c.ativo || "").trim(); });
      var lista = (S.minhas || []).slice(), id = modo === "minha" ? item.src.slice(2) : novoId();
      var reg = { id: id, nome: f.nome.trim(), indicacao: (f.indicacao || "").trim(), forma: f.forma, via: f.via, componentes: f.componentes, quantidade: f.quantidade, posologia: f.posologia,
        tags: (f.tags && f.tags.length ? f.tags : tagsUso((src && src.f) || {})).slice(0, 12), criadaEm: new Date().toISOString().slice(0, 10) };
      var i = lista.map(function (x) { return x.id; }).indexOf(id);
      if (i < 0) { if (lista.length >= 300) { d.querySelector("#afp-val").innerHTML = '<div class="afp-val-err">Limite de 300 fórmulas próprias atingido.</div>'; return; } }
      var b = this; b.disabled = true;
      salvarMinhas(function (l) { var k = l.map(function (x) { return x.id; }).indexOf(id); if (k > -1) l[k] = reg; else l.unshift(reg); return l; }).then(function () {
        var junto = poeNaRx(); if (junto) saveRx();   // aberta a partir da receita: a dose ajustada vale nas duas
        close(); render(); toast((i > -1 ? "Atualizada no meu receituário" : "Salva no meu receituário") + (junto ? " e na receita" : ""));
      }).catch(function (e) { b.disabled = false; d.querySelector("#afp-val").innerHTML = '<div class="afp-val-err">' + (e === 400 || e === 413 ? "Um dos textos é longo demais para salvar. Encurte e tente de novo." : "Não foi possível salvar agora. Tente de novo.") + "</div>"; });
    });
    wireTags(d, close);
    var del = d.querySelector("[data-del]"); if (del) del.addEventListener("click", function () {
      if (!confirm("Excluir esta fórmula do meu receituário?")) return;
      salvarMinhas(function (l) { return l.filter(function (x) { return x.id !== item.src.slice(2); }); }).then(function () { close(); render(); toast("Fórmula excluída"); }).catch(function () { toast("Não foi possível excluir agora. Tente de novo."); });
    });
    var lt = d.querySelector("[data-lamtag]"); if (lt) lt.addEventListener("click", function () { close(); S.tab = "laminas"; S.open = src.l.n; render(); });
    d.querySelectorAll("[data-relk]").forEach(function (b) { b.addEventListener("click", function () { close(); editor(copia(b.getAttribute("data-relk")), null); }); });
    var rs = d.querySelector("[data-reset]"); if (rs && !src) rs.remove(); else if (rs) rs.addEventListener("click", function () { close(); editor(copia(item.src), idx); });
    var lm = d.querySelector("[data-lam]"); if (lm) lm.addEventListener("click", function () { close(); S.tab = "laminas"; S.open = l.n; render(); });
    d.querySelector(".afp-title-in").focus();
  }
  function toast(t) {
    document.querySelectorAll(".afp-toast").forEach(function (o) { o.remove(); });
    var n = document.createElement("div"); n.className = "afp-toast"; n.innerHTML = ic(/^(Informe|Corrija|Escolha|Imagem|Não|Sem |Uma das|Limite|Sua sessão|O e-mail não|O envio|Este envio|Complete|Favorita salva só|Logo salvo só)/.test(t) ? "aviso" : "ok", 16) + esc(t);
    n.setAttribute("role", "status"); var ms = Math.max(2200, 900 + t.length * 60);   // texto longo fica mais tempo
    document.body.appendChild(n); setTimeout(function () { n.classList.add("out"); }, ms - 400); setTimeout(function () { n.remove(); }, ms);
  }

  /* ---------- tags ---------- */
  function tagsUso(f) { return f.tags || []; }
  function buscarTag(t) { var tg = tagsUso({ tags: [t] })[0]; var ehTag = todas().some(function (it) { return it.x.tags.indexOf(norm(t)) > -1; }); if (ehTag) { S.f.tag = t; S.q = ""; } else { S.q = t; S.f.tag = null; } S.f.esp = null; S.tab = "formulas"; S.lim = 48; render(); }
  function relacionadas(key, n) {
    var o = original(key); if (!o) return [];
    var tg = tagsUso(o.f).map(norm), at = ativos(o.f).map(norm);
    return todas().filter(function (it) { return it.key !== key; }).map(function (it) {
      var sc = 0;
      tagsUso(it.f).forEach(function (t) { if (tg.indexOf(norm(t)) > -1) sc += 2; });
      ativos(it.f).forEach(function (a) { if (at.indexOf(norm(a)) > -1) sc += 1; });
      return { it: it, sc: sc };
    }).filter(function (x) { return x.sc >= 3; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, n || 4).map(function (x) { return x.it; });
  }

  /* ---------- formulações: índice, busca e filtros ---------- */
  // Fonte única: fórmulas das lâminas + "Minhas fórmulas" (chave "m:<id>"). Índice normalizado montado 1x por mudança.
  var MINHA_L = { n: "m", titulo: "Meu receituário", especialidade: "Meu receituário", condicoes: [] };
  var IDX = null, BIDX = null;
  function invalidar() { IDX = BIDX = null; }
  function bidx() { return BIDX || (BIDX = AFBusca.indexar(todas())); }
  function todas() {
    if (IDX) return IDX;
    var out = [];
    S.laminas.forEach(function (l) { (l.formulas || []).forEach(function (f, i) { out.push({ l: l, f: f, key: l.n + ":" + i, minha: false }); }); });
    (S.minhas || []).forEach(function (f) { out.push({ l: MINHA_L, f: f, key: "m:" + f.id, minha: true }); });
    out.forEach(function (it) {
      var f = it.f, fm = formaDe(f.forma) || formaDe(f.quantidade);
      it.x = {
        nome: norm(f.nome), tags: tagsUso(f).map(norm), ativos: ativos(f).map(norm),
        cond: norm(it.l.titulo), ind: norm(f.indicacao),
        forma: fm || "", via: norm(f.via || (FORMA_LIST.filter(function (x) { return x.id === fm; })[0] || {}).via || ""),
        esp: it.l.especialidade || "Outras"
      };
    });
    return (IDX = out);
  }
  function topTags() {
    var c = {}; todas().forEach(function (it) { tagsUso(it.f).forEach(function (t) { c[t] = (c[t] || 0) + 1; }); });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || a.localeCompare(b); }).slice(0, 40).map(function (t) { return [t, c[t]]; });
  }
  S.f = { esp: null, forma: null, via: null, tag: null, origem: "todas" }; S.ordem = "rel"; S.lim = 48;
  function soMedico(it) { if (it.med == null) it.med = regrasAtivo(it.f, "bloqueia").some(function (r) { return /^NUT-/.test(r.codigo); }); return it.med; }
  function formaFiltro(it) { return FORMA_LIST.some(function (o) { return o.id === it.x.forma; }) ? it.x.forma : (it.f.forma || "").trim() ? "_outra" : "_sem"; }
  var FORMA_EXTRA = [{ id: "_outra", nome: "Outras formas" }, { id: "_sem", nome: "Sem forma informada" }];
  function filtrar() {
    var tem = (S.q || "").trim().length > 1, res = tem ? AFBusca.buscar(bidx(), S.q) : [], por = {}, r = [];
    S.busca = res; res.forEach(function (x) { por[x.i] = x; });
    todas().forEach(function (it, i) {
      it.motivo = por[i] ? por[i].motivo : "";
      if (tem && !por[i]) return;
      var x = it.x;
      if (S.f.origem === "minhas" && !it.minha) return;
      if (S.f.origem === "laminas" && it.minha) return;
      if (S.f.esp && x.esp !== S.f.esp) return;
      if (S.f.forma && formaFiltro(it) !== S.f.forma) return;
      if (S.f.via && x.via.indexOf(norm(S.f.via)) !== 0) return;
      if (S.f.tag && x.tags.indexOf(norm(S.f.tag)) < 0) return;
      if (ehNutri() && (!viaNutri(x.via) || soMedico(it))) return;   // CRN só vê uso oral/sublingual e sem medicamento
      r.push({ it: it, sc: tem ? por[i].pontos : 1 });
    });
    if (S.ordem === "az") r.sort(function (a, b) { return a.it.x.nome.localeCompare(b.it.x.nome); });
    else if (S.ordem === "lamina") r.sort(function (a, b) { return String(a.it.l.n).localeCompare(String(b.it.l.n)) || a.it.x.nome.localeCompare(b.it.x.nome); });
    else r.sort(function (a, b) { return b.sc - a.sc || a.it.x.nome.localeCompare(b.it.x.nome); });
    return r.map(function (x) { return x.it; });
  }
  function card(it) {
    var f = it.f, on = naReceita(it.key), at = ativos(f), ds = doses(f), fm = formaDe(f.forma) || formaDe(f.quantidade);
    return '<article class="afp-card' + (on ? " on" : "") + (it.minha ? " minha" : "") + '" data-det="' + it.key + '" tabindex="0">' +
      '<span class="afp-tag">' + (it.minha ? ic("editar", 12) + " Minha fórmula" : esc(it.l.especialidade || "")) + "</span>" +
      "<h3>" + esc(f.nome) + "</h3>" +
      (f.indicacao ? '<p class="afp-ind">' + esc(f.indicacao) + "</p>" : "") +
      (S.q && it.motivo ? '<p class="afp-motivo">' + esc(it.motivo) + "</p>" : "") +
      (tagsUso(f).length ? '<div class="afp-tags">' + tagsUso(f).slice(0, 3).map(function (t) { return '<button type="button" class="afp-tagchip" data-tag="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") + "</div>" : "") +
      (at.length ? '<p class="afp-at">' + esc(at.slice(0, 3).join(" · ")) + (at.length > 3 ? " <span>+" + (at.length - 3) + "</span>" : "") + "</p>" : "") +
      '<div class="afp-foot"><span class="afp-meta">' + (fm ? '<span class="afp-fbadge" title="' + esc(f.forma || "") + '">' + foto(fm, 30) + "</span>" : "") + (ds ? '<span class="afp-dose">' + esc(ds) + "</span>" : "") + "</span>" +
      '<span class="afp-cta">' + (on ? ic("ok", 16) + "Na receita" : ic("mais", 16) + "Prescrever") + "</span></div></article>";
  }
  function wireTags(root, after) {
    root.querySelectorAll("[data-tag]").forEach(function (b) { b.addEventListener("click", function (e) { e.stopPropagation(); if (after) after(); buscarTag(b.getAttribute("data-tag")); }); });
  }
  function wireCards(root) {
    wireTags(root);
    root.querySelectorAll("[data-det]").forEach(function (c) {
      var go = function () { editor(copia(c.getAttribute("data-det")), null); };
      c.addEventListener("click", go);
      c.addEventListener("keydown", function (e) { if (e.target === c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(); } });
    });
  }
  function sugestoes() {
    if (!S.q) return ""; var qd = AFBusca.quiseDizer(bidx(), S.q), l = qd ? [qd] : AFBusca.sugerir(bidx(), "", 6).map(function (x) { return x.rotulo; });
    return '<div class="afp-tags">' + (qd ? "Você quis dizer " : "") + l.map(function (t) { return '<button type="button" class="afp-tagchip" data-sug="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") + "</div>";
  }
  function viewFormulas(v, soMinhas) {
    if (soMinhas) { S.f.origem = "minhas"; S.f.tela = 1; } else if (S.f.tela) { S.f.origem = "todas"; S.f.tela = 0; }   // só desfaz o filtro que a tela Meu receituário ligou
    var lista = todas(), itens = filtrar(), vis = itens.slice(0, S.lim);
    var esps = []; lista.forEach(function (it) { if (!it.minha && esps.indexOf(it.x.esp) < 0) esps.push(it.x.esp); }); esps.sort();
    var formas = FORMA_LIST.concat(FORMA_EXTRA).filter(function (fo) { return lista.some(function (it) { return formaFiltro(it) === fo.id; }); });
    var vias = []; lista.forEach(function (it) { var vv = it.x.via; if (vv && vias.indexOf(vv) < 0) vias.push(vv); }); vias.sort();
    var nMinhas = (S.minhas || []).length;
    var ativosF = [];
    if (S.f.esp) ativosF.push(["esp", S.f.esp]);
    if (S.f.forma) ativosF.push(["forma", (FORMA_LIST.concat(FORMA_EXTRA).filter(function (x) { return x.id === S.f.forma; })[0] || {}).nome]);
    if (S.f.via) ativosF.push(["via", viaNome(S.f.via)]);
    if (S.f.tag) ativosF.push(["tag", "#" + S.f.tag]);
    if (S.q) ativosF.push(["q", "“" + S.q + "”"]);
    function sel(id, rot, ops, val) {
      return '<label class="afp-sel"><span>' + rot + '</span><select class="afp-in" data-fsel="' + id + '"><option value="">Todas</option>' +
        ops.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (val === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
    }
    v.innerHTML = (soMinhas
        ? head("Meu *receituário*", "Seus protocolos: fórmulas criadas por você ou variações salvas a partir das lâminas, com a sua posologia. Ficam guardadas na sua conta.",
            '<button class="afp-btn" data-nova>' + ic("mais", 18) + " Nova fórmula</button>")
        : head("Fórmulas por *condição*", "Busque por condição, ativo, tag ou nome. Combine filtros para chegar rápido na fórmula certa.",
            '<button class="afp-ghost" data-nova>' + ic("mais", 16) + " Criar fórmula</button>")) +
      '<div class="afp-tools">' +
      (!filtrosOn() ? "" : (soMinhas ? "" : '<div class="afp-chips"><button class="afp-chip" aria-pressed="' + !S.f.esp + '" data-e="">Todas as especialidades</button>' +
        esps.map(function (e) { return '<button class="afp-chip" aria-pressed="' + (S.f.esp === e) + '" data-e="' + esc(e) + '">' + esc(e) + "</button>"; }).join("") + "</div>") +
      '<div class="afp-filtros">' +
      (soMinhas ? "" : '<div class="afp-seg" role="group" aria-label="Origem">' + [["todas", "Todas"], ["laminas", "Das lâminas"], ["minhas", "Minhas (" + nMinhas + ")"]].map(function (o) {
        return '<button class="afp-seg-b" aria-pressed="' + (S.f.origem === o[0]) + '" data-org="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</div>") +
      sel("forma", "Forma", formas.map(function (fo) { return [fo.id, fo.nome]; }), S.f.forma) +
      sel("via", "Via", vias.map(function (x) { return [x, viaNome(x)]; }), S.f.via) +
      sel("tag", "Tag", topTags().map(function (t) { return [t[0], t[0] + " (" + t[1] + ")"]; }), S.f.tag) +
      sel("ordem", "Ordenar", [["rel", "Relevância"], ["az", "A–Z"], ["lamina", "Por lâmina"]], S.ordem).replace('<option value="">Todas</option>', "") +
      "</div>") +
      (ativosF.length ? '<div class="afp-ativos">' + ativosF.map(function (a) { return '<button class="afp-fchip" data-rmf="' + esc(a[0]) + '">' + esc(a[1]) + ic("x", 14) + "</button>"; }).join("") +
        '<button class="afp-link" data-limpatudo>Limpar filtros</button></div>' : "") +
      "</div>" +
      '<p class="afp-count"><b>' + itens.length + "</b> fórmula" + (itens.length === 1 ? "" : "s") + (itens.length !== lista.length && !soMinhas ? " de " + lista.length : "") + '<button type="button" class="afp-link afp-filt-m" data-filtm aria-expanded="' + filtrosOn() + '">' + ic("filtro", 18) + (filtrosOn() ? " Esconder filtros" : " Filtros") + "</button></p>" +
      (S.q && S.busca.aviso ? '<p class="afp-busca-aviso" role="status">' + esc(S.busca.aviso) + "</p>" : "") +
      '<div class="afp-grid">' + (vis.map(card).join("") ||
        (soMinhas && !nMinhas
          ? '<div class="afp-emptybox">' + ic("editar", 32) + "<b>Você ainda não criou fórmulas</b><p>Crie do zero ou abra uma fórmula das lâminas, ajuste e use “Salvar no meu receituário”.</p>" + '<button class="afp-btn" data-nova>' + ic("mais", 18) + " Nova fórmula</button></div>"
          : '<div class="afp-emptybox">' + ic("busca", 30) + (S.f.origem === "minhas" && !nMinhas ? "<b>Você ainda não criou fórmulas</b><p>Abra uma fórmula, ajuste e use “Salvar no meu receituário”.</p>" : "<b>Nenhuma fórmula com esses critérios</b><p>Tente menos palavras, outro termo (ex.: o ativo ou a condição) ou limpe os filtros.</p>") + sugestoes() + (ativosF.length ? '<button class="afp-ghost" data-limpatudo>Limpar filtros</button>' : "") + "</div>")) + "</div>" +
      (itens.length > vis.length ? '<div class="afp-mais"><button class="afp-ghost" data-mais>Mostrar mais ' + Math.min(48, itens.length - vis.length) + " de " + (itens.length - vis.length) + "</button></div>" : "");
    function on(sel2, fn) { v.querySelectorAll(sel2).forEach(function (b) { b.addEventListener("click", fn.bind(null, b)); }); }
    on("[data-e]", function (b) { S.f.esp = b.getAttribute("data-e") || null; S.lim = 48; render(); });
    on("[data-org]", function (b) { S.f.origem = b.getAttribute("data-org"); S.lim = 48; render(); });
    v.querySelectorAll("[data-fsel]").forEach(function (s2) { s2.addEventListener("change", function () { var k = s2.getAttribute("data-fsel"); if (k === "ordem") S.ordem = s2.value || "rel"; else S.f[k] = s2.value || null; S.lim = 48; render(); }); });
    on("[data-rmf]", function (b) { var k = b.getAttribute("data-rmf"); if (k === "q") S.q = ""; else S.f[k] = null; render(); });
    on("[data-limpatudo]", function () { S.q = ""; S.f = { esp: null, forma: null, via: null, tag: null, origem: soMinhas ? "minhas" : "todas" }; render(); });
    on("[data-sug]", function (b) { S.q = b.getAttribute("data-sug"); S.lim = 48; render(); });
    on("[data-mais]", function () { S.lim += 48; render(); });
    on("[data-filtm]", function () { S.filtros = !filtrosOn(); render(); });
    on("[data-nova]", function () { novaFormula(); });
    wireCards(v);
  }
  function viewMinhas(v) { viewFormulas(v, true); }
  function novaFormula(semGuia) {
    editor({ src: null, nome: "", indicacao: "", forma: "", via: "", componentes: [{ ativo: "", dose: "" }], quantidade: "", posologia: "", tags: [] }, null);
    if (semGuia !== true) guiaAuto("criar");
  }

  /* ---------- validação à prova de erros ---------- */
  var UNID = /^(\d+([.,]\d+)*\s*(mg|g|mcg|µg|ug|ng|ui|%|ml|l|meq|gotas?|(bilh|milh)(ão|ao|ões|oes)(\s*de)?(\s*ufc)?|ufc|mmol|cp|cps|c[áa]ps(ulas?)?|doses?)(\s*\/\s*(\d+([.,]\d+)?\s*)?[a-zà-ú]+)?|qsp(\s*\d+([.,]\d+)?\s*[a-zà-ú().]+)*(\s*=\s*\d+([.,]\d+)?\s*ml)?|q\.?s\.?p\.?)$/i;
  // Regras por ATIVO (via, dose, associação, receituário): mais/regras-ativos.js. "bloqueia" impede; "alerta" pede confirmação.
  function regrasAtivo(f, nivel) { return AFRegras.avaliar(f, { conselho: (S.perfil && S.perfil.conselho) || "" }).filter(function (r) { return !nivel || r.nivel === nivel; }); }
  function validar(f) {
    var erros = [], avisos = [], vistos = {};
    if ((f.nome || "").trim().length < 3) erros.push("Dê um nome à fórmula (mínimo 3 letras).");
    if (!(f.forma || "").trim()) erros.push("Falta a forma farmacêutica: escolha uma no quadro “Forma farmacêutica” (destacado em vermelho acima dos ativos).");
    else if (conflitoVia(f)) erros.push(conflitoVia(f));
    if (!grupoVia(f.via)) erros.push("Escolha a via de uso.");
    var og = original(f.src), vo = f.viaO || (og && norm(og.f.nome) === norm(f.nome) ? og.f.via : "");
    if (vo && grupoVia(vo) && grupoVia(vo) !== grupoVia(f.via)) erros.push("Esta fórmula é de " + (GRUPO_NOME[grupoVia(vo)] || "uso " + vo) + " na origem e a via foi trocada. Remova e adicione de novo.");
    if (conflitoQtd(f)) erros.push(conflitoQtd(f));
    if (ehNutri() && grupoVia(f.via) && !viaNutri(f.via)) erros.push("Nutricionistas (CRN) prescrevem só fórmulas de uso oral ou sublingual.");
    if ((f.forma || "").trim() && !viasDaForma(f.forma)) avisos.push("Forma “" + f.forma + "” não reconhecida: confirme que ela é de " + (GRUPO_NOME[grupoVia(f.via)] || "mesma via da fórmula") + ".");
    if (conflitoPos(f.posologia, f.via)) erros.push(conflitoPos(f.posologia, f.via));
    var comps = (f.componentes || []).filter(function (c) { return (c.ativo || "").trim(); });
    if (comps.length > 40) erros.push("Máximo de 40 ativos por fórmula (não cabe numa folha). Divida em duas.");
    if (!comps.length) erros.push("Inclua pelo menos um ativo com dose.");
    comps.forEach(function (c) {
      var a = c.ativo.trim(), dz = (c.dose || "").trim(), k = norm(a);
      if (!dz) erros.push("Informe a dose de “" + a + "”.");
      else if (!UNID.test(dz)) avisos.push("Confira a dose de “" + a + "” (" + dz + "): unidade não reconhecida.");
      if (vistos[k]) avisos.push("“" + a + "” aparece mais de uma vez."); vistos[k] = 1;
    });
    regrasAtivo(f).forEach(function (r) { (r.nivel === "bloqueia" ? erros : avisos).push(r.texto); });
    if (!(f.quantidade || "").trim()) erros.push("Informe a quantidade (ex.: Fazer 30 doses).");
    if (!(f.posologia || "").trim()) erros.push("Informe a posologia.");
    return { erros: erros, avisos: avisos };
  }

  /* ---------- persistência de Minhas fórmulas ---------- */
  function novoId() { return "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  // muda(lista) aplica a alteração; se outro aparelho gravou antes, o banco devolve a lista nova e a alteração é refeita sobre ela
  function salvarMinhas(muda, vez) {
    var lista = muda((S.minhas || []).slice());
    return enviar({ minhas: lista, rev: S.rev }).then(function (r) {
      if (r.status === 409 && !vez) return r.json().then(function (x) { S.minhas = x.minhas || []; S.rev = x.rev; return salvarMinhas(muda, 1); });
      if (!r.ok) throw r.status;
      return r.json().then(function (x) { S.minhas = lista; S.rev = x.rev; invalidar(); });
    });
  }

  /* ---------- lâminas ---------- */
  function pagina(n, p) {
    var k = n + "-" + p;
    if (!S.imgCache[k]) S.imgCache[k] = api("?img=" + encodeURIComponent(k)).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { return URL.createObjectURL(b); }).catch(function (e) { delete S.imgCache[k]; throw e; });
    return S.imgCache[k];   // guarda a promessa: a mesma página nunca é pedida duas vezes
  }
  function viewLaminas(v) {
    var l = S.open && lamina(S.open);
    if (l) {
      v.innerHTML = '<button class="afp-link afp-back" data-back>' + ic("voltar", 16) + " Todas as lâminas</button>" +
        head(esc(l.titulo), esc(l.resumo || ""), '<button class="afp-btn afp-baixar" data-baixar>' + ic("baixar", 18) + " Baixar lâmina (PDF)</button>") +
        '<div class="afp-lgrid"><div class="afp-pages">' +
        Array.from({ length: l.paginas || 0 }, function (_, i) { return '<figure class="afp-page" data-p="' + (i + 1) + '"><span>Página ' + (i + 1) + "</span></figure>"; }).join("") +
        '</div><aside class="afp-lside"><h3>Fórmulas desta lâmina <small>' + (l.formulas || []).length + "</small></h3>" +
        '<div class="afp-list">' + (l.formulas || []).map(function (f, i) {
          var k = l.n + ":" + i, ds = doses(f);
          return '<button class="afp-li' + (naReceita(k) ? " on" : "") + '" data-det="' + esc(k) + '"><span><b>' + esc(f.nome) + "</b><small>" + esc(ativos(f).slice(0, 3).join(" · ")) + (ds ? " — " + esc(ds) : "") + "</small></span>" + ic(naReceita(k) ? "ok" : "mais", 18) + "</button>";
        }).join("") + "</div>" +
        (l.contraindicacoes ? '<p class="afp-obs"><b>Contraindicações.</b> ' + esc(l.contraindicacoes) + "</p>" : "") + "</aside></div>";
      v.querySelector("[data-back]").addEventListener("click", function () { S.open = null; render(); });
      v.querySelector("[data-baixar]").addEventListener("click", function () { baixarLamina(l, this); });
      v.querySelectorAll(".afp-page").forEach(function (fig) {
        pagina(l.n, fig.getAttribute("data-p")).then(function (u) {
          var alt = l.titulo + " — página " + fig.getAttribute("data-p");
          fig.innerHTML = '<img alt="' + esc(alt) + '" src="' + u + '"><button type="button" class="afp-zbt" aria-label="Ampliar página">' + ic("busca", 16) + " Ampliar</button>";
          fig.addEventListener("click", function () { ampliar(u, alt); });
        })
          .catch(function () { fig.innerHTML = "<span>Página indisponível</span>"; });
      });
      wireCards(v);
      return;
    }
    v.innerHTML = head("Lâminas *técnicas*", "O material completo de cada linha, do jeito que foi aprovado.") +
      '<div class="afp-lcards">' + S.laminas.map(function (l) {
        return '<button class="afp-lcard" data-l="' + esc(l.n) + '"><figure data-thumb="' + l.n + '"></figure><span class="afp-tag">' + esc(l.especialidade || "") + "</span><b>" + esc(l.titulo) + "</b><small>" + (l.formulas || []).length + " fórmulas · " + (l.paginas || 0) + " páginas</small></button>";
      }).join("") + "</div>";
    v.querySelectorAll("[data-l]").forEach(function (b) { b.addEventListener("click", function () { S.open = b.getAttribute("data-l"); render(); window.scrollTo({ top: 0, behavior: "instant" }); }); });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) {   // miniatura só baixa quando chega perto da tela
      if (!e.isIntersecting) return; io.unobserve(e.target); var fig = e.target;
      pagina(fig.getAttribute("data-thumb"), 1).then(function (u) { fig.innerHTML = '<img alt="" src="' + u + '">'; }).catch(function () {});
    }); }, { rootMargin: "200px" });
    v.querySelectorAll("[data-thumb]").forEach(function (fig) { io.observe(fig); });
  }

  /* ---------- receita (A4) ---------- */
  function hoje() { return new Date().toLocaleDateString("pt-BR"); }
  /* Receita A4 paginada: cada fórmula fica inteira numa página; se não couber, abre página nova.
     Mede numa folha real (794×1123 px = A4 a 96 dpi) fora da tela. Cabeçalho e rodapé em toda página. */
  function posLabel(p) {
    p = (p || "").trim(); if (!p) return "";
    var m = p.match(/^(posologia|modo de uso|modo de usar|uso|aplica[çc][ãa]o)\s*:?\s*/i);
    return m ? "<b>" + esc(p.slice(0, m[0].length).replace(/\s*:?\s*$/, "")) + ":</b> " + esc(p.slice(m[0].length))
             : "<b>Posologia:</b> " + esc(p.charAt(0).toUpperCase() + p.slice(1));
  }
  // RDC 67/2007, 5.17.4: a receita não pode trazer nome da fórmula nem nome de fantasia — só via, forma, ativos, doses e uso.
  function formaTxt(f) { var x = (f.forma || "").trim(); return x ? x.charAt(0).toUpperCase() + x.slice(1) : ""; }
  function itemHTML(f, n) {
    return '<li value="' + n + '">' + (viaLabel(f) ? '<div class="rx-via">' + esc(viaLabel(f)) + "</div>" : "") +
      '<div class="rx-fn">' + (esc(formaTxt(f)) || "&nbsp;") + "</div>" +
      '<table class="rx-comp">' + (f.componentes || []).map(function (x) { return "<tr><td>" + esc(x.ativo) + "</td><td>" + esc(x.dose) + "</td></tr>"; }).join("") + "</table>" +
      (f.quantidade ? '<div class="rx-qsp">' + esc(f.quantidade) + "</div>" : "") +
      (f.posologia ? '<div class="rx-pos">' + posLabel(f.posologia) + "</div>" : "") + "</li>";
  }
  function folha(paciente, itens) {
    var c = S.cfg;
    itens = itens || S.rx;
    var head = '<header class="rx-head"><div><div class="rx-nome">' + esc(c.nome) + '</div><div class="rx-reg">' + esc([c.registro, c.especialidade].filter(Boolean).join(" · ")) + "</div></div>" +
      (c.logo ? '<img class="rx-logo" alt="" src="' + c.logo + '">' : "") + "</header>" +
      '<div class="rx-pac"><span>Paciente: <b>' + (esc(paciente) || "&nbsp;") + "</b></span><span>" + hoje() + "</span></div>";
    var fim = '<div class="rx-end"><div class="rx-sign">' +
      '<div class="rx-ass"><div class="rx-linha"></div><span>' + esc(c.nome) + (c.registro ? " · " + esc(c.registro) : "") + "</span></div></div></div>";
    var foot = '<footer class="rx-foot"><span>' + esc(c.rodape) + '</span><span class="rx-pg"></span></footer>';
    function pagina() { var p = document.createElement("div"); p.className = "rx-sheet"; p.innerHTML = head + '<div class="rx-body"><ol class="rx-list"></ol></div>' + foot; return p; }

    var m = document.createElement("div"); m.className = "rx-measure"; document.body.appendChild(m);
    var pages = [pagina()]; m.appendChild(pages[0]);
    function cheia(p) { var b = p.querySelector(".rx-body"); return b.scrollHeight > b.clientHeight + 1; }
    itens.forEach(function (f, i) {
      var p = pages[pages.length - 1], ol = p.querySelector(".rx-list");
      ol.insertAdjacentHTML("beforeend", itemHTML(f, i + 1));
      if (cheia(p) && ol.children.length > 1) {          // não cabe: leva a fórmula inteira para a próxima página
        var li = ol.lastElementChild; ol.removeChild(li);
        var np = pagina(); m.appendChild(np); pages.push(np); np.querySelector(".rx-list").appendChild(li);
      }
    });
    var last = pages[pages.length - 1]; last.querySelector(".rx-body").insertAdjacentHTML("beforeend", fim);
    if (cheia(last) && last.querySelector(".rx-list").children.length) {   // assinatura não coube: vai para a página seguinte, junto com a última fórmula
      last.querySelector(".rx-end").remove();
      var np2 = pagina(), ul = last.querySelector(".rx-list"); m.appendChild(np2); pages.push(np2);
      if (ul.children.length > 1) np2.querySelector(".rx-list").appendChild(ul.lastElementChild);
      np2.querySelector(".rx-body").insertAdjacentHTML("beforeend", fim);
      if (cheia(np2) && np2.querySelector(".rx-list").children.length) { last.querySelector(".rx-list").appendChild(np2.querySelector(".rx-list").lastElementChild); }
      if (!np2.querySelector(".rx-list").children.length) np2.querySelector(".rx-list").insertAdjacentHTML("beforebegin", '<p class="rx-cont">Continuação da receita com ' + itens.length + (itens.length > 1 ? " fórmulas" : " fórmula") + " nas páginas anteriores.</p>");
    }
    pages.forEach(function (p, i) { p.querySelector(".rx-pg").textContent = pages.length > 1 ? "Página " + (i + 1) + "/" + pages.length : ""; });
    var html = '<div class="rx-pages">' + pages.map(function (p) { return p.outerHTML; }).join("") + "</div>";
    m.remove();
    requestAnimationFrame(ajustarPrevias);
    return html;
  }
  // a folha é sempre 794 px; na tela ela é reduzida para caber na coluna
  function ajustarPrevias() {
    document.querySelectorAll(".afp-rxprev").forEach(function (el) {
      var p = el.querySelector(".rx-pages"); if (!p) return;
      var w = el.clientWidth - 56; p.style.zoom = Math.min(1, w / 794).toFixed(3);
    });
  }
  window.addEventListener("resize", function () { requestAnimationFrame(ajustarPrevias); });

  /* ---------- prescrever (carrinho) ---------- */
  // Impressão: a regra que esconde o resto da página e o @page A4 só valem durante a impressão da receita.
  function receitaOk() {
    if (!S.pacId && homonimos().length > 1) { toast("Escolha qual paciente é"); return false; }
    for (var i = 0; i < S.rx.length; i++) { var e = validar(S.rx[i]).erros; if (e.length) { editor(S.rx[i], i); var bt = document.querySelector(".afp-modal:last-of-type [data-save]"); if (bt) bt.click(); toast("Corrija a fórmula antes de emitir"); return false; } }
    return true;
  }
  // A receita não pode trazer nenhum indício de farmácia (nem no texto, nem no nome do arquivo).
  // "a fórmula" minúsculo é texto comum ("aplicar a fórmula à noite") e passa; o nome próprio, não.
  var INDICIO = /(^|[^A-Za-zÀ-ÿ])A\s*(FÓRMULA|FORMULA|F[óo]rmula)(?![A-Za-zÀ-ÿ])|a\.?f[oó]rmula(br|\.com)|\bAf[oó]rmula\b|\baformula\b|drogasil|droga\s*raia|drogaraia|pague\s*menos|ultrafarma|\bpanvel\b|drogarias?\b|\bbotica\b/;
  var REDE = /drogasil|droga\s*raia|pague\s*menos|ultrafarma|\bpanvel\b|drogarias?\b|\bbotica\b/i;
  function indicioFarmacia() {
    var c = S.cfg, onde = "", acha = function (x) { return INDICIO.test(x) || REDE.test(x); };
    S.rx.some(function (f) { var x = [f.forma, f.quantidade, f.posologia].concat((f.componentes || []).map(function (y) { return y.ativo + " " + y.dose; })).join(" | "); if (acha(x) || /farm[áa]cias?\b/i.test(x)) onde = "a fórmula “" + f.nome + "”"; return onde; });
    if (!onde && (acha(S.paciente || "") || /farm[áa]cias?\b/i.test(S.paciente || ""))) onde = "o nome do paciente";
    if (!onde && (acha(c.nome) || acha(c.especialidade) || /farm[áa]cias?\b/i.test(c.nome))) onde = "o seu nome ou a especialidade";
    if (!onde && (acha(c.rodape) || /farm[áa]cias?\b|@[^\s]*(farmacia|drogaria|manipula)/i.test(c.rodape))) onde = "o rodapé (endereço ou e-mail do consultório)";
    return onde;
  }
  function alertasOk(btn) {
    var l = []; S.rx.forEach(function (f, i) { regrasAtivo(f, "alerta").forEach(function (r) { l.push([i + 1, f.nome, r]); }); });
    AFRegras.cruzar(S.rx).forEach(function (r) { l.push([(r.de + 1) + " e " + (r.com + 1), "Fórmulas juntas", r]); });
    var marca = JSON.stringify([S.rx, S.pacId, S.paciente]); if (!l.length || S.visto === marca) return true;
    var d = modal("Confira antes de emitir", '<ul class="afp-als">' + l.map(function (x) { return "<li><b>" + x[0] + ". " + esc(x[1]) + "</b><p>" + esc(x[2].texto) + "<small>" + esc(x[2].fonte) + "</small></p></li>"; }).join("") + "</ul>", '<button type="button" class="afp-ghost" data-close>Voltar e corrigir</button><button type="button" class="afp-btn" data-ok>Revisei, continuar</button>', 600);
    d.querySelector("[data-ok]").addEventListener("click", function () { S.visto = marca; d.fechar(); if (btn && btn.isConnected) btn.click(); });
    return false;
  }
  function podeEmitir(btn) {
    if (!(S.paciente || "").trim()) { var pi = S.el.querySelector("#afp-pac"); if (pi) { pi.classList.add("afp-bad"); pi.focus(); } toast("Informe o paciente antes de emitir"); return false; }
    if (!S.perfil.conselho || !S.perfil.registroNumero) { toast("Complete o conselho e o número do registro no seu perfil antes de emitir"); return false; }
    if (!receitaOk()) return false;
    var o = indicioFarmacia(); if (!o) return alertasOk(btn);
    var d = modal("A receita cita uma farmácia", '<p class="afp-ind">A lei não permite nenhum indício de farmácia na receita. Corrija ' + esc(o) + " para continuar.</p>", '<span></span><div class="afp-dlg-fa"><button class="afp-btn" data-ok>Entendi</button></div>', 460);
    d.querySelector("[data-ok]").addEventListener("click", function () { d.fechar(); if (/rodapé/.test(o)) viewConsultorio(true); else if (/especialidade/.test(o)) irPara("perfil"); });
    return false;
  }
  var pdfLib = null;
  function carregaPdf() {
    return pdfLib || (pdfLib = new Promise(function (ok, erro) {
      if (window.AFPdf) return ok(window.AFPdf);
      var s = document.createElement("script"); s.src = "/area-do-prescritor_assets/mais/receita-pdf.js?v=1"; s.onload = function () { window.AFPdf ? ok(window.AFPdf) : erro(); }; s.onerror = erro; document.head.appendChild(s);
    }).then(function (l) { return l.preparar().then(function () { return l; }); }).catch(function (e) { pdfLib = null; throw e; }));
  }
  // Cópia da receita no momento do clique. Tudo o que vem depois (PDF, e-mail, WhatsApp, histórico) usa esta cópia:
  // trocar de paciente ou mexer em outra aba no meio do envio não muda o que sai nem em nome de quem.
  function tira() { return { rx: JSON.parse(JSON.stringify(S.rx)), paciente: S.paciente, pacId: S.pacId }; }
  // o PDF nasce da mesma folha da prévia; guardado enquanto a receita não muda
  function receitaPdf(rec) {
    var ass = JSON.stringify([rec.rx, rec.paciente, S.cfg, hoje()]);
    if (S.pdf && S.pdf.ass === ass) return Promise.resolve(S.pdf);
    return carregaPdf().then(function (l) {
      var m = document.createElement("div"); m.className = "rx-measure"; m.innerHTML = folha(rec.paciente, rec.rx); document.body.appendChild(m);
      var imgs = [].slice.call(m.querySelectorAll("img")).map(function (i) { return i.decode ? i.decode().catch(function () {}) : null; });
      return Promise.all(imgs).then(function () { return l.gerar(m.querySelector(".rx-pages"), { titulo: "Receita", autor: S.cfg.nome }); }).then(function (b) { m.remove(); return (S.pdf = { ass: ass, blob: b }); }, function (e) { m.remove(); throw e; });
    });
  }
  function nomeArquivo(rec) { return "receita-" + (norm(rec.paciente).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "paciente") + "-" + hoje().split("/").reverse().join("-") + ".pdf"; }
  function salvarArquivo(pdf, rec) {
    var u = URL.createObjectURL(pdf.blob), a = document.createElement("a"); a.href = u; a.download = nomeArquivo(rec); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function imprimir(rec) {
    var tit = document.title; document.title = "Receita";   // sem o nome do paciente: o título da página pode ir para a medição de audiência
    var st = document.createElement("style"); st.id = "afp-page"; st.textContent = "@page{size:A4;margin:0}";
    document.head.appendChild(st); document.body.classList.add("afp-printing");
    var foi = false, fim = function () { if (foi) return; foi = true; document.title = tit; document.body.classList.remove("afp-printing"); st.remove(); window.removeEventListener("afterprint", fim); menuFarmacia(false, rec); };
    window.addEventListener("afterprint", fim); window.print(); setTimeout(fim, 60000); /* celular pode não esperar o print(); o afterprint resolve antes */
  }
  function viewPrescrever(v) {
    if (!S.rx.length) {
      v.innerHTML = head("Monte a *receita*", "Monte a receita com as fórmulas que escolher.") +
        '<div class="afp-emptybox">' + ic("prescrever", 34) + "<b>Sua receita está vazia</b><p>Escolha fórmulas em Formulações ou dentro de uma lâmina. Você pode ajustar ativos e doses antes de adicionar.</p>" +
        '<button class="afp-btn" data-go>' + ic("formulas", 18) + " Ver formulações</button></div>";
      v.querySelector("[data-go]").addEventListener("click", function () { S.tab = "formulas"; render(); });
      return;
    }
    v.innerHTML = head("Monte a *receita*", "Revise as fórmulas, preencha o paciente e gere a receita.", '<button class="afp-ghost" data-clear>' + ic("lixo", 16) + " Limpar receita</button>") +
      '<div class="afp-rxgrid"><div class="afp-rxctl">' +
      painelPaciente() +
      '<section class="afp-panel"><h3>Fórmulas <small>' + S.rx.length + "</small></h3><p class=\"afp-hint\">O nome da fórmula é só para você: a lei não permite que ele saia na receita.</p><ul class=\"afp-cart\">" + S.rx.map(function (f, i) {
        var ds = doses(f);
        return '<li><button class="afp-cart-main" data-edit="' + i + '"><b>' + esc(f.nome) + "</b><small>" + esc(ativos(f).slice(0, 3).join(" · ")) + (ds ? " — " + esc(ds) : "") + "</small></button>" +
          '<button class="afp-icbtn" data-edit="' + i + '" aria-label="Editar">' + ic("editar", 17) + '</button><button class="afp-icbtn" data-rm="' + i + '" aria-label="Remover">' + ic("lixo", 17) + "</button>" +
          regrasAtivo(f).map(function (r) { return '<p class="afp-al' + (r.nivel === "bloqueia" ? " no" : "") + '">' + ic(r.nivel === "bloqueia" ? "x" : "alerta", 17) + "<span>" + esc(r.texto) + "<small>" + esc(r.fonte) + "</small></span></p>"; }).join("") + "</li>";
      }).join("") + "</ul>" + AFRegras.cruzar(S.rx).map(function (r) { return '<p class="afp-al afp-al-x">' + ic("alerta", 17) + "<span><b>Fórmulas " + (r.de + 1) + " e " + (r.com + 1) + " juntas:</b> " + esc(r.texto) + "<small>" + esc(r.fonte) + "</small></span></p>"; }).join("") + '<button class="afp-ghost" data-more>' + ic("mais", 16) + " Adicionar fórmula</button></section>" +
      '<p class="afp-hint">Os avisos ajudam, mas não cobrem tudo: sem aviso não quer dizer fórmula segura. Controle especial exige receituário próprio (Portaria SVS/MS 344/98).</p>' +
      '<button class="afp-btn afp-btn-lg" id="afp-pdf">' + ic("laminas", 18) + " Emitir receita em PDF</button>" +
      '<div class="afp-envbt afp-emite2"><button class="afp-ghost" id="afp-print">' + ic("print", 16) + ' Imprimir</button><button class="afp-ghost" id="afp-copy">' + ic("copia", 16) + " Copiar texto</button></div>" +
      painelEnvio() +
      '</div><div class="afp-rxprev" id="afp-prev">' + folha(S.paciente) + "</div></div>";
    var prev = v.querySelector("#afp-prev");
    wirePaciente(v, function () { prev.innerHTML = folha(S.paciente); });
    wireEnvio(v);
    v.querySelector("#afp-copy").addEventListener("click", function () {
      if (!podeEmitir(this)) return;
      copiar(receitaTexto(), "Receita copiada. Cole no seu sistema.");
    });
    v.querySelectorAll("[data-edit]").forEach(function (b) { b.addEventListener("click", function () { var i = +b.getAttribute("data-edit"); editor(S.rx[i], i); }); });
    v.querySelectorAll("[data-rm]").forEach(function (b) { b.addEventListener("click", function () { S.rx.splice(+b.getAttribute("data-rm"), 1); saveRx(); render(); }); });
    v.querySelector("[data-more]").addEventListener("click", function () { S.tab = "formulas"; render(); });
    v.querySelector("[data-clear]").addEventListener("click", function () { if (confirm("Limpar as fórmulas e o paciente desta receita?")) { S.rx = []; S.pacId = null; S.paciente = ""; saveRx(); render(); } });
    v.querySelector("#afp-print").addEventListener("click", function () {
      if (!podeEmitir(this)) return;
      var w = document.getElementById("afp-print-root") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "afp-print-root" }));
      var rec = tira(); w.innerHTML = folha(rec.paciente, rec.rx); registrarReceita("impressa", rec); imprimir(rec);
    });
    v.querySelector("#afp-pdf").addEventListener("click", function () {
      if (!podeEmitir(this)) return;
      var b = this, antes = b.innerHTML, rec = tira(); b.disabled = true; b.textContent = "Gerando o PDF…";
      receitaPdf(rec).then(function (pdf) { salvarArquivo(pdf, rec); registrarReceita("PDF", rec); menuFarmacia(true, rec); }, function (e) { toast(e && e.code === "cortada" ? "Uma das fórmulas não cabe numa folha. Divida em duas." : "Não foi possível gerar o PDF. Use Imprimir e escolha “Salvar como PDF”."); })
        .then(function () { b.disabled = false; b.innerHTML = antes; });
    });
    carregaPdf().catch(function () {});   // deixa o gerador pronto enquanto a pessoa revisa
  }

  /* ---------- meu receituário ---------- */
  // Logo: aceita qualquer imagem; reduz no navegador (máx. 600 px, PNG) para caber no armazenamento local.
  function lerLogo(file) {
    return new Promise(function (ok, erro) {
      if (!file || !/^image\//.test(file.type)) return erro("Escolha um arquivo de imagem (PNG, JPG, SVG ou WebP).");
      if (file.size > 8 * 1024 * 1024) return erro("Imagem muito grande (máx. 8 MB).");
      var r = new FileReader();
      r.onerror = function () { erro("Não foi possível ler o arquivo."); };
      r.onload = function () {
        var img = new Image();
        img.onerror = function () { erro("Não foi possível abrir essa imagem."); };
        img.onload = function () {
          var w = img.naturalWidth || 600, h = img.naturalHeight || 300, k = Math.min(1, 600 / Math.max(w, h));
          var cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          var u = cv.toDataURL("image/png");
          while (u.length > 250000 && cv.width > 120) {   // até ~190 KB, para caber na conta
            cv.width = Math.round(cv.width * .8); cv.height = Math.round(cv.height * .8); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); u = cv.toDataURL("image/png");
          }
          ok(u);
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }
  function viewReceituario(v) {
    var c = S.cfg, p = S.perfil;
    var exemplo = S.rx.length ? null : [{ nome: "Fórmula de exemplo", forma: "cápsula", via: "oral", componentes: [{ ativo: "Ativo A", dose: "100 mg" }, { ativo: "Ativo B", dose: "50 mg" }], quantidade: "Fazer 30 doses", posologia: "Tomar 1 dose ao dia." }];
    function bloco(t, txt, acao) { return '<section class="afp-panel"><header class="afp-pf-h"><h3>' + t + '</h3><button type="button" class="afp-ghost" data-ed="' + acao + '">' + ic("editar", 16) + ' Editar</button></header><p class="afp-pf-tx">' + txt + "</p></section>"; }
    v.innerHTML = head("Modelo da *receita*", "É assim que sua receita sai. Edite qualquer parte.") +
      '<div class="afp-rxgrid"><div class="afp-rxctl">' +
      '<section class="afp-panel"><h3>Logo</h3><div class="afp-logo">' + (c.logo ? '<img alt="Seu logo" src="' + c.logo + '">' : ic("upload", 26)) +
      '<div><button type="button" class="afp-ghost" id="afp-lbtn">' + ic("upload", 16) + (c.logo ? " Trocar logo" : " Enviar logo") + "</button>" +
      (c.logo ? '<button type="button" class="afp-link" id="afp-lrm">Remover</button>' : "") +
      "<small>PNG, JPG, SVG ou WebP. Sai no canto superior direito da receita.</small></div></div></section>" +
      bloco("Nome e registro", esc(c.nome) + "<br>" + esc(c.registro), "registro") +
      bloco("Tratamento e especialidade", esc([p.tratamento, c.especialidade].filter(Boolean).join(" · ")), "edita") +
      bloco("Consultório e rodapé", esc(c.rodape).replace(/\n/g, "<br>"), "cons") +
      '</div><div class="afp-rxprev" id="afp-prev2"></div></div>';
    v.querySelector("#afp-prev2").innerHTML = folha("Nome do paciente", exemplo || S.rx);
    v.querySelectorAll("[data-ed]").forEach(function (b) { b.addEventListener("click", function () { ({ registro: editarRegistro, edita: editarPerfil, cons: function () { viewConsultorio(true); scrollTo(0, 0); } })[b.getAttribute("data-ed")](); }); });
    v.querySelector("#afp-lbtn").addEventListener("click", escolherLogo);
    var rm = v.querySelector("#afp-lrm"); if (rm) rm.addEventListener("click", function () { guardaLogo("").then(render); });
  }

  /* ======================================================================
     Ajustes da reunião 27/11: pacientes, farmácias parceiras, envio,
     carrinho, download/zoom das lâminas, posologias rápidas.
     Farmácias ficam SÓ neste navegador (por conta), como a receita. Do paciente, o cadastro vai para a conta.
     ====================================================================== */
  function uid() { return norm((S.perfil && S.perfil.email) || (S.access && S.access.email) || "local").replace(/[^a-z0-9@._-]/g, ""); }
  function lsU(k, d) { return lsGet(k + ":" + uid(), d); }
  function lsUSet(k, v) { return lsSet(k + ":" + uid(), v); }
  var LS_PAC = "afp-pacientes-v1", LS_FARM = "afp-farmacias-v1", LS_POS = "afp-posologias-v1";
  function pacientes() { return S.pac || (S.pac = lsU(LS_PAC, [])); }
  function salvarPac() { var ok = lsUSet(LS_PAC, S.pac); S.pacSolto = !ok; if (!ok) toast("Não foi possível salvar neste navegador"); else sobePac(); return ok; }
  /* O CADASTRO do paciente (nome, CPF, nascimento, telefone, e-mail) fica guardado na conta, para abrir em qualquer
     aparelho. Observações e histórico de receitas são dado de saúde: continuam só neste navegador. */
  function cadPac(p) { return { id: p.id, nome: p.nome || "", cpf: p.cpf || "", nascimento: p.nascimento || "", telefone: p.telefone || "", email: p.email || "" }; }
  function cadTodos() { return pacientes().filter(function (p) { return p && p.id && (p.nome || "").trim().length > 1; }).map(cadPac); }
  // junta a lista da conta com a deste navegador: da conta vem o cadastro; daqui, observações e histórico
  function juntaPac(serv, rev) {
    if (!Array.isArray(serv)) return;   // servidor antigo: segue só no navegador
    var local = lsU(LS_PAC, []), porId = {}, sujo = !!lsU(LS_PAC + "-sujo", 0) || (!rev && local.length > 0), tem = {};
    local.forEach(function (p) { if (p && p.id) porId[p.id] = p; });
    var out = serv.map(function (s) { tem[s.id] = 1; var l = porId[s.id] || {}; return sujo && porId[s.id] ? l : Object.assign({ obs: l.obs || "", historico: l.historico || [] }, s); });
    if (sujo) local.forEach(function (p) { if (p && p.id && !tem[p.id]) out.push(p); });   // o que ainda não subiu não se perde
    S.pac = out; S.pacRev = rev || 0; S.pacUlt = sujo ? null : JSON.stringify(serv.map(cadPac)); lsUSet(LS_PAC, out);
    if (sujo) sobePac();
  }
  function sobePac() {
    if (S.pacRev == null) return;   // a conta ainda não respondeu (ou não guarda pacientes)
    var lista = cadTodos(), txt = JSON.stringify(lista);
    if (txt === S.pacUlt) { lsUSet(LS_PAC + "-sujo", 0); return; }   // só histórico ou observação mudou: nada a subir
    lsUSet(LS_PAC + "-sujo", 1);
    if (S.pacIndo) { S.pacDeNovo = 1; return; }
    S.pacIndo = 1;
    var fim = function (ok) {
      S.pacIndo = 0;
      if (S.pacDeNovo) { S.pacDeNovo = 0; return sobePac(); }
      if (!ok && !S.pacAvisou) { S.pacAvisou = 1; toast("Pacientes salvos só neste navegador por enquanto"); }
    };
    (function manda(vez) {
      enviar({ pacientes: lista, revPac: S.pacRev }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.ok) { S.pacRev = j.rev; S.pacUlt = txt; S.pacAvisou = 0; if (JSON.stringify(cadTodos()) === txt) lsUSet(LS_PAC + "-sujo", 0); else S.pacDeNovo = 1; return fim(true); }
          if (r.status === 409 && !vez && Array.isArray(j.pacientes)) {   // outro aparelho gravou antes: junta e tenta de novo
            var tem = {}; pacientes().forEach(function (p) { tem[p.id] = 1; });
            j.pacientes.forEach(function (s) { if (!tem[s.id]) S.pac.push(Object.assign({ obs: "", historico: [] }, s)); });
            S.pacRev = j.rev; lsUSet(LS_PAC, S.pac); lista = cadTodos(); txt = JSON.stringify(lista); return manda(1);
          }
          if (r.status === 413 || r.status === 400) { S.pacAvisou = 1; toast(r.status === 413 ? "Cadastro de pacientes grande demais para guardar na conta" : "Algum paciente tem dado fora do padrão e não foi para a conta"); }
          fim(false);
        });
      }).catch(function () { fim(false); });
    })(0);
  }
  // antes de gravar, parte do que está no navegador: outra aba pode ter registrado uma receita. Se a última gravação falhou, vale a memória.
  function relePac() { if (!S.pacSolto) S.pac = null; return pacientes(); }
  function farmacias() { return S.farm || (S.farm = lsU(LS_FARM, [])); }
  function salvarFarm() { if (!lsUSet(LS_FARM, S.farm)) toast("Não foi possível salvar neste navegador"); }
  // Unidades da rede: a mesma lista da página Encontre uma loja; "em breve" e sem contato ficam de fora.
  var RAIO = 30, lojasP = null;
  function carregaLojas() {
    return lojasP || (lojasP = fetch("/encontre-uma-loja_assets/lojas.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (l) {
      S.lojas = l.filter(function (x) { return !/em breve/i.test(x.nome) && (x.email || x.celular); }); return S.lojas;
    }).catch(function (e) { lojasP = null; throw e; }));
  }
  // coordenada do consultório: vem do cadastro; se ainda não veio, busca pelo CEP (só o CEP sai do navegador)
  function meuPonto() {
    if (S.perfil.geo && S.perfil.geo.lat) return Promise.resolve(S.perfil.geo);
    var c = soDig(S.perfil.cep); if (c.length !== 8) return Promise.resolve(null);
    var ctl = window.AbortController ? new AbortController() : null; if (ctl) setTimeout(function () { ctl.abort(); }, 4000);
    return fetch("https://cep.awesomeapi.com.br/json/" + c, ctl ? { signal: ctl.signal } : {}).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && +j.lat ? (S.perfil.geo = { lat: +j.lat, lng: +j.lng, precisao: "rua" }) : null; }).catch(function () { return null; });
  }
  function km(a, b) { var r = Math.PI / 180, x = Math.pow(Math.sin((b.lat - a.lat) * r / 2), 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.pow(Math.sin((b.lng - a.lng) * r / 2), 2); return 12742 * Math.asin(Math.sqrt(x)); }
  function kmTxt(d) { return d == null ? "" : d < 1 ? "menos de 1 km" : d < 10 ? d.toFixed(1).replace(".", ",") + " km" : Math.round(d).toLocaleString("pt-BR") + " km"; }
  // destinos = farmácias que a pessoa cadastrou (p:id) + unidades por distância (u:id)
  function destinos() {
    return Promise.all([carregaLojas(), meuPonto()]).then(function (r) {
      var g = r[1], u = r[0].map(function (x) { return { k: "u:" + x.id, id: x.id, nome: "A Fórmula " + x.nome, sub: (x.endereco || "").replace(/,?\s*Brasil$/, ""), cid: [x.cidade, x.estado].filter(Boolean).join("/"), email: /^[\x21-\x7e]+@[\x21-\x7e]+\.[a-z]{2,}$/i.test((x.email || "").trim()) ? x.email.trim() : "", zap: soDig(x.celular), d: g && x.lat ? km(g, x) : null }; });
      u.sort(function (a, b) { return a.d == null ? (a.nome < b.nome ? -1 : 1) : a.d - b.d; });
      return { geo: g, unid: u, minhas: farmacias().map(function (f) { return { k: "p:" + f.id, nome: f.nome, sub: f.cidade || "", cid: "", email: f.email, zap: soDig(f.whatsapp), d: null }; }) };
    });
  }
  function favorita() { return S.perfil.favorita || lsU("afp-favorita-v1", ""); }
  function favoritar(k) {
    S.perfil.favorita = k; lsUSet("afp-favorita-v1", k);
    return enviar({ favorita: k }).then(function (r) { if (!r.ok) throw 0; }).catch(function () { toast("Favorita salva só neste navegador"); });
  }
  function cartaoDestino(x, marcado, nome) {
    var fav = favorita() === x.k;
    return '<label class="afp-dest' + (marcado ? " on" : "") + '"><input type="radio" name="' + nome + '" value="' + esc(x.k) + '"' + (marcado ? " checked" : "") + '><span class="afp-dest-t"><b>' + esc(x.nome) + (fav ? ' <i class="afp-favtag">' + ic("estrela", 13) + " Favorita</i>" : "") + "</b>" + (x.sub ? "<small>" + esc(x.sub) + "</small>" : "") + "</span>" + (x.d != null ? '<span class="afp-km">' + kmTxt(x.d) + "</span>" : "") + "</label>";
  }
  function pacAtual() { return pacientes().filter(function (p) { return p.id === S.pacId; })[0] || null; }
  function soDig(s) { return (s || "").replace(/\D/g, ""); }
  function cpfFmt(s) { var d = soDig(s).slice(0, 11); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : d; }
  // formata sem jogar o cursor para o fim quando a pessoa corrige no meio
  function mascara(i, fmt) {
    var foco = document.activeElement === i, n = foco ? soDig(i.value.slice(0, i.selectionStart)).length : 0; i.value = fmt(i.value); if (!foco) return;
    for (var p = 0, k = 0; p < i.value.length && k < n; p++) if (/\d/.test(i.value.charAt(p))) k++;
    i.setSelectionRange(p, p);
  }
  function cepFmt(s) { var d = soDig(s).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d; }
  function cpfOk(s) {
    var d = soDig(s); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
    for (var t = 9; t < 11; t++) { var sm = 0; for (var i = 0; i < t; i++) sm += +d[i] * (t + 1 - i); if (((sm * 10) % 11) % 10 !== +d[t]) return false; }
    return true;
  }
  function telFmt(s) { var d = soDig(s); if (d.length === 13 && d.indexOf("55") === 0) d = d.slice(2); return d.length === 11 ? d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3") : d.length === 10 ? d.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3") : s || ""; }
  function emailOk(s) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s || "") && /^[\x21-\x7e]+$/.test(s); }
  function dataBR(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] : iso || ""; }

  /* ---------- via × forma farmacêutica (uso oral não mostra forma tópica e vice-versa) ---------- */
  // Regra da reunião 27/11: nutricionista (CRN) não prescreve nada de uso tópico.
  function ehNutri() { return /^crn/i.test(((S.perfil && S.perfil.conselho) || "").trim()); }
  /* Segurança: a via é da fórmula. Dose e veículo de uso oral não servem para a pele (e o contrário pode ser tóxico),
     então fórmula com via definida NÃO troca de via; só fórmula nova escolhe, e a forma tem de combinar. */
  function grupoVia(v) {
    v = norm(v).trim().replace(/^(via|uso)\s+/, ""); if (!v) return "";
    var m = { oral: "oral", bucal: "oral", sublingual: "sublingual", transdermica: "transdermica", transdermico: "transdermica", topica: "topica", topico: "topica", cutanea: "topica", capilar: "topica", dermatologica: "topica",
      vaginal: "vaginal", intravaginal: "vaginal", nasal: "nasal", intranasal: "nasal", oftalmica: "oftalmica", oftalmico: "oftalmica" };
    if (m[v]) return m[v];
    return /[\/,+]|\s(e|ou)\s/.test(v) ? "" : v;   // "oral/tópica" não é via: obriga a escolher uma
  }
  var VIAS = [["oral", "Oral"], ["sublingual", "Sublingual"], ["tópica", "Tópica"], ["transdérmica", "Transdérmica"], ["vaginal", "Vaginal"], ["nasal", "Nasal"], ["oftálmica", "Oftálmica"]];
  var GRUPO_NOME = { oral: "uso oral", sublingual: "uso sublingual", topica: "uso tópico", transdermica: "uso transdérmico", vaginal: "uso vaginal", nasal: "uso nasal", oftalmica: "uso oftálmico" };
  // vias possíveis de cada forma (a 1ª é a sugerida). Forma fora da tabela = só a via dela em FORMAS.
  var FORMA_VIAS = { creme: ["topica", "transdermica", "vaginal"], gel: ["topica", "transdermica", "vaginal"], spray: ["topica", "nasal", "sublingual"], gotas: ["oral", "sublingual"], strip: ["oral", "sublingual"], sublingual: ["sublingual"] };
  function viasDoId(id) { if (FORMA_VIAS[id]) return FORMA_VIAS[id]; var x = FORMA_LIST.filter(function (y) { return y.id === id; })[0]; return x ? [grupoVia(x.via)] : null; }
  // Texto livre. 1) vias escritas ("creme vaginal", "gotas nasais"); 2) a forma é o PRIMEIRO substantivo ("gel de cafeína" é gel).
  // Devolve as vias aceitas; [] = texto contraditório ("creme oral"); null = forma desconhecida.
  var PALAVRAS_VIA = [["vaginal", /vagina/], ["nasal", /nasa(l|is)\b/], ["transdermica", /transderm|pentravan|\bplo\b/], ["sublingual", /subling/], ["oftalmica", /oftalm|\bolhos?\b/], ["otologica", /otolog|auricular|ouvido/],
    ["retal", /\bretal\b|supositorio/], ["injetavel", /injet/], ["topica", /\btopic[ao]s?\b|externo|oclusiv|corporal|facial/], ["oral", /\borais?\b|\boral\b|comestivel|mastigavel|bebivel|efervescente|orodisp/]];
  var SUBST = [["oral", /\b(capsulas?|softgels?|comprimidos?|gomas?|gummy|gummies|gominhas?|pirulitos?|chocolates?|cafe|saches?|xaropes?|shots?|flaconetes?|shakes?|balas?|pastilhas?|drageas?|stick pack|sticks? (em|de) po)\b/, ["oral"], ["oral", "vaginal"]],
    ["po", /\bpo\b/, ["oral"], ["oral", "topica", "nasal", "vaginal"]], ["liq", /\b(solucao|suspensao|tintura|ampolas?)\b/, ["oral", "sublingual"], null], ["gotas", /\bgotas?\b/, ["oral", "sublingual"], null],
    ["filme", /\b(filme|strip|lamina)s?\b/, ["oral", "sublingual"], null], ["spray", /\bspray\b/, ["topica", "nasal", "sublingual"], null], ["oleo", /\boleo\b/, ["oral", "topica"], null],
    ["pele", /\b(creme|gel|pomada|locao|serum|shampoo|condicionador|mascara|bruma|roll.?on|gloss|espuma|sabonete|esmalte|batom|balm|stick|unguento|linimento|talco|tonico|pasta)s?\b/, null, ["topica", "transdermica", "vaginal", "nasal", "oftalmica", "otologica", "retal"]],
    ["ovulo", /\bovulos?\b/, ["vaginal"], ["vaginal"]], ["colirio", /\bcolirio\b/, ["oftalmica"], ["oftalmica"]]];
  function viasDaForma(txt) {
    var t = norm(txt); if (!t.trim()) return null;
    if (/orabase|\bdental\b/.test(t)) return ["topica", "oral"];
    if (/intimo/.test(t)) return ["topica", "vaginal"];
    var ex = PALAVRAS_VIA.filter(function (p) { return p[1].test(t); }).map(function (p) { return p[0]; }), s = null, pos = 1e9;
    SUBST.forEach(function (x) { var m = x[1].exec(t); if (m && m.index < pos) { pos = m.index; s = x; } });
    if (/orodisp|spray oral/.test(t) && ex.length === 1) return ["oral", "sublingual"];
    if (ex.length > 1) return [];
    if (ex.length) return s && s[3] && s[3].indexOf(ex[0]) < 0 && !(s[0] === "pele" && /comestivel/.test(t)) && !(s[0] === "oral" && ex[0] === "sublingual" && /comprimido|pastilha/.test(t)) ? [] : ex;
    if (!s) return null;
    if (s[0] === "pele") return /\b(creme|gel)\b/.test(t) ? ["topica", "transdermica"] : ["topica"];
    return s[2];
  }
  function formaServe(id, via) { var g = grupoVia(via), l = viasDoId(id) || []; return (!g || l.indexOf(g) > -1) && !(ehNutri() && !l.some(viaNutri)); }
  // nutricionista (CRN): só uso oral ou sublingual
  function viaNutri(v) { return ["oral", "sublingual"].indexOf(grupoVia(v)) > -1; }
  function conflitoVia(f) {
    var l = viasDaForma(f.forma), g = grupoVia(f.via), nome = GRUPO_NOME[g] || "uso " + f.via;
    if (l && !l.length) return "“" + f.forma + "” mistura vias diferentes. Escreva só a forma farmacêutica de " + nome + ".";
    if (!l || !g || l.indexOf(g) > -1) return "";
    return "“" + f.forma + "” não combina com " + nome + ". Escolha uma forma farmacêutica de " + nome + ".";
  }
  // posologia que contradiz a via ("tomar" um gel, "aplicar na pele" uma cápsula)
  function conflitoPos(txt, via) {
    var g = grupoVia(via), t = norm(txt).replace(/\b(nao|evitar|sem)\s+(ingerir|engolir|mastigar|aplicar|tomar|beber|passar)\b/g, " ").replace(/\b(tomar|tome|do|o)\s+((o|um)\s+)?(banho|sol)\b/g, " "); if (!t.trim() || !g) return "";
    var boca = g === "oral" || g === "sublingual";
    var engole = /\b(ingerir|ingira|engolir|engula|mastigar|mastigue|beber|beba|tomar|tome|via oral|uso oral|vo)\b|\b(1|uma?|\d+)\s+(capsulas?|comprimidos?|gomas?|saches?)\b/.test(t) && !(g === "vaginal" && !/\b(ingerir|ingira|engolir|engula|mastigar|mastigue|beber|beba|tomar|tome|via oral|uso oral|vo)\b/.test(t));
    var fora = /area afetada|couro cabeludo|\bna pele\b|\bno rosto\b|massage|enxag|uso externo|(uso|via) topic|vagina|narina|(via|uso) nasal|\bpingar\b.*(olho|ouvido)|gotas? (em|no)s? (cada |os? )?(olho|ouvido)/.test(t) || (g === "oral" && /\b(aplicar|aplique|passar|passe)\b/.test(t) && !/lingua|na boca|gengiva/.test(t));
    if (!boca && engole) return "A posologia manda ingerir, mas a fórmula é de " + (GRUPO_NOME[g] || "uso " + via) + ". Corrija a posologia.";
    if (boca && fora) return "A posologia manda aplicar fora da boca, mas a fórmula é de " + GRUPO_NOME[g] + ". Corrija a posologia.";
    return "";
  }
  // quantidade e veículo também têm de combinar ("30 cápsulas" de um creme; base de creme numa cápsula)
  function conflitoQtd(f) {
    var g = grupoVia(f.via), t = norm((f.quantidade || "") + " | " + (f.componentes || []).filter(function (c) { return isBase(c.ativo); }).map(function (c) { return c.ativo + " " + c.dose; }).join(" | ")), boca = g === "oral" || g === "sublingual";
    if (!g) return "";
    if (!boca && /\b(comprimidos?|gomas?|pirulitos?)\b/.test(t) || (!boca && g !== "vaginal" && /\bcapsulas?\b/.test(t))) return "A quantidade ou a base fala em forma de uso oral, mas a fórmula é de " + (GRUPO_NOME[g] || "uso " + f.via) + ".";
    if (boca && /\b(creme|pomada|locao|shampoo|lanette|serum)\b/.test(t)) return "A quantidade ou a base fala em forma de uso na pele, mas a fórmula é de " + GRUPO_NOME[g] + ".";
    return "";
  }

  /* ---------- posologias rápidas ---------- */
  var POS_PADRAO = {
    oral: ["Tomar 1 dose ao dia.", "Tomar 1 dose 2 vezes ao dia.", "Tomar 1 dose pela manhã, em jejum.", "Tomar 1 dose à noite, antes de dormir.", "Tomar 1 dose após as refeições."],
    topica: ["Aplicar na área afetada 1 vez ao dia, à noite.", "Aplicar na área afetada 2 vezes ao dia.", "Aplicar no couro cabeludo 1 vez ao dia.", "Aplicar pela manhã, antes do protetor solar."],
    "": ["Usar 1 vez ao dia.", "Usar 2 vezes ao dia."]
  };
  function posSugestoes(f) {
    var base = POS_PADRAO[grupoVia(f.via)] || POS_PADRAO[""], serve = function (p) { return !conflitoPos(p, f.via); }, minhas = lsU(LS_POS, []);
    return { minhas: minhas.filter(serve), base: base.filter(function (p) { return minhas.indexOf(p) < 0 && serve(p); }) };
  }

  /* ---------- modal genérico ---------- */
  // o resto da tela fica inerte enquanto o pop-up está aberto; ao fechar, o foco volta para onde estava
  function prende(d) {
    var antes = document.activeElement; S.root.inert = true;
    d.addEventListener("mousedown", function (e) { d.fora = e.target === d; });
    return function () { if (document.querySelector(".afp-modal")) return; S.root.inert = false; document.body.classList.remove("afp-lock"); if (antes && antes.isConnected) antes.focus({ preventScroll: true }); };
  }
  function noTopo(d) { var l = document.querySelectorAll(".afp-modal"); return l[l.length - 1] === d; }
  // formulário: fechar com algo digitado pergunta antes
  function guarda(d) {
    function v() { return [].map.call(d.querySelectorAll("input:not([type=file]),select,textarea"), function (i) { return i.type === "checkbox" ? i.checked : i.value; }).join("\u0001"); }
    var antes = v(); d.mudou = function () { return v() !== antes; };
  }
  function modal(titulo, corpo, rodape, largura) {
    var d = document.createElement("div"); d.className = "afp-modal";
    d.innerHTML = '<div class="afp-dlg" role="dialog" aria-modal="true" aria-label="' + esc(titulo) + '"' + (largura ? ' style="width:min(' + largura + 'px,100%)"' : "") + ">" +
      '<header class="afp-dlg-h"><div><h3 class="afp-dlg-t">' + esc(titulo) + '</h3></div><button class="afp-icbtn" data-close aria-label="Fechar">' + ic("x") + "</button></header>" +
      '<div class="afp-dlg-b">' + corpo + "</div>" + (rodape ? '<footer class="afp-dlg-f">' + rodape + "</footer>" : "") + "</div>";
    document.body.appendChild(d); document.body.classList.add("afp-lock");
    function tenta() { if (!d.mudou || !d.mudou() || confirm(SEM_SALVAR)) d.fechar(); }
    function k(e) { if (e.key === "Escape" && noTopo(d)) tenta(); }
    var solta = prende(d); d.fechar = function () { d.remove(); solta(); document.removeEventListener("keydown", k); };
    d.addEventListener("keydown", function (e) { var b = d.querySelector("[data-ok]"); if (e.key === "Enter" && b && e.target.matches("input:not([type=file])")) { e.preventDefault(); b.click(); } });
    document.addEventListener("keydown", k);
    d.addEventListener("click", function (e) { if ((e.target === d && d.fora) || e.target.closest("[data-close]")) tenta(); });
    return d;
  }
  function campo(id, rotulo, val, extra) { return '<label class="afp-full"><span>' + rotulo + '</span><input class="afp-in" id="' + id + '" value="' + esc(val || "") + '" ' + (extra || "") + "></label>"; }

  /* ---------- meu perfil: editável como numa rede social ---------- */
  // Na hora: foto, capa de dados, bio, especialidade, contato, consultório, logo. Nome e registro identificam quem
  // prescreve: a troca vale na hora e, se mudar o registro, o painel admin é avisado.
  function semTitulo(n) { return (n || "").replace(/^\s*dra?\.?\s+/i, "").trim(); }
  function esquece() { try { localStorage.removeItem(LS_DADOS + ":" + norm(S.access.email || "")); } catch (_) {} }
  function fotoOk(u) { return /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(u || "") ? u : ""; }
  function rosto() { return fotoOk(S.perfil.foto) ? '<img alt="" src="' + S.perfil.foto + '">' : esc(iniciais(S.cfg.exibe)); }
  function pintarConta() {
    if (!S.bar) return; var q = function (s) { return S.bar.querySelector(s); };
    S.bar.querySelectorAll(".afp-eu").forEach(function (e) { e.innerHTML = rosto(); });
    q('[data-pop="conta"]').setAttribute("aria-label", "Sua conta: " + S.cfg.exibe);
    q("[data-pn]").textContent = S.cfg.exibe; q("[data-pr]").textContent = [S.cfg.registro, S.cfg.especialidade].filter(Boolean).join(" · ");
  }
  function mudaPerfil(novo) { aplicarPerfil(Object.assign({}, S.perfil, novo)); esquece(); }
  function erroApi(r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; throw j; }); }
  function salvaPerfil(dados) { return enviar(dados).then(function (r) { return r.ok ? r.json() : erroApi(r); }); }
  function linkSite(u) { return /^https?:\/\/[^\s"'<>]+$/i.test(u || "") ? u : ""; }

  function viewPerfil(v) {
    var p = S.perfil, c = S.cfg;
    var falta = [["foto", !fotoOk(p.foto), "Colocar uma foto"], ["edita", !p.bio, "Escrever uma apresentação"], ["edita", !p.rqe && !ehNutri(), "Informar o RQE"], ["edita", !p.instagram && !p.site, "Incluir site ou Instagram"], ["logo", !c.logo, "Enviar o logo da receita"]].filter(function (x) { return x[1]; });
    var pct = Math.round((1 - falta.length / (ehNutri() ? 4 : 5)) * 100);
    function kv(r, val) { return '<div class="afp-kv"><span>' + r + "</span><b>" + (esc(val) || "<i>não informado</i>") + "</b></div>"; }
    function cx(t, corpo, acao, rot) { return '<section class="afp-panel"><header class="afp-pf-h"><h3>' + t + "</h3>" + (acao ? '<button type="button" class="afp-ghost" data-pf="' + acao + '">' + ic(acao === "senha" ? "escudo" : "editar", 16) + " " + (rot || "Editar") + "</button>" : "") + "</header>" + corpo + "</section>"; }
    var redes = (p.instagram ? '<a href="https://instagram.com/' + encodeURIComponent(p.instagram) + '" target="_blank" rel="noopener">@' + esc(p.instagram) + "</a>" : "") + (linkSite(p.site) ? '<a href="' + esc(p.site) + '" target="_blank" rel="noopener">' + ic("site", 16) + esc(p.site.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")) + "</a>" : "") +
      ([p.cidadeConsultorio || p.cidade, p.ufEndereco || p.uf].filter(Boolean).length ? "<span>" + ic("loja", 16) + esc([p.cidadeConsultorio || p.cidade, p.ufEndereco || p.uf].filter(Boolean).join("/")) + "</span>" : "");
    v.innerHTML = '<section class="afp-pf"><div class="afp-pf-capa" aria-hidden="true"></div><div class="afp-pf-topo">' +
      '<button type="button" class="afp-pf-foto" data-pf="foto" aria-label="' + (fotoOk(p.foto) ? "Trocar" : "Colocar") + ' foto de perfil"><span class="afp-eu">' + rosto() + "</span><i>" + ic("camera", 20) + "</i></button>" +
      '<div class="afp-pf-id"><h2>' + esc(c.exibe) + '</h2><p class="afp-pf-reg"><span class="afp-pf-ok">' + ic("ok", 14) + (p.registroNovo ? "Registro atualizado" : "Registro validado") + "</span>" + esc([c.registro, c.especialidade, p.rqe ? "RQE " + p.rqe : ""].filter(Boolean).join(" · ")) + "</p></div>" +
      '<button type="button" class="afp-btn" data-pf="edita">' + ic("editar", 18) + " Editar perfil</button></div>" +
      '<p class="afp-pf-bio">' + (p.bio ? esc(p.bio) : "<i>Conte em poucas linhas como você atende.</i>") + "</p>" + (redes ? '<div class="afp-pf-redes">' + redes + "</div>" : "") +
      (falta.length ? '<div class="afp-pf-falta"><div><b>Perfil ' + pct + '% completo</b><span class="afp-pf-bar"><i style="width:' + pct + '%"></i></span></div>' + falta.slice(0, 3).map(function (x) { return '<button type="button" class="afp-chip" data-pf="' + x[0] + '">' + ic("mais", 15) + x[2] + "</button>"; }).join("") + "</div>" : "") + "</section>" +
      '<div class="afp-pf-g">' +
      cx("Nome e registro", kv("Nome na receita", c.nome) + kv("Registro", c.registro), "registro") +
      cx("Consultório", kv("Endereço", [[p.endereco, p.numero, p.complemento].filter(Boolean).join(", "), p.bairro].filter(Boolean).join(" — ")) + kv("Região", [p.cidadeConsultorio || p.cidade, p.ufEndereco || p.uf].filter(Boolean).join("/") + (p.cep ? " · CEP " + p.cep : "")) + kv("Contato na receita", [p.telConsultorio || p.telefone, p.emailReceita || p.email].filter(Boolean).join(" · ")), "cons") +
      cx("Logo da receita", '<div class="afp-pf-logo">' + (c.logo ? '<img alt="Seu logo" src="' + c.logo + '">' : ic("upload", 26)) + "<small>Sai no canto superior direito da receita.</small></div>" + '<button type="button" class="afp-link" data-pf="modelo">Ver como a receita sai</button>', "logo", c.logo ? "Trocar" : "Enviar") +
      cx("Acesso", kv("E-mail de acesso", p.email) + kv("Celular", p.telefone), "senha", "Trocar senha") + "</div>";
    var ac = { edita: editarPerfil, foto: escolherFoto, registro: editarRegistro, cons: function () { viewConsultorio(true); scrollTo(0, 0); }, logo: escolherLogo, modelo: function () { irPara("receituario"); }, senha: trocarSenha };
    v.querySelectorAll("[data-pf]").forEach(function (b) { b.addEventListener("click", function () { ac[b.getAttribute("data-pf")](); }); });
  }
  function escolherArquivo(tipos, usa) { var i = document.createElement("input"); i.type = "file"; i.accept = tipos; i.addEventListener("change", function () { if (i.files[0]) usa(i.files[0]); }); i.click(); }
  function escolherLogo() {
    escolherArquivo("image/*", function (f) { lerLogo(f).then(function (url) { return guardaLogo(url); }).then(function () { render(); }).catch(function (e) { toast(typeof e === "string" ? e : "Não foi possível abrir essa imagem"); }); });
  }
  // o logo vale na hora neste navegador e vai para a conta, para aparecer em qualquer aparelho
  function guardaLogo(url) {
    S.cfg.logo = url; lsUSet(LS_CFG, { logo: url });
    return salvaPerfil({ logo: url }).then(function () { mudaPerfil({ logo: url }); toast(url ? "Logo atualizado" : "Logo removido"); }, function () { toast("Logo salvo só neste navegador"); });
  }
  function trocarSenha() {
    var a = window.firebase && firebase.auth && firebase.auth(), m = S.perfil.email;
    if (!a || !m || !confirm("Enviar para " + m + " um link para criar uma nova senha?")) return;
    fetch("/api/prescritor-cadastro?senha=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: m }) })
      .then(function (r) { if (r.status === 429) throw 429; if (!r.ok) throw 0; }).catch(function (e) { if (e === 429) throw e; return a.sendPasswordResetEmail(m); })
      .then(function () { toast("Link enviado para " + m); }).catch(function (e) { toast(e === 429 ? "Muitas tentativas. Espere alguns minutos." : "Não foi possível enviar agora"); });
  }
  function editarPerfil() {
    var p = S.perfil;
    var d = modal("Editar perfil", '<div class="afp-pf-ed"><span class="afp-eu">' + rosto() + '</span><div><button type="button" class="afp-ghost" data-ft>' + ic("camera", 16) + " Trocar foto</button>" + (fotoOk(p.foto) ? '<button type="button" class="afp-link" data-ftx>Remover foto</button>' : "") + "</div></div>" +
      '<div class="afp-pf-2"><label class="afp-full"><span>Tratamento</span><select class="afp-in" id="pf-tratamento">' + ["", "Dr.", "Dra."].map(function (t) { return '<option value="' + t + '"' + (t === (p.tratamento || "") ? " selected" : "") + ">" + (t || "Sem tratamento") + "</option>"; }).join("") + "</select></label>" + campo("pf-nomeExibicao", "Como quer ser chamado", p.nomeExibicao, 'maxlength="80" placeholder="' + esc(semTitulo(p.nome)) + '"') + "</div>" +
      '<label class="afp-full"><span>Apresentação</span><textarea class="afp-in" id="pf-bio" rows="3" maxlength="280" placeholder="Ex.: dermatologia clínica, com foco em acne e melasma.">' + esc(p.bio || "") + '</textarea><small class="afp-pf-n"></small></label>' +
      '<div class="afp-pf-2">' + campo("pf-especialidade", "Especialidade", p.especialidade, 'maxlength="120"') + (ehNutri() ? "" : campo("pf-rqe", "RQE", p.rqe, 'maxlength="20" placeholder="Registro de especialista"')) + "</div>" +
      '<div class="afp-pf-2">' + campo("pf-telefone", "Celular", telFmt(p.telefone), 'type="tel" maxlength="40"') + campo("pf-instagram", "Instagram", p.instagram ? "@" + p.instagram : "", 'maxlength="60" placeholder="@seuperfil"') + "</div>" + campo("pf-site", "Site", p.site, 'maxlength="200" inputmode="url" placeholder="https://"') +
      '<p class="afp-msg" id="pf-msg" role="alert"></p>', '<button type="button" class="afp-ghost" data-close>Cancelar</button><button type="button" class="afp-btn" data-ok>Salvar</button>', 620);
    guarda(d); var g = function (k) { return d.querySelector("#pf-" + k); }, bio = g("bio"), conta = d.querySelector(".afp-pf-n");
    function n() { conta.textContent = bio.value.length + "/280"; } n(); bio.addEventListener("input", n);
    d.addEventListener("input", function (e) { e.target.classList.remove("afp-bad"); });
    d.querySelector("[data-ft]").addEventListener("click", function () { escolherFoto(d.querySelector(".afp-eu")); });
    var rx = d.querySelector("[data-ftx]"); if (rx) rx.addEventListener("click", function () { salvaPerfil({ foto: "" }).then(function () { mudaPerfil({ foto: "" }); d.querySelector(".afp-eu").innerHTML = rosto(); rx.remove(); render(); toast("Foto removida"); }).catch(function () { toast("Não foi possível remover agora"); }); });
    function erro(k, t) { var m = g("msg"); m.className = "afp-msg on"; m.textContent = t; if (k && g(k)) { g(k).classList.add("afp-bad"); g(k).focus(); } }
    d.querySelector("[data-ok]").addEventListener("click", function () {
      var o = {}, b = this; ["tratamento", "nomeExibicao", "bio", "especialidade", "rqe", "telefone", "instagram", "site"].forEach(function (k) { if (g(k)) o[k] = g(k).value.trim(); });
      o.instagram = o.instagram.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[\/?].*$/, "");
      if (o.site && !/^https?:\/\//i.test(o.site)) o.site = "https://" + o.site;
      if (!o.especialidade) return erro("especialidade", "Informe a especialidade.");
      if (o.telefone && soDig(o.telefone).length < 10) return erro("telefone", "Confira o celular, com DDD.");
      if (o.instagram && !/^[A-Za-z0-9._]{1,30}$/.test(o.instagram)) return erro("instagram", "Confira o nome do Instagram.");
      if (o.site && !/^https?:\/\/[^\s"'<>.]+\.[^\s"'<>]+$/i.test(o.site)) return erro("site", "Confira o endereço do site.");
      b.disabled = true;
      salvaPerfil({ perfil: o }).then(function (r) { mudaPerfil(r.perfil || o); d.fechar(); render(); toast("Perfil atualizado"); }).catch(function (e) { b.disabled = false; erro(e && e.campo, e && e.campo ? "Confira o campo destacado." : "Não foi possível salvar agora. Tente de novo."); });
    });
  }
  function editarRegistro() {
    var p = S.perfil, CONS = [["CRM", "CRM – Médico"], ["CRO", "CRO – Dentista"], ["CRMV", "CRMV – Veterinário"], ["CRN", "CRN – Nutricionista"], ["CRF", "CRF – Farmacêutico"], ["CRBM", "CRBM – Biomédico"], ["COREN", "COREN – Enfermeiro"], ["CREFITO", "CREFITO – Fisioterapeuta"], ["Outro", "Outro"]];
    var sel = document.getElementById("pa-conselho"); if (sel) CONS = [].slice.call(sel.options).filter(function (o) { return o.value; }).map(function (o) { return [o.value, o.textContent]; });
    var d = modal("Nome e registro", '<p class="afp-hint">' + ic("escudo", 16) + "Estes dados identificam quem prescreve e saem na receita assim que você salva. Mudança de registro é avisada à nossa equipe.</p>" + campo("rg-nome", "Nome completo", semTitulo(p.nome), 'maxlength="120" autocomplete="name"') +
      '<div class="afp-pf-3"><label class="afp-full"><span>Conselho</span><select class="afp-in" id="rg-conselho">' + CONS.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === p.conselho ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</select></label>" + campo("rg-num", "Nº do registro", p.registroNumero, 'maxlength="20"') +
      '<label class="afp-full"><span>UF</span><select class="afp-in" id="rg-uf">' + UFS.map(function (u) { return "<option" + (u === p.uf ? " selected" : "") + ">" + u + "</option>"; }).join("") + '</select></label></div><p class="afp-msg" id="rg-msg" role="alert"></p>',
      '<button type="button" class="afp-ghost" data-close>Cancelar</button><button type="button" class="afp-btn" data-ok>Salvar</button>', 600);
    guarda(d); var g = function (k) { return d.querySelector("#rg-" + k); };
    d.querySelector("[data-ok]").addEventListener("click", function () {
      var b = this, m = g("msg"), o = { nome: g("nome").value.trim(), conselho: g("conselho").value, conselhoNumero: g("num").value.trim(), uf: g("uf").value };
      function erro(t) { m.className = "afp-msg on"; m.textContent = t; b.disabled = false; }
      if (o.nome.split(/\s+/).length < 2) return erro("Informe o nome completo."); if (!/\d/.test(o.conselhoNumero)) return erro("Informe o número do registro.");
      if (o.nome === semTitulo(p.nome)) o.nome = p.nome;   // nome não mudou: o "Dra." que veio do cadastro continua
      b.disabled = true;
      salvaPerfil({ registro: o }).then(function (r) { var n = r.registro || o; mudaPerfil({ nome: n.nome, conselho: n.conselho, registroNumero: n.conselhoNumero, uf: n.uf, registroNovo: !!r.registroNovo }); d.fechar(); render(); toast("Nome e registro atualizados"); }).catch(function (e) { erro(e && e.error === "igual" ? "Os dados são os mesmos de hoje." : e && e.error === "sem-cadastro" ? "Esta conta é da equipe e não tem cadastro de prescritor." : e && e.status === 400 ? "Confira os dados informados." : "Não foi possível enviar agora. Tente de novo."); });
    });
  }
  // foto: enquadra num círculo (arrasta e aproxima) e sai em 320 px
  function escolherFoto(alvo) {
    escolherArquivo("image/*", function (f) {
      if (!/^image\//.test(f.type)) return toast("Escolha um arquivo de imagem"); if (f.size > 15 * 1024 * 1024) return toast("Imagem muito grande (máx. 15 MB)");
      var url = URL.createObjectURL(f), img = new Image(); img.onerror = function () { URL.revokeObjectURL(url); toast("Não foi possível abrir essa imagem"); };
      img.onload = function () {
        var T = 280, d = modal("Ajustar foto", '<div class="afp-corte"><canvas width="560" height="560" tabindex="0" aria-label="Arraste para enquadrar a foto"></canvas></div><label class="afp-zoomf"><span>Zoom</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom da foto"></label>', '<button type="button" class="afp-ghost" data-close>Cancelar</button><button type="button" class="afp-btn" data-ok>Usar esta foto</button>', 420);
        var cv = d.querySelector("canvas"), z = d.querySelector("[type=range]"), base = T / Math.min(img.naturalWidth, img.naturalHeight), x = 0, y = 0, pega = null;
        function pinta(ctx, lado) { var k = lado / T, e = base * +z.value, w = img.naturalWidth * e, h = img.naturalHeight * e, mx = (w - T) / 2, my = (h - T) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lado, lado); ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, ((T - w) / 2 + x) * k, ((T - h) / 2 + y) * k, w * k, h * k); }
        function ver() { pinta(cv.getContext("2d"), 560); } ver(); z.addEventListener("input", ver);
        cv.addEventListener("pointerdown", function (e) { pega = [e.clientX - x, e.clientY - y]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener("pointerup", function () { pega = null; });
        cv.addEventListener("pointermove", function (e) { if (pega) { x = e.clientX - pega[0]; y = e.clientY - pega[1]; ver(); } });
        cv.addEventListener("wheel", function (e) { e.preventDefault(); z.value = +z.value - e.deltaY / 600; ver(); }, { passive: false });
        cv.addEventListener("keydown", function (e) { var m = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (m) { e.preventDefault(); x += m[0]; y += m[1]; ver(); } });
        d.querySelector("[data-ok]").addEventListener("click", function () {
          var b = this, s = document.createElement("canvas"), q = .86, u; s.width = s.height = 320; pinta(s.getContext("2d"), 320);
          do { u = s.toDataURL("image/jpeg", q); q -= .1; } while (u.length > 100000 && q > .3);
          b.disabled = true; salvaPerfil({ foto: u }).then(function () { mudaPerfil({ foto: u }); URL.revokeObjectURL(url); d.fechar(); if (alvo && alvo.isConnected) alvo.innerHTML = rosto(); render(); toast("Foto atualizada"); }).catch(function () { b.disabled = false; toast("Não foi possível salvar a foto agora"); });
        });
      };
      img.src = url;
    });
  }

  /* ---------- pacientes ---------- */
  function formPaciente(p, depois) {
    var novo = !p || !pacientes().some(function (x) { return x.id === p.id; }); p = p || { id: novoId(), nome: "", cpf: "", nascimento: "", telefone: "", email: "", obs: "", historico: [] };
    var d = modal(novo ? "Novo paciente" : "Editar paciente",
      campo("pc-nome", "Nome completo *", p.nome, 'autocomplete="off"') +
      '<div class="afp-two">' + campo("pc-cpf", "CPF", cpfFmt(p.cpf), 'inputmode="numeric" placeholder="000.000.000-00"') + campo("pc-nasc", "Data de nascimento", p.nascimento, 'type="date" min="1900-01-01" max="' + new Date().toISOString().slice(0, 10) + '"') + "</div>" +
      '<div class="afp-two">' + campo("pc-tel", "Telefone / WhatsApp", telFmt(p.telefone), 'type="tel" placeholder="(11) 90000-0000"') + campo("pc-mail", "E-mail", p.email, 'type="email" placeholder="paciente@email.com"') + "</div>" +
      '<label class="afp-full"><span>Observações</span><textarea class="afp-in" id="pc-obs" rows="2" placeholder="Alergias, restrições…">' + esc(p.obs) + "</textarea></label>" +
      '<p class="afp-hint">' + ic("escudo", 14) + "Nome, CPF, nascimento, telefone e e-mail ficam guardados na sua conta. Observações e histórico de receitas ficam só neste navegador e são apagados ao sair. Ao enviar a receita por e-mail, o PDF passa pelo nosso servidor até o destinatário; não fica guardado.</p>" +
      '<p class="afp-msg" id="pc-msg"></p>',
      (novo ? "<span></span>" : '<button class="afp-link afp-del" data-del>' + ic("lixo", 16) + " Excluir</button>") +
      '<div class="afp-dlg-fa"><button class="afp-ghost" data-close>Cancelar</button><button class="afp-btn" data-ok>' + ic("ok", 18) + " Salvar paciente</button></div>");
    var g = function (id) { return d.querySelector("#" + id); };
    g("pc-cpf").addEventListener("input", function () { mascara(this, cpfFmt); });
    d.addEventListener("input", function (e) { e.target.classList && e.target.classList.remove("afp-bad"); });
    d.querySelector("[data-ok]").addEventListener("click", function () {
      var v = { nome: g("pc-nome").value.trim(), cpf: soDig(g("pc-cpf").value), nascimento: g("pc-nasc").value, telefone: soDig(g("pc-tel").value).replace(/^55(?=\d{10,11}$)/, ""), email: g("pc-mail").value.trim(), obs: g("pc-obs").value.trim() };
      var telRaw = g("pc-tel").value, hojeISO = new Date().toISOString().slice(0, 10);
      var dup = v.cpf && pacientes().some(function (x) { return x.id !== p.id && x.cpf === v.cpf; });
      var regras = [["pc-nome", v.nome.length >= 3, "Informe o nome do paciente."], ["pc-cpf", !v.cpf || cpfOk(v.cpf), "CPF inválido."], ["pc-cpf", !dup, "Já existe um paciente com este CPF."],
        ["pc-tel", !/[A-Za-zÀ-ÿ]/.test(telRaw), "Telefone aceita só números."], ["pc-tel", !v.telefone || v.telefone.length >= 10, "Telefone incompleto (com DDD)."], ["pc-tel", v.telefone.length <= 11, "Telefone com números a mais."], ["pc-nasc", !v.nascimento || (v.nascimento >= "1900-01-01" && v.nascimento <= hojeISO), "Data de nascimento inválida."], ["pc-mail", !v.email || emailOk(v.email), "E-mail inválido (sem acento nem espaço)."]];
      var ruim = regras.filter(function (r) { return !r[1]; });
      ruim.forEach(function (r) { g(r[0]).classList.add("afp-bad"); });
      if (ruim.length) { var m = g("pc-msg"); m.className = "afp-msg on"; m.textContent = ruim.map(function (r) { return r[2]; }).join(" "); return; }
      var l = relePac(), i = l.map(function (x) { return x.id; }).indexOf(p.id);
      if (i > -1) p = Object.assign(l[i], v); else l.unshift(Object.assign(p, v));
      if (S.pacId === p.id && S.paciente !== p.nome) { S.paciente = p.nome; saveRx(); }
      var salvo = salvarPac(); d.fechar(); if (salvo) toast(novo ? "Paciente cadastrado" : "Paciente atualizado");
      if (depois) depois(p); else render();
    });
    var del = d.querySelector("[data-del]"); if (del) del.addEventListener("click", function () {
      if (!confirm("Excluir " + p.nome + " e o histórico de receitas dele?")) return;
      S.pac = relePac().filter(function (x) { return x.id !== p.id; }); if (S.pacId === p.id) { S.pacId = null; S.paciente = ""; saveRx(); }
      salvarPac(); d.fechar(); render(); toast("Paciente excluído");
    });
    guarda(d); g("pc-nome").focus();
  }
  function viewPacientes(v) {
    var q = norm(S.qPac || "").split(/\s+/).filter(Boolean), qd = soDig(S.qPac), l = pacientes().filter(function (p) {
      var x = norm([p.nome, p.email].join(" ")); return !q.length || q.every(function (w) { return x.indexOf(w) > -1; }) || (qd.length > 2 && !/[a-z@]/.test(q.join("")) && (soDig(p.cpf).indexOf(qd) > -1 || soDig(p.telefone).indexOf(qd) > -1)); })
      .sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    // Filtro por inicial: só as letras que existem ficam ativas; a lista sai em blocos de 30 para não virar rolagem sem fim.
    var inicial = function (p) { var c = norm(p.nome).charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; }, tem = {};
    l.forEach(function (p) { tem[inicial(p)] = (tem[inicial(p)] || 0) + 1; });
    if (S.pacLetra && !tem[S.pacLetra]) S.pacLetra = "";
    var chave = (S.qPac || "") + "|" + (S.pacLetra || "");
    if (S.pacChave !== chave) { S.pacChave = chave; S.pacN = 30; }
    if (S.pacLetra) l = l.filter(function (p) { return inicial(p) === S.pacLetra; });
    var achados = l.length, resto = Math.max(0, achados - S.pacN); l = l.slice(0, S.pacN);
    var az = pacientes().length > 5 ? '<div class="afp-az" role="group" aria-label="Filtrar pacientes pela primeira letra do nome">' +
      '<button type="button" class="afp-az-b afp-az-t" data-az="" aria-pressed="' + (!S.pacLetra) + '">Todos</button>' +
      ("ABCDEFGHIJKLMNOPQRSTUVWXYZ" + (tem["#"] ? "#" : "")).split("").map(function (c) {
        return '<button type="button" class="afp-az-b" data-az="' + c + '" aria-pressed="' + (S.pacLetra === c) + '"' + (tem[c] ? ' title="' + tem[c] + " paciente" + (tem[c] === 1 ? "" : "s") + '"' : " disabled") + ">" + c + "</button>";
      }).join("") + "</div>" : "";
    v.innerHTML = head("Meus *pacientes*", "Cadastro básico e o histórico das receitas de cada paciente.",
        '<div class="afp-hbts"><button class="afp-ghost" data-imp>' + ic("upload", 16) + ' Importar planilha</button><button class="afp-btn" data-novo>' + ic("mais", 18) + " Novo paciente</button></div>") +
      az +
      (pacientes().length ? '<p class="afp-count"><span><b>' + achados + "</b> paciente" + (achados === 1 ? "" : "s") +
        (S.pacLetra ? " com a letra <b>" + esc(S.pacLetra === "#" ? "outros" : S.pacLetra) + "</b>" : "") + (S.qPac ? " na busca" : "") +
        (achados < pacientes().length ? " de " + pacientes().length : "") +
        (S.qPac ? "" : ' · <span class="afp-count-d">para achar pelo nome, CPF ou telefone, use a busca no topo</span>') + "</span></p>" : "") +
      (l.length ? '<div class="afp-plist">' + l.map(function (p) {
        var h = p.historico || [], aberto = S.pacOpen === p.id;
        return '<article class="afp-pcard' + (aberto ? " on" : "") + '"><div class="afp-pcard-h"><span class="afp-av">' + esc(p.nome.split(" ").filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("")) + "</span>" +
          '<div class="afp-pcard-id"><b>' + esc(p.nome) + "</b><small>" + esc([p.cpf ? "CPF " + cpfFmt(p.cpf) : "", p.nascimento ? "Nasc. " + dataBR(p.nascimento) : ""].filter(Boolean).join(" · ") || "Sem CPF") + "</small>" +
          "<small>" + esc([telFmt(p.telefone), p.email].filter(Boolean).join(" · ")) + "</small></div>" +
          '<div class="afp-pcard-a"><button class="afp-ghost" data-hist="' + p.id + '">' + ic("laminas", 16) + " Histórico (" + h.length + ")</button>" +
          '<button class="afp-icbtn" data-edp="' + p.id + '" aria-label="Editar paciente">' + ic("editar", 17) + "</button>" +
          '<button class="afp-btn" data-rxp="' + p.id + '">' + ic("prescrever", 16) + " Prescrever</button></div></div>" +
          (aberto ? '<div class="afp-hist">' + (h.length ? h.map(function (r, i) {
            return '<div class="afp-hist-it"><div><b>' + esc(dataBR(r.data)) + "</b><small>" + esc((r.itens || []).map(function (f) { return f.nome; }).join(" · ")) + "</small>" +
              (r.envios && r.envios.length ? '<small class="afp-env">' + esc(r.envios.join(" · ")) + "</small>" : "") + "</div>" +
              '<button class="afp-ghost" data-rep="' + p.id + ":" + i + '">' + ic("mais", 16) + " Repetir receita</button></div>";
          }).join("") : '<p class="afp-hint">Nenhuma receita emitida para este paciente ainda. Ao imprimir ou enviar uma receita, ela entra aqui.</p>') + "</div>" : "") + "</article>";
      }).join("") + "</div>" + (resto ? '<button type="button" class="afp-ghost afp-mais-pac" data-maispac>Mostrar mais ' + Math.min(30, resto) + " de " + resto + " restantes</button>" : "")
        : '<div class="afp-emptybox">' + ic("receituario", 34) + "<b>" + (pacientes().length ? "Nenhum paciente com essa busca" : "Nenhum paciente cadastrado") + "</b>" +
          "<p>Cadastre com nome, CPF, telefone e e-mail, ou importe a planilha do sistema da sua clínica (CSV ou Excel).</p></div>") +
      '<p class="afp-hint">' + ic("escudo", 14) + "O cadastro dos pacientes fica guardado na sua conta e abre em qualquer aparelho. Observações e histórico de receitas ficam só neste navegador e são apagados ao sair.</p>";
    v.querySelectorAll("[data-novo]").forEach(function (b) { b.addEventListener("click", function () { formPaciente(null); }); });
    v.querySelector("[data-imp]").addEventListener("click", importarPlanilha);
    v.querySelectorAll("[data-az]").forEach(function (b) { b.addEventListener("click", function () { S.pacLetra = b.getAttribute("data-az"); S.pacOpen = null; render(); }); });
    var azOn = v.querySelector('.afp-az-b[aria-pressed="true"]'); if (azOn && S.pacLetra) { var azBox = azOn.parentNode; azBox.scrollLeft = azOn.offsetLeft - azBox.offsetLeft - (azBox.clientWidth - azOn.offsetWidth) / 2; }   // a letra escolhida fica à vista
    var mp = v.querySelector("[data-maispac]"); if (mp) mp.addEventListener("click", function () { var y = window.scrollY; S.pacN += 30; render(); window.scrollTo({ top: y, behavior: "instant" }); });
    v.querySelectorAll("[data-edp]").forEach(function (b) { b.addEventListener("click", function () { formPaciente(pacientes().filter(function (x) { return x.id === b.getAttribute("data-edp"); })[0]); }); });
    v.querySelectorAll("[data-hist]").forEach(function (b) { b.addEventListener("click", function () { var id = b.getAttribute("data-hist"); S.pacOpen = S.pacOpen === id ? null : id; render(); }); });
    v.querySelectorAll("[data-rxp]").forEach(function (b) { b.addEventListener("click", function () { S.pacId = b.getAttribute("data-rxp"); S.paciente = (pacAtual() || {}).nome || ""; saveRx(); irPara(S.rx.length ? "prescrever" : "formulas"); if (!S.rx.length) toast("Escolha as fórmulas para " + S.paciente.split(" ")[0]); }); });
    v.querySelectorAll("[data-rep]").forEach(function (b) { b.addEventListener("click", function () {
      var x = b.getAttribute("data-rep").split(":"), p = pacientes().filter(function (y) { return y.id === x[0]; })[0], r = p && p.historico[+x[1]];
      if (!r) return;
      if (S.rx.length && !confirm("A receita atual tem " + S.rx.length + " fórmula(s). Substituir pela receita de " + dataBR(r.data) + "?")) return;
      S.destK = ""; S.rx = JSON.parse(JSON.stringify(r.itens)); S.pacId = p.id; S.paciente = p.nome; saveRx(); irPara("prescrever"); toast("Receita carregada");
    }); });
  }
  // histórico: 1 registro por receita emitida (impressa ou enviada). Mesma receita no mesmo dia só acrescenta o envio.
  function registrarReceita(envio, rec) {
    var p = relePac().filter(function (x) { return x.id === rec.pacId; })[0]; if (!p || !rec.rx.length) return;
    var hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), assin = JSON.stringify(rec.rx);
    p.historico = p.historico || [];
    var r = p.historico.filter(function (x) { return x.data === hoje && JSON.stringify(x.itens) === assin; })[0];
    if (!r) { r = { data: hoje, itens: JSON.parse(assin), envios: [] }; p.historico.unshift(r); if (p.historico.length > 100) p.historico.length = 100; }
    if (envio && r.envios.indexOf(envio) < 0) r.envios.push(envio);
    salvarPac();
  }

  /* ---------- importação de planilha (CSV ou Excel), com de-para de colunas ---------- */
  var CAMPOS_PAC = [["", "Ignorar"], ["nome", "Nome"], ["cpf", "CPF"], ["nascimento", "Nascimento"], ["telefone", "Telefone"], ["email", "E-mail"], ["obs", "Observações"]];
  function adivinhar(h) {
    h = norm(h);
    if (/cpf|documento/.test(h)) return "cpf";
    if (/mail/.test(h)) return "email";
    if (/nasc|aniver|data de nasc|dt_?nasc/.test(h)) return "nascimento";
    if (/fone|celular|whats|tel\b|telefone|contato/.test(h)) return "telefone";
    if (/^nome|paciente|cliente|nome completo/.test(h)) return "nome";
    if (/obs|nota|alerg/.test(h)) return "obs";
    return "";
  }
  function lerCSV(txt, semAspas) {
    txt = txt.replace(/^﻿/, "");
    var l1 = txt.split(/\r?\n/)[0] || "", sep = [";", ",", "\t"].sort(function (a, b) { return l1.split(b).length - l1.split(a).length; })[0];
    var rows = [], row = [], cel = "", q = false;
    for (var i = 0; i < txt.length; i++) {
      var c = txt[i];
      if (q) { if (c === '"') { if (txt[i + 1] === '"') { cel += '"'; i++; } else q = false; } else cel += c; }
      else if (c === '"' && !cel && !semAspas) q = true;   // aspas no meio do texto (12" ou apelido) são só um caractere
      else if (c === sep) { row.push(cel); cel = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && txt[i + 1] === "\n") i++; row.push(cel); rows.push(row); row = []; cel = ""; }
      else cel += c;
    }
    if (q) return lerCSV(txt, true);   // aspas que nunca fecham engoliriam o resto da planilha
    if (cel || row.length) { row.push(cel); rows.push(row); }
    return rows;
  }
  // .xlsx = zip de XML. Leitor mínimo (sem biblioteca): diretório central + inflate nativo do navegador.
  function lerXLSX(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder(), e = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) return Promise.reject("Arquivo Excel inválido.");
    var n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true), arq = {};
    for (var k = 0; k < n; k++) {
      var nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true);
      arq[td.decode(u8.subarray(off + 46, off + 46 + nl))] = { m: dv.getUint16(off + 10, true), csz: dv.getUint32(off + 20, true), lo: dv.getUint32(off + 42, true) };
      off += 46 + nl + el + cl;
    }
    function ler(nome) {
      var f = arq[nome]; if (!f) return Promise.resolve("");
      var s = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true), dado = u8.slice(s, s + f.csz);
      if (f.m === 0) return Promise.resolve(td.decode(dado));
      if (typeof DecompressionStream === "undefined") return Promise.reject("Este navegador não abre Excel. Salve a planilha como CSV e importe de novo.");
      return new Response(new Blob([dado]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    var aba = Object.keys(arq).filter(function (x) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(x); }).sort(function (a, b) { return parseInt(a.replace(/\D/g, "")) - parseInt(b.replace(/\D/g, "")); })[0];
    if (!aba) return Promise.reject("Não achei nenhuma aba na planilha.");
    return Promise.all([ler("xl/sharedStrings.xml"), ler(aba)]).then(function (x) {
      var dp = new DOMParser(), ss = [], xs = x[0] ? dp.parseFromString(x[0], "application/xml") : null;
      if (xs) Array.prototype.forEach.call(xs.getElementsByTagName("si"), function (si) { ss.push(Array.prototype.map.call(si.getElementsByTagName("t"), function (t) { return t.textContent; }).join("")); });
      var doc = dp.parseFromString(x[1], "application/xml"), rows = [];
      Array.prototype.forEach.call(doc.getElementsByTagName("row"), function (r) {
        var linha = [];
        Array.prototype.forEach.call(r.getElementsByTagName("c"), function (c) {
          var ref = (c.getAttribute("r") || "").replace(/\d+/g, ""), col = 0;
          for (var j = 0; j < ref.length; j++) col = col * 26 + ref.charCodeAt(j) - 64;
          var t = c.getAttribute("t"), vv = c.getElementsByTagName("v")[0], val = vv ? vv.textContent : "";
          if (t === "s") val = ss[+val] || "";
          else if (t === "inlineStr") val = Array.prototype.map.call(c.getElementsByTagName("t"), function (z) { return z.textContent; }).join("");
          linha[(col || linha.length + 1) - 1] = val;
        });
        for (var q2 = 0; q2 < linha.length; q2++) if (linha[q2] == null) linha[q2] = "";
        rows.push(linha);
      });
      return rows;
    });
  }
  function dataISO(v) {
    v = String(v || "").trim(); if (!v) return ""; var r = "";
    if (/^\d{5}(\.\d+)?$/.test(v)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 864e5).toISOString().slice(0, 10);   // número de série do Excel
    var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(v);
    if (m) { var a = +m[3]; if (a < 100) a += a > 30 ? 1900 : 2000; r = a + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2); }
    else if (/^\d{4}-\d{2}-\d{2}/.test(v)) r = v.slice(0, 10);
    var d = new Date(r + "T00:00:00Z"); return r && !isNaN(d) && d.toISOString().slice(0, 10) === r ? r : "";   // 45/13/1980 não entra
  }
  function importarPlanilha() {
    var d = modal("Importar pacientes",
      '<p class="afp-ind">Exporte a lista de pacientes do sistema da sua clínica em <b>CSV</b> ou <b>Excel (.xlsx)</b>. Qualquer modelo serve: no próximo passo você diz o que é cada coluna.</p>' +
      '<label class="afp-drop"><input type="file" id="imp-f" accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">' + ic("upload", 26) + "<b>Escolher planilha</b><small>CSV ou XLSX · a primeira linha deve ser o cabeçalho</small></label>" +
      '<div id="imp-map"></div><p class="afp-msg" id="imp-msg"></p>',
      '<span></span><div class="afp-dlg-fa"><button class="afp-ghost" data-close>Cancelar</button><button class="afp-btn" data-ok disabled>' + ic("ok", 18) + " Importar</button></div>", 760);
    var rows = null, mapa = [], msg = d.querySelector("#imp-msg"), ok = d.querySelector("[data-ok]");
    function erro(t) { msg.className = "afp-msg on"; msg.textContent = t; }
    d.querySelector("#imp-f").addEventListener("change", function () {
      var f = this.files[0]; msg.className = "afp-msg"; if (!f) return;
      if (f.size > 15 * 1024 * 1024) return erro("Arquivo muito grande (máx. 15 MB).");
      var p = /\.xlsx$/i.test(f.name) ? f.arrayBuffer().then(lerXLSX) : f.arrayBuffer().then(function (b) {
        var t = new TextDecoder("utf-8").decode(b); if (t.indexOf("�") > -1) t = new TextDecoder("windows-1252").decode(b); return lerCSV(t);
      });
      p.then(function (r) {
        r = r.filter(function (l) { return l.some(function (c) { return String(c).trim(); }); });
        if (r.length < 2) return erro("A planilha precisa de um cabeçalho e pelo menos um paciente.");
        rows = r; mapa = r[0].map(function (h) { return adivinhar(h); });
        var usados = {}; mapa = mapa.map(function (m) { if (m && usados[m]) return ""; usados[m] = 1; return m; });
        desenhar();
      }).catch(function (e) { erro(typeof e === "string" ? e : "Não foi possível ler esse arquivo."); });
    });
    function desenhar() {
      var cab = rows[0], ex = rows.slice(1, 4);
      d.querySelector("#imp-map").innerHTML = '<p class="afp-fg">' + (rows.length - 1) + " linhas encontradas · diga o que é cada coluna</p>" +
        '<div class="afp-map">' + cab.map(function (h, i) {
          return '<div class="afp-map-r"><div><b>' + esc(h || "Coluna " + (i + 1)) + "</b><small>" + esc(ex.map(function (l) { return l[i] || ""; }).filter(Boolean).slice(0, 2).join(" · ") || "vazio") + "</small></div>" +
            '<select class="afp-in" data-col="' + i + '">' + CAMPOS_PAC.map(function (c) { return '<option value="' + c[0] + '"' + (mapa[i] === c[0] ? " selected" : "") + ">" + c[1] + "</option>"; }).join("") + "</select></div>";
        }).join("") + "</div>";
      d.querySelectorAll("[data-col]").forEach(function (s) { s.addEventListener("change", function () { mapa[+s.getAttribute("data-col")] = s.value; checar(); }); });
      checar();
    }
    function checar() { var temNome = mapa.indexOf("nome") > -1; ok.disabled = !temNome; if (!temNome) erro("Indique qual coluna é o Nome."); else msg.className = "afp-msg"; }
    ok.addEventListener("click", function () {
      var l = relePac(), eram = l.length, cpfs = {}, chaves = {}, novos = 0, iguais = 0, semNome = 0, ajeitados = 0, agora = new Date().toISOString().slice(0, 10);
      var chave = function (p) { var k = norm(p.nome) + "|" + p.telefone; (chaves[k] = chaves[k] || []).push(p.cpf); }; l.forEach(function (p) { if (p.cpf) cpfs[p.cpf] = 1; chave(p); });
      rows.slice(1).forEach(function (r) {
        var p = { id: novoId(), nome: "", cpf: "", nascimento: "", telefone: "", email: "", obs: "", historico: [] };
        mapa.forEach(function (m, i) {
          if (!m) return; var v = String(r[i] == null ? "" : r[i]).trim(); if (!v) return;
          if (m === "cpf") { var dg = soDig(v); p.cpf = dg.length && dg.length < 11 ? ("00000000000" + dg).slice(-11) : dg; }
          else if (m === "telefone") { var tl = soDig(v).replace(/^55(?=\d{10,11}$)/, "").replace(/^0(?=\d{10,11}$)/, ""); if (/^\d{10,11}$/.test(tl)) p.telefone = tl; else { ajeitados++; p.obs = (p.obs ? p.obs + " · " : "") + "Telefone na planilha: " + v; } }
          else if (m === "nascimento") { var nx = dataISO(v); if (nx >= "1900-01-01" && nx <= agora) p.nascimento = nx; else { ajeitados++; p.obs = (p.obs ? p.obs + " · " : "") + "Nascimento na planilha: " + v; } }
          else if (m === "obs") p.obs = p.obs ? p.obs + " · " + v : v;
          else p[m] = p[m] || v;
        });
        if (p.nome.length < 2) { semNome++; return; }
        var guarda = function (rot, v) { ajeitados++; p.obs = (p.obs ? p.obs + " · " : "") + rot + " na planilha: " + v; };
        if (p.cpf && !cpfOk(p.cpf)) { guarda("CPF", p.cpf); p.cpf = ""; }
        if (p.email && !emailOk(p.email)) { guarda("E-mail", p.email); p.email = ""; }
        var ch = norm(p.nome) + "|" + p.telefone;
        if ((p.cpf && cpfs[p.cpf]) || (chaves[ch] && (!p.cpf || chaves[ch].some(function (c) { return !c; })))) { iguais++; return; } /* homônimos com CPFs diferentes são pessoas diferentes */
        if (p.cpf) cpfs[p.cpf] = 1; chave(p); l.push(p); novos++;
      });
      if (!lsUSet(LS_PAC, l)) { l.length = eram; return erro("Esta planilha é grande demais para guardar neste navegador. Nada foi importado: divida em partes menores ou deixe de fora a coluna de observações."); }
      sobePac(); d.fechar(); render();
      toast(novos + " paciente" + (novos === 1 ? "" : "s") + " importado" + (novos === 1 ? "" : "s"));
      if (iguais || semNome || ajeitados) setTimeout(function () { alert(novos + " importados." + (iguais ? "\n" + iguais + " já estavam cadastrados (mesmo CPF ou nome+telefone)." : "") + (semNome ? "\n" + semNome + " linhas sem nome foram ignoradas." : "") + (ajeitados ? "\n" + ajeitados + (ajeitados === 1 ? " dado inválido (CPF, e-mail, telefone ou data) foi" : " dados inválidos (CPF, e-mail, telefone ou data) foram") + " para as observações do paciente." : "")); }, 300);
    });
  }

  /* ---------- farmácias parceiras ---------- */
  function formFarmacia(f, depois) {
    var novo = !f; f = f || { id: novoId(), nome: "", email: "", whatsapp: "", cidade: "", obs: "" };
    var d = modal(novo ? "Nova farmácia parceira" : "Editar farmácia",
      campo("fa-nome", "Nome da farmácia *", f.nome, 'placeholder="Ex.: A Fórmula — Moema"') +
      '<div class="afp-two">' + campo("fa-mail", "E-mail para receber receitas *", f.email, 'type="email" placeholder="receitas@farmacia.com.br"') + campo("fa-zap", "WhatsApp", telFmt(f.whatsapp), 'type="tel" placeholder="(11) 90000-0000"') + "</div>" +
      campo("fa-cid", "Cidade / bairro", f.cidade) +
      '<p class="afp-hint">' + ic("escudo", 14) + "A farmácia nunca sai impressa na receita (regra sanitária). Ela só aparece na hora de enviar, e você escolhe se envia.</p>" +
      '<p class="afp-msg" id="fa-msg"></p>',
      (novo ? "<span></span>" : '<button class="afp-link afp-del" data-del>' + ic("lixo", 16) + " Excluir</button>") +
      '<div class="afp-dlg-fa"><button class="afp-ghost" data-close>Cancelar</button><button class="afp-btn" data-ok>' + ic("ok", 18) + " Salvar farmácia</button></div>");
    var g = function (id) { return d.querySelector("#" + id); };
    d.addEventListener("input", function (e) { e.target.classList && e.target.classList.remove("afp-bad"); });
    d.querySelector("[data-ok]").addEventListener("click", function () {
      var v = { nome: g("fa-nome").value.trim(), email: g("fa-mail").value.trim(), whatsapp: soDig(g("fa-zap").value), cidade: g("fa-cid").value.trim() };
      var regras = [["fa-nome", v.nome.length >= 2, "Informe o nome."], ["fa-mail", emailOk(v.email), "Informe um e-mail válido."], ["fa-zap", !v.whatsapp || v.whatsapp.length >= 10, "WhatsApp incompleto (com DDD)."]];
      var ruim = regras.filter(function (r) { return !r[1]; }); ruim.forEach(function (r) { g(r[0]).classList.add("afp-bad"); });
      if (ruim.length) { var m = g("fa-msg"); m.className = "afp-msg on"; m.textContent = ruim.map(function (r) { return r[2]; }).join(" "); return; }
      Object.assign(f, v);
      var l = farmacias(), i = l.map(function (x) { return x.id; }).indexOf(f.id); if (i > -1) l[i] = f; else l.push(f);
      salvarFarm(); d.fechar(); toast(novo ? "Farmácia cadastrada" : "Farmácia atualizada"); if (depois) depois(f); else render();
    });
    var del = d.querySelector("[data-del]"); if (del) del.addEventListener("click", function () {
      if (!confirm("Excluir " + f.nome + "?")) return;
      S.farm = farmacias().filter(function (x) { return x.id !== f.id; }); if (favorita() === "p:" + f.id) favoritar(""); salvarFarm(); d.fechar(); render();
    });
    guarda(d); g("fa-nome").focus();
  }
  function viewFarmacias(v) {
    var l = farmacias();
    v.innerHTML = head("Farmácias *parceiras*", "Escolha a favorita: ela já vem selecionada quando você emite uma receita.",
        '<button class="afp-btn" data-nova>' + ic("mais", 18) + " Nova farmácia</button>") +
      '<section class="afp-fsec"><h3>Perto do consultório</h3><div data-perto><p class="afp-ind">Procurando pelo CEP ' + esc(S.perfil.cep) + "…</p></div></section>" +
      '<section class="afp-fsec"><h3>Cadastradas por você</h3>' + (l.length ? '<div class="afp-plist">' + l.map(function (f) { return cartao({ k: "p:" + f.id, nome: f.nome, sub: [f.email, telFmt(f.whatsapp)].filter(Boolean).join(" · "), cid: f.cidade }, '<button class="afp-ghost" data-edf="' + f.id + '">' + ic("editar", 16) + " Editar</button>"); }).join("") + "</div>"
        : '<p class="afp-ind">Trabalha com outra farmácia? Cadastre o e-mail e o WhatsApp dela para enviar receitas.</p>') + "</section>" +
      '<p class="afp-hint">' + ic("escudo", 14) + "Por regra sanitária, a receita não pode indicar farmácia. Por isso ela não aparece no papel: só no envio, por sua escolha.</p>";
    function cartao(x, extra) {
      var fav = favorita() === x.k;
      return '<article class="afp-pcard' + (fav ? " on" : "") + '"><div class="afp-pcard-h"><span class="afp-navic">' + ic("loja", 20) + '</span><div class="afp-pcard-id"><b>' + esc(x.nome) + "</b><small>" + esc([x.d != null ? kmTxt(x.d) : "", x.sub].filter(Boolean).join(" · ")) + "</small>" + (x.cid && !x.d ? "<small>" + esc(x.cid) + "</small>" : "") + "</div>" +
        '<div class="afp-pcard-a">' + (extra || "") + '<button class="afp-ghost afp-favb' + (fav ? " on" : "") + '" data-fav="' + esc(x.k) + '" aria-pressed="' + fav + '">' + ic("estrela", 16) + (fav ? " Favorita" : " Favoritar") + "</button></div></div></article>";
    }
    function liga(r) { r.querySelectorAll("[data-fav]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-fav"); favoritar(favorita() === k ? "" : k); render(); }); }); }
    liga(v);
    v.querySelector("[data-nova]").addEventListener("click", function () { formFarmacia(null); });
    v.querySelectorAll("[data-edf]").forEach(function (b) { b.addEventListener("click", function () { formFarmacia(farmacias().filter(function (x) { return x.id === b.getAttribute("data-edf"); })[0]); }); });
    var alvo = v.querySelector("[data-perto]");
    destinos().then(function (r) {
      if (!alvo.isConnected) return;
      var fav = r.unid.filter(function (x) { return x.k === favorita(); })[0], perto = r.unid.filter(function (x) { return x.d != null && x.d <= RAIO; });
      if (S.farmTodas) perto = r.unid; else if (fav && perto.indexOf(fav) < 0) perto = [fav].concat(perto);
      alvo.innerHTML = (perto.length ? '<div class="afp-plist">' + perto.map(function (x) { return cartao(x); }).join("") + "</div>" : '<p class="afp-ind">Nenhuma unidade até ' + RAIO + " km do seu CEP.</p>") + '<button class="afp-link" data-todas>' + (S.farmTodas ? "Mostrar só as mais próximas" : "Mostrar todas as " + r.unid.length + " unidades") + "</button>";
      liga(alvo); alvo.querySelector("[data-todas]").addEventListener("click", function () { S.farmTodas = !S.farmTodas; render(); });
    }).catch(function () { alvo.innerHTML = '<p class="afp-ind">Não foi possível carregar as unidades agora.</p>'; });
  }

  /* ---------- envio (e-mail / WhatsApp) ---------- */
  function receitaTexto(rec) {
    var c = S.cfg, L = []; rec = rec || tira();
    L.push("RECEITA — " + c.nome + (c.registro ? " · " + c.registro : "") + (c.especialidade ? " · " + c.especialidade : ""));
    L.push("Paciente: " + (rec.paciente || "") + "   Data: " + hoje()); L.push("");
    rec.rx.forEach(function (f, i) {
      L.push((i + 1) + ". " + [formaTxt(f), viaLabel(f)].filter(Boolean).join(" — "));
      (f.componentes || []).forEach(function (x) { L.push("   " + x.ativo + "  " + x.dose); });
      if (f.quantidade) L.push("   " + f.quantidade);
      if (f.posologia) L.push("   Posologia: " + f.posologia.trim().replace(/^(posologia|modo de uso|modo de usar)\s*:?\s*/i, ""));
      L.push("");
    });
    if (c.rodape) L.push(c.rodape.replace(/\n/g, " · "));
    return L.join("\n");
  }
  function copiar(t, msg) {
    function velho() { var a = document.createElement("textarea"), r = false; a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); try { r = document.execCommand("copy"); } catch (_) {} a.remove(); toast(r ? msg : "Não foi possível copiar"); }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function () { toast(msg); }, velho); else velho();
  }
  function abrirZap(tel, texto) { var d = soDig(tel); if (d.length <= 11) d = "55" + d; window.open("https://wa.me/" + d + "?text=" + encodeURIComponent(texto), "_blank", "noopener"); }
  // opções à vista: favorita, todas as unidades até 30 km (da mais perto para a mais longe) e as farmácias que o prescritor cadastrou
  function opcoesFarm(D) {
    var todas = D.unid.concat(D.minhas), fav = todas.filter(function (x) { return x.k === favorita(); })[0];
    var L = D.unid.filter(function (x) { return x.d != null && x.d <= RAIO; }).concat(D.minhas).filter(function (x) { return x !== fav; });
    if (fav) L.unshift(fav);
    var s = todas.filter(function (x) { return x.k === S.destK; })[0]; if (s && L.indexOf(s) < 0) L.push(s);
    return L;
  }
  // quem recebe: a escolhida nesta receita; senão a favorita. Nunca marca sozinho: receita não pode ir para loja que ninguém escolheu
  function destinoAtual(D) {
    var tem = function (k) { return k && D.unid.concat(D.minhas).some(function (x) { return x.k === k; }); };
    return tem(S.destK) ? S.destK : tem(favorita()) ? favorita() : "";
  }
  /* menu de envio: abre depois de emitir, já com a farmácia escolhida na aba; "mostrar mais" abre todas */
  function menuFarmacia(comPdf, rec) {
    if (S.tourOn || !rec.rx.length || document.querySelector(".afp-modal")) return;
    var d = modal("Enviar para a farmácia?", '<div class="afp-dests"><p class="afp-ind" role="status">Procurando as farmácias perto do consultório…</p></div>',
      '<button class="afp-ghost" data-close>Agora não</button><div class="afp-dlg-fa"><button class="afp-ghost" data-ez disabled>' + ic("zap", 17) + ' WhatsApp</button><button class="afp-btn" data-em disabled>' + ic("email", 17) + " Enviar por e-mail</button></div>", 560);
    var box = d.querySelector(".afp-dests"), em = d.querySelector("[data-em]"), ez = d.querySelector("[data-ez]"), D = null, todas = false, q = "", sel = "", salvar = false;
    d.querySelector(".afp-dlg-h>div").insertAdjacentHTML("beforeend", '<small class="afp-paraq">Receita de <b>' + esc(rec.paciente) + "</b> · " + rec.rx.length + (rec.rx.length > 1 ? " fórmulas" : " fórmula") + "</small>");
    if (comPdf) d.querySelector(".afp-dlg-h>div").insertAdjacentHTML("beforeend", '<small class="afp-okline">' + ic("ok", 15) + " Receita em PDF salva em Downloads</small>");
    function acha(k) { return D.unid.concat(D.minhas).filter(function (x) { return x.k === k; })[0]; }
    function lista() {
      var fav = acha(favorita()), L;
      if (todas) { var n = norm(q).split(/\s+/).filter(Boolean); L = D.minhas.concat(D.unid).filter(function (x) { var h = norm([x.nome, x.sub, x.cid].join(" ")); return n.every(function (w) { return h.indexOf(w) > -1; }); }); if (fav && L.indexOf(fav) > 0) { L.splice(L.indexOf(fav), 1); L.unshift(fav); } return L; }
      return opcoesFarm(D);
    }
    function pinta(foco) {
      var L = lista(), nPerto = D.unid.filter(function (x) { return x.d != null && x.d <= RAIO; }).length, x = acha(sel);
      box.innerHTML = (todas ? '<label class="afp-destq">' + ic("busca", 18) + '<input class="afp-in" type="search" placeholder="Buscar por cidade, bairro ou nome" aria-label="Buscar farmácia" value="' + esc(q) + '"></label>'
          : '<p class="afp-ind">' + (nPerto ? "Mais próximas do consultório (CEP " + esc(S.perfil.cep) + ")." + (x ? "" : " Escolha a farmácia que vai receber.") : D.geo ? "Nenhuma unidade até " + RAIO + " km do consultório. Veja todas ou envie para uma farmácia que você cadastrou." : "Não foi possível localizar o seu CEP agora. Escolha na lista completa.") + "</p>") +
        '<div class="afp-destl' + (todas ? " tds" : "") + '" role="radiogroup" aria-label="Farmácias">' + (L.map(function (y) { return cartaoDestino(y, y.k === sel, "afp-dest"); }).join("") || (todas ? '<p class="afp-ind">Nenhuma farmácia com esse nome ou cidade.</p>' : "")) + "</div>" +
        '<button type="button" class="afp-link" data-mais>' + (todas ? "Mostrar só as mais próximas" : "Mostrar mais") + "</button>" +
        (x ? '<label class="afp-favck"><input type="checkbox"' + (favorita() === x.k || salvar ? " checked" : "") + "><span><b>Salvar como favorita</b><small>Ela já vem escolhida nas próximas receitas.</small></span></label>" : "") +
        '<p class="afp-hint">' + ic("escudo", 14) + "A receita não cita farmácia. O paciente pode comprar onde preferir.</p>";
      em.disabled = !(x && x.email); ez.disabled = !(x && x.zap);
      if (foco) { var i = box.querySelector(foco); if (i) { i.focus(); if (i.type === "search") i.setSelectionRange(q.length, q.length); } }
    }
    box.addEventListener("change", function (e) {
      if (e.target.name === "afp-dest") { sel = S.destK = e.target.value; saveRx(); pintaFarm(); salvar = false; var st = box.querySelector(".afp-destl").scrollTop; pinta(); box.querySelector(".afp-destl").scrollTop = st; var c = box.querySelector('input[name="afp-dest"]:checked'); if (c) c.focus({ preventScroll: true }); }
      else if (e.target.type === "checkbox") { salvar = e.target.checked; favoritar(salvar ? sel : ""); pinta(".afp-favck input"); pintaFarm(); toast(salvar ? "Favorita salva" : "Favorita removida"); }
    });
    box.addEventListener("input", function (e) { if (e.target.type === "search") { q = e.target.value; pinta(".afp-destq input"); } });
    box.addEventListener("click", function (e) { if (e.target.closest("[data-mais]")) { todas = !todas; q = ""; pinta(todas ? ".afp-destq input" : "[data-mais]"); } });
    em.addEventListener("click", function () { var x = acha(sel), a = em.innerHTML; em.disabled = ez.disabled = true; em.textContent = "Enviando…"; mandaEmail("farmacia", x, rec).then(function (r) { feito("Receita enviada para " + x.nome, "Foi por e-mail, com o PDF em anexo. " + (r.copia ? "Uma cópia foi para o seu e-mail, e a resposta da farmácia chega lá também." : "A resposta da farmácia chega no seu e-mail.")); }, function (m) { em.innerHTML = a; if (!d.isConnected) return toast(m); pinta(); erro(m); }); });
    ez.addEventListener("click", function () { var x = acha(sel); var foi = mandaZap(x.zap, "Olá! Segue a receita de " + rec.paciente + ".", x.nome, rec); feito("WhatsApp aberto", foi ? "A conversa com " + x.nome + " já tem a receita escrita. Falta você tocar em enviar." + (comPdf ? " Para mandar também o PDF, anexe o arquivo que está em Downloads." : "") : "A receita é longa e não cabe na mensagem: anexe o PDF na conversa com " + x.nome + "." + (comPdf ? " Ele está em Downloads." : " Use “Emitir receita em PDF” para baixar.")); });
    function erro(m) { var p = box.querySelector(".afp-msg") || box.appendChild(document.createElement("p")); p.className = "afp-msg on"; p.setAttribute("role", "alert"); p.textContent = m; }
    function feito(t1, t2) { if (!d.isConnected) return toast(t1); d.querySelector(".afp-dlg-t").textContent = t1; var o = d.querySelector(".afp-okline"); if (o) o.remove(); box.innerHTML = '<div class="afp-feito">' + ic("ok", 30) + "<p>" + esc(t2) + "</p></div>"; d.querySelector(".afp-dlg-f").innerHTML = '<span></span><div class="afp-dlg-fa"><button class="afp-btn" data-close>Concluir</button></div>'; d.querySelector(".afp-dlg-f [data-close]").focus(); }
    destinos().then(function (r) { D = r; sel = destinoAtual(r); pinta(); }).catch(function () { box.innerHTML = '<p class="afp-msg on">Não foi possível carregar as farmácias. Confira a internet e tente de novo.</p>'; });
  }
  function b64(blob) { return new Promise(function (ok, erro) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(",")[1]); }; r.onerror = erro; r.readAsDataURL(blob); }); }
  // e-mail sai pelo servidor, com o PDF em anexo
  var CHAVES = {};
  function mandaEmail(para, x, rec) {
    // mesma receita para o mesmo destino usa a mesma chave até dar certo: se a resposta se perder, tentar de novo não manda em dobro
    var ass = JSON.stringify([para, x.k || x.email, rec.rx, rec.paciente, hoje()]), chave = CHAVES[ass] || (CHAVES[ass] = novoId() + "-" + novoId());
    return receitaPdf(rec).then(function (p) { return b64(p.blob); }).then(function (pdf) {
      return enviar({ envio: { para: para, chave: chave, destino: /^u:/.test(x.k || "") ? { tipo: "unidade", id: x.id } : { tipo: "email", email: x.email, nome: x.nome }, paciente: rec.paciente, pdf: pdf } });
    }).then(function (r) { if (!r.ok) throw r.status; delete CHAVES[ass]; registrarReceita(para === "paciente" ? "e-mail p/ paciente" : "e-mail p/ " + x.nome, rec); return r.json().catch(function () { return {}; }); })
      .catch(function (s) { return Promise.reject(s && s.code === "tempo" ? "O envio demorou e não recebemos a confirmação. Tente de novo: se já tiver saído, não vai em dobro." : s === 409 ? "Este envio ainda está em andamento. Espere um minuto e tente de novo." : s === 400 ? "O e-mail não saiu: confira o nome do paciente e o e-mail de quem recebe." : s && s.code === "cortada" ? "Uma das fórmulas não cabe numa folha. Divida em duas." : s === 429 ? "Limite de envios de hoje atingido. Tente amanhã ou use o WhatsApp." : s === 401 ? "Sua sessão terminou. Entre de novo para enviar." : "O e-mail não saiu. Tente de novo ou use o WhatsApp."); });
  }
  function mandaZap(tel, oi, nome, rec) {   // devolve se a receita foi escrita na mensagem
    var txt = oi + "\n\n" + receitaTexto(rec), cabe = encodeURIComponent(txt).length <= 5000; if (!cabe) txt = oi + " Vai em PDF, em anexo.";   // link longo demais é cortado
    abrirZap(tel, txt); registrarReceita("WhatsApp p/ " + nome, rec); return cabe;
  }
  function painelEnvio() {
    var p = pacAtual();
    return '<section class="afp-panel" id="afp-envio"><h3>' + ic("loja", 16) + " Enviar a receita</h3>" +
      '<p class="afp-fg">Farmácia</p><div id="afp-farms"><p class="afp-ind" role="status">Procurando as farmácias perto do consultório…</p></div>' +
      '<button class="afp-ghost" data-env="farm">' + ic("loja", 16) + ' Enviar para a farmácia</button><p class="afp-fg">Paciente</p>' +
      (p && (p.email || p.telefone) ? '<div class="afp-envbt">' + (p.email ? '<button class="afp-ghost" data-env="pac-mail">' + ic("email", 16) + " E-mail do paciente</button>" : "") +
          (p.telefone ? '<button class="afp-ghost" data-env="pac-zap">' + ic("zap", 16) + " WhatsApp do paciente</button>" : "") + "</div>"
        : '<p class="afp-hint">' + (p ? "Cadastre e-mail ou telefone do paciente para enviar a receita a ele." : "Para enviar ao paciente, escolha um paciente cadastrado.") + "</p>") + "</section>";
  }
  // lista de farmácias dentro da aba Prescrever
  function pintaFarm() {
    var b0 = S.el && S.el.querySelector("#afp-farms"); if (!b0) return;
    destinos().then(function (D) {
      var box = S.el.querySelector("#afp-farms"); if (!box) return;
      var L = opcoesFarm(D), sel = destinoAtual(D), ant = box.querySelector(".afp-destl"), rol = ant ? ant.scrollTop : 0;
      box.innerHTML = (L.length ? '<div class="afp-destl" role="radiogroup" aria-label="Farmácia que recebe a receita">' + L.map(function (x) { return cartaoDestino(x, x.k === sel, "afp-farm"); }).join("") + "</div>" : "") +
        '<p class="afp-hint">' + (L.some(function (x) { return x.d != null && x.d <= RAIO; }) ? "Unidades até " + RAIO + " km do consultório" + (D.minhas.length ? " e as que você cadastrou" : "") + (sel ? "." : ". Marque a que vai receber.")
          : D.geo ? "Nenhuma unidade até " + RAIO + " km do consultório. Ao enviar, escolha na lista completa." : "Não foi possível localizar o seu CEP agora. Ao enviar, escolha na lista completa.") + "</p>";
      if (ant) box.querySelector(".afp-destl").scrollTop = rol;
    }).catch(function () { var box = S.el.querySelector("#afp-farms"); if (box) box.innerHTML = '<p class="afp-ind">Não foi possível carregar as farmácias agora. Tente de novo ao enviar.</p>'; });
  }
  function wireEnvio(v) {
    pintaFarm();
    v.querySelector("#afp-farms").addEventListener("change", function (e) {
      if (e.target.name !== "afp-farm") return;
      S.destK = e.target.value; saveRx();
      this.querySelectorAll(".afp-dest").forEach(function (l) { l.classList.toggle("on", l.contains(e.target)); });
    });
    v.querySelectorAll("[data-env]").forEach(function (b) { b.addEventListener("click", function () {
      if (!podeEmitir(b)) return;
      var k = b.getAttribute("data-env"), p = pacAtual(), a = b.innerHTML, rec = tira();
      if (k === "farm") return menuFarmacia(false, rec);
      if (k === "pac-zap") {
        b.disabled = true; setTimeout(function () { b.disabled = false; }, 1500);   // toque duplo não abre duas conversas
        if (!mandaZap(p.telefone, "Olá, " + p.nome.split(" ")[0] + ". Segue a sua receita.", "paciente", rec)) toast("Receita longa: anexe o PDF na conversa");
        return;
      }
      b.disabled = true; b.textContent = "Enviando…";
      mandaEmail("paciente", { email: p.email, nome: p.nome }, rec).then(function (r) { toast("Receita enviada para " + p.email + (r.copia ? ", com cópia para você" : "")); }, function (m) { toast(m); }).then(function () { b.disabled = false; b.innerHTML = a; });
    }); });
  }
  function painelPaciente() {
    var p = pacAtual(), l = pacientes().slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    return '<section class="afp-panel"><label class="afp-full"><span>Paciente</span><input class="afp-in" id="afp-pac" list="afp-pacl" autocomplete="off" placeholder="' + (l.length ? "Digite para buscar no cadastro" : "Nome do paciente") + '" value="' + esc(S.paciente) + '"></label>' +
      '<datalist id="afp-pacl">' + l.map(function (x) { return '<option value="' + esc(x.nome) + '">' + esc(x.cpf ? "CPF " + cpfFmt(x.cpf) : "") + "</option>"; }).join("") + "</datalist>" +
      (p ? '<div class="afp-pacsel">' + ic("ok", 16) + "<span><b>" + esc(p.nome) + "</b><small>" + esc([p.cpf ? "CPF " + cpfFmt(p.cpf) : "", telFmt(p.telefone), p.email].filter(Boolean).join(" · ") || "Cadastro sem contato") + "</small></span>" +
          '<button class="afp-icbtn" data-edpac aria-label="Editar paciente">' + ic("editar", 16) + "</button></div>"
        : homonimos().length > 1 ? '<p class="afp-fg">Há ' + homonimos().length + ' pacientes com este nome. Qual deles?</p>' + homonimos().map(function (x) {
            return '<button type="button" class="afp-ghost afp-homo" data-homo="' + esc(x.id) + '">' + esc([x.cpf ? "CPF " + cpfFmt(x.cpf) : "Sem CPF", x.nascimento ? "nasc. " + dataBR(x.nascimento) : "", telFmt(x.telefone)].filter(Boolean).join(" · ")) + "</button>"; }).join("")
        : '<button class="afp-link" data-novopac>' + ic("mais", 16) + (S.paciente ? " Cadastrar “" + esc(S.paciente) + "” como paciente" : " Cadastrar novo paciente") + "</button>") +
      '<p class="afp-hint">' + ic("escudo", 14) + (p ? "A receita emitida entra no histórico do paciente, que fica só neste navegador." : "Só paciente cadastrado tem histórico. Cadastre para guardar esta receita nele.") + "</p></section>";
  }
  function homonimos() { var n = norm((S.paciente || "").trim()); return n ? pacientes().filter(function (x) { return norm(x.nome) === n; }) : []; }
  function wirePaciente(v, aoMudar) {
    v.querySelectorAll("[data-homo]").forEach(function (b) { b.addEventListener("click", function () { S.pacId = b.getAttribute("data-homo"); saveRx(); render(); }); });
    var pac = v.querySelector("#afp-pac");
    pac.addEventListener("input", function () {
      var h0 = homonimos().length > 1, antes = S.pacId; S.paciente = pac.value; pac.classList.remove("afp-bad");
      var achou = homonimos(); S.pacId = achou.length === 1 ? achou[0].id : achou.some(function (x) { return x.id === antes; }) ? antes : null; saveRx();
      if (antes !== S.pacId || h0 !== achou.length > 1) { render(); var n = S.el.querySelector("#afp-pac"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } else {
        var nb = v.querySelector("[data-novopac]"); if (nb) nb.innerHTML = ic("mais", 16) + (S.paciente.trim() ? " Cadastrar “" + esc(S.paciente.trim()) + "” como paciente" : " Cadastrar novo paciente");
        aoMudar();
      }
    });
    var np = v.querySelector("[data-novopac]"); if (np) np.addEventListener("click", function () {
      formPaciente(S.paciente ? { id: novoId(), nome: S.paciente, cpf: "", nascimento: "", telefone: "", email: "", obs: "", historico: [] } : null, function (p) { S.pacId = p.id; S.paciente = p.nome; saveRx(); render(); });
    });
    var ep = v.querySelector("[data-edpac]"); if (ep) ep.addEventListener("click", function () { formPaciente(pacAtual(), function (p) { S.paciente = p.nome; saveRx(); render(); }); });
  }

  /* ---------- carrinho de prescrição (fica à vista enquanto escolhe fórmulas) ---------- */
  function carrinho() {
    var old = document.querySelector(".afp-rxbar"); if (old) old.remove();
    if (!S.rx.length || ["formulas", "minhas", "laminas"].indexOf(S.tab) < 0) return;
    var b = document.createElement("div"); b.className = "afp-rxbar" + (S.cartOpen ? " on" : "");
    b.innerHTML = (S.cartOpen ? '<ul class="afp-rxbar-l">' + S.rx.map(function (f, i) {
        return '<li><span><b>' + esc(f.nome) + "</b><small>" + esc([f.forma, viaLabel(f)].filter(Boolean).join(" · ")) + '</small></span><button class="afp-icbtn" data-crm="' + i + '" aria-label="Remover">' + ic("x", 15) + "</button></li>";
      }).join("") + "</ul>" : "") +
      '<div class="afp-rxbar-h"><button class="afp-rxbar-t" data-ctog aria-expanded="' + !!S.cartOpen + '">' + ic("prescrever", 18) + "<span><b>Receita" + (S.paciente ? " de " + esc(S.paciente.split(" ")[0]) : "") + "</b><small>" + S.rx.length + (S.rx.length > 1 ? " fórmulas" : " fórmula") + "</small></span></button>" +
      '<button class="afp-btn" data-cgo>Ver receita →</button></div>';
    document.body.appendChild(b);
    b.querySelector("[data-ctog]").addEventListener("click", function () { S.cartOpen = !S.cartOpen; carrinho(); });
    b.querySelector("[data-cgo]").addEventListener("click", function () { S.cartOpen = false; S.q = ""; irPara("prescrever"); });   // a busca já cumpriu o papel
    b.querySelectorAll("[data-crm]").forEach(function (x) { x.addEventListener("click", function () { S.rx.splice(+x.getAttribute("data-crm"), 1); saveRx(); render(); }); });
  }

  /* ---------- lâminas: baixar (PDF) e ampliar ---------- */
  function jpegDe(url) {
    return new Promise(function (ok, no) {
      var im = new Image(); im.onload = function () {
        var c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
        var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0);
        c.toBlob(function (b) { if (!b) return no(); b.arrayBuffer().then(function (ab) { ok({ w: c.width, h: c.height, d: new Uint8Array(ab) }); }); }, "image/jpeg", 0.9);
      }; im.onerror = no; im.src = url;
    });
  }
  function montarPdf(imgs) {
    var enc = new TextEncoder(), partes = [], off = 0, xref = [], n = 2 + imgs.length * 3;
    function add(x) { var b = typeof x === "string" ? enc.encode(x) : x; partes.push(b); off += b.length; }
    function obj(id, corpo, bin) { xref[id] = off; add(id + " 0 obj\n" + corpo); if (bin) { add(bin); add("\nendstream"); } add("\nendobj\n"); }
    add("%PDF-1.4\n");
    var kids = imgs.map(function (_, k) { return (3 + k * 3) + " 0 R"; }).join(" ");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, "<< /Type /Pages /Kids [" + kids + "] /Count " + imgs.length + " >>");
    imgs.forEach(function (im, k) {
      var pg = 3 + k * 3, W = 595.28, H = +(W * im.h / im.w).toFixed(2), cs = "q " + W + " 0 0 " + H + " 0 0 cm /I Do Q";
      obj(pg, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /XObject << /I " + (pg + 1) + " 0 R >> >> /Contents " + (pg + 2) + " 0 R >>");
      obj(pg + 1, "<< /Type /XObject /Subtype /Image /Width " + im.w + " /Height " + im.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + im.d.length + " >>\nstream\n", im.d);
      obj(pg + 2, "<< /Length " + cs.length + " >>\nstream\n", enc.encode(cs));
    });
    var xo = off; add("xref\n0 " + (n + 1) + "\n0000000000 65535 f \n");
    for (var q = 1; q <= n; q++) add(String(xref[q]).padStart(10, "0") + " 00000 n \n");
    add("trailer\n<< /Size " + (n + 1) + " /Root 1 0 R >>\nstartxref\n" + xo + "\n%%EOF");
    return new Blob(partes, { type: "application/pdf" });
  }
  // PDF original (texto vetorial, imagens em alta): o servidor devolve um link que vale poucos minutos.
  function pdfOriginal(l) {
    return api("?pdf=" + encodeURIComponent(l.n)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      if (!j || !j.url) throw 0;
      var a = document.createElement("a"); a.href = j.url; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
    });
  }
  function baixarLamina(l, btn) {
    var n = l.paginas || 0;
    btn.disabled = true; var txt = btn.innerHTML; btn.innerHTML = "Preparando…";
    pdfOriginal(l).catch(function () { return n ? pdfDasPaginas(l, n) : Promise.reject(); })
      .catch(function () { toast("Não foi possível baixar agora"); }).then(function () { btn.disabled = false; btn.innerHTML = txt; });
  }
  // Reserva: lâmina sem PDF original no servidor sai montada a partir das páginas em imagem.
  function pdfDasPaginas(l, n) {
    return Promise.all(Array.from({ length: n }, function (_, i) { return pagina(l.n, i + 1).then(jpegDe); })).then(function (imgs) {
      var a = document.createElement("a"), u = URL.createObjectURL(montarPdf(imgs));
      a.href = u; a.download = "Lâmina " + l.n + " - " + (l.titulo || "").split(/\s[–—-]\s/)[0].replace(/[\/:*?"<>|]/g, "").trim() + ".pdf";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  }

  function ampliar(src, alt) {
    var z = 1, d = modal(alt, '<div class="afp-zoom"><img alt="' + esc(alt) + '" src="' + src + '"></div>',
      '<span></span><div class="afp-dlg-fa"><button class="afp-ghost" data-z="-1" aria-label="Diminuir">−</button><button class="afp-ghost" data-z="0">100%</button><button class="afp-ghost" data-z="1" aria-label="Aumentar">+</button></div>', 1100);
    var im = d.querySelector(".afp-zoom img"), lb = d.querySelector('[data-z="0"]');
    d.querySelectorAll("[data-z]").forEach(function (b) { b.addEventListener("click", function () {
      var k = +b.getAttribute("data-z"); z = k ? Math.max(1, Math.min(3, z + k * .5)) : 1; im.style.width = z * 100 + "%"; lb.textContent = Math.round(z * 100) + "%";
    }); });
  }

  window.AFPresc = { mount: mount };
})();
