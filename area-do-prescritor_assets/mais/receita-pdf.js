/* Gera o PDF da receita a partir da folha HTML (.rx-pages), com texto vetorial.
   A folha é a única fonte: posição de cada letra, cor, fio e logo são lidos do DOM; aqui não há layout.
   window.AFPdf = { preparar(), gerar(el, { titulo, autor }) → Promise<Blob> }
   - el precisa estar no documento (fora da tela, zoom 1) até a Promise resolver.
   - Se algo da folha estiver cortado (fórmula maior que a página), rejeita com err.code = "cortada".
   - O arquivo não pode levar marca de farmácia: sem Producer/Creator/XMP e com nomes de fonte neutros. */
(function () {
  "use strict";
  var FONTES = "/area-do-prescritor_assets/mais/pdf/fontes.json?v=1";
  var A4W = 595.276, A4H = 841.89, EM = 160; // EM: definição (px) do desenho de caractere que a fonte não tem
  var pronto = null;

  function bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function preparar() {
    if (pronto) return pronto;
    var css = document.fonts && document.fonts.load ? Promise.all([400, 500, 900].map(function (w) { return document.fonts.load(w + ' 14px "Avenir AF"'); })).catch(function () {}) : null;
    pronto = Promise.all([fetch(FONTES).then(function (r) { if (!r.ok) throw new Error("Fontes do PDF indisponíveis (" + r.status + ")"); return r.json(); }), css]).then(function (x) {
      var f = x[0];
      Object.keys(f).forEach(function (k) {
        var a = f[k].larg, m = {}; for (var i = 0; i < a.length; i += 2) m[a[i]] = a[i + 1];
        f[k].larg = m; f[k].ttf = bytes(f[k].ttf); f[k].mapa = bytes(f[k].mapa);
      });
      return f;
    });
    pronto.catch(function () { pronto = null; }); // sem rede agora: tenta de novo na próxima
    return pronto;
  }

  /* ---------- utilidades ---------- */
  function n(v) { return String(+v.toFixed(3)); }
  function hex(v, d) { return ("000" + v.toString(16)).slice(-d); }
  function u16(s) { var h = ""; for (var i = 0; i < s.length; i++) h += hex(s.charCodeAt(i), 4); return h; }
  function ascii(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function cor(c) { // sobre papel branco; null = transparente
    var m = (c || "").match(/[\d.]+/g); if (!m || m.length < 3) return "0 0 0";
    var a = m.length > 3 ? +m[3] : 1; if (!a) return null;
    return m.slice(0, 3).map(function (v) { return n((v * a + 255 * (1 - a)) / 255); }).join(" ");
  }
  function comprimir(u) { // sem CompressionStream (navegador antigo) o PDF sai igual, só maior
    if (typeof CompressionStream === "undefined") return Promise.resolve(null);
    return new Response(new Blob([u]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  var seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("pt-BR", { granularity: "grapheme" }) : null;
  function letras(s) { // [início, texto] de cada caractere visível (acento combinado conta como um só)
    if (/^[\x00-\u02ff\u2010-\u2027]*$/.test(s)) return s.split("").map(function (c, i) { return [i, c]; });
    if (seg) return Array.from(seg.segment(s), function (g) { return [g.index, g.segment]; });
    var r = [], i = 0;
    Array.from(s).forEach(function (c) { if (r.length && /^[\u0300-\u036f\u200d\ufe00-\ufe0f]/.test(c)) r[r.length - 1][1] += c; else r.push([i, c]); i += c.length; });
    return r;
  }

  /* ---------- arquivo ---------- */
  function Pdf() { this.obj = []; }
  Pdf.prototype.novo = function (corpo) { this.obj.push(corpo || null); return this.obj.length; };
  Pdf.prototype.stream = function (dic, u, jaComprimido) {
    var id = this.novo(), self = this;
    return (jaComprimido ? Promise.resolve(u) : comprimir(u)).then(function (z) {
      self.obj[id - 1] = ["<<" + dic + (z ? "/Filter/FlateDecode" : "") + "/Length " + (z || u).length + ">>\nstream\n", z || u, "\nendstream"];
      return id;
    });
  };
  Pdf.prototype.blob = function (raiz, info) {
    var partes = [], pos = 0, off = [];
    function p(x) { partes.push(x); pos += x.length; } // as strings do arquivo são todas ASCII
    p("%PDF-1.7\n"); p(new Uint8Array([37, 226, 227, 207, 211, 10]));
    this.obj.forEach(function (o, i) { off.push(pos); p((i + 1) + " 0 obj\n"); (Array.isArray(o) ? o : [o]).forEach(p); p("\nendobj\n"); });
    var x = pos, id = "", r = new Uint8Array(16); crypto.getRandomValues(r); r.forEach(function (b) { id += hex(b, 2); });
    p("xref\n0 " + (off.length + 1) + "\n0000000000 65535 f \n" + off.map(function (o) { return ("000000000" + o).slice(-10) + " 00000 n \n"; }).join(""));
    p("trailer\n<</Size " + (off.length + 1) + "/Root " + raiz + " 0 R/Info " + info + " 0 R/ID[<" + id + "><" + id + ">]>>\nstartxref\n" + x + "\n%%EOF\n");
    return new Blob(partes, { type: "application/pdf" });
  };
  function unicode(pares) { // pares: [código em hex, texto]
    var s = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /U def\n/CMapType 2 def\n1 begincodespacerange\n" +
      (pares[0][0].length === 4 ? "<0000> <FFFF>" : "<00> <FF>") + "\nendcodespacerange\n";
    for (var i = 0; i < pares.length; i += 100) { var b = pares.slice(i, i + 100); s += b.length + " beginbfchar\n" + b.map(function (p) { return "<" + p[0] + "> <" + u16(p[1]) + ">\n"; }).join("") + "endbfchar\n"; }
    return ascii(s + "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend");
  }

  /* ---------- caractere fora da fonte: desenha o que o navegador mostra e continua selecionável ---------- */
  function desenhar(txt, peso, familia) {
    var c = document.createElement("canvas"), x = c.getContext("2d"), f = peso + " " + EM + "px " + familia;
    x.font = f; var m = x.measureText(txt), larg = m.width || EM / 2;
    var e = Math.ceil(m.actualBoundingBoxLeft || 0) + 2, d = Math.ceil(m.actualBoundingBoxRight || larg) + 2, a = Math.ceil(m.actualBoundingBoxAscent || EM) + 2, b = Math.ceil(m.actualBoundingBoxDescent || EM / 4) + 2;
    var w = c.width = Math.max(4, e + d), h = c.height = Math.max(4, a + b), tem = false;
    x = c.getContext("2d", { willReadFrequently: true }); x.font = f; x.fillText(txt, e, a);
    function ler() {
      var px = x.getImageData(0, 0, w, h).data, l = (w + 7) >> 3, u = new Uint8Array(l * h).fill(255);
      for (var i = 0; i < w * h; i++) if (px[i * 4 + 3] > 127) { tem = true; u[((i / w) | 0) * l + ((i % w) >> 3)] &= ~(128 >> ((i % w) & 7)); }
      return u;
    }
    var bits = ler();
    if (!tem) { x.lineWidth = 8; x.strokeRect(e + 4, 4, Math.max(20, Math.min(larg, w) - 12), h - 8); bits = ler(); } // nada desenhado: quadro vazio, nunca sumir
    return { txt: txt, larg: larg / EM * 1000, w: w, h: h, x: -e / EM * 1000, y: -b / EM * 1000, bits: bits };
  }

  /* ---------- leitura da folha ---------- */
  // distância do topo do retângulo do texto até a linha de base: medida, porque Windows e Apple usam métricas diferentes da mesma fonte
  var ascs = {};
  function ascendente(s) {
    var ch = s.peso + "|" + s.tam + "|" + s.fam; if (ascs[ch]) return ascs[ch];
    var d = document.createElement("div"); d.style.cssText = "position:absolute;left:-9999px;top:0;white-space:nowrap;line-height:2;font-style:normal;letter-spacing:0";
    d.style.fontFamily = s.fam; d.style.fontWeight = s.peso; d.style.fontSize = s.tam + "px";
    d.innerHTML = 'H<i style="display:inline-block;width:1px;height:0;margin:0;padding:0;border:0"></i>'; document.body.appendChild(d);
    var g = document.createRange(); g.selectNodeContents(d.firstChild);
    var a = d.lastChild.getBoundingClientRect().bottom - g.getBoundingClientRect().top; d.remove();
    return (ascs[ch] = a);
  }
  function lerFolha(folha, fontes, doc) {
    var R = folha.getBoundingClientRect(), k = folha.offsetWidth / R.width, pt = A4W / folha.offsetWidth; // k desfaz transform/zoom
    var gfx = [], txt = [], imgs = [], estilos = new Map(), linha = null, range = document.createRange(), marca = null;
    function X(v) { return n(v * pt); } function Y(v) { return n(A4H - v * pt); }
    function caixa(r) { return { x: (r.left - R.left) * k, y: (r.top - R.top) * k, w: r.width * k, h: r.height * k }; }
    function estilo(el) {
      var s = estilos.get(el); if (s) return s;
      var c = getComputedStyle(el), p = +c.fontWeight || 400, fk = p >= 600.5 ? 700 : p > 400 ? 500 : 400, f = fontes[fk];
      s = { fk: fk, f: f, peso: p, fam: c.fontFamily, tam: parseFloat(c.fontSize), esp: parseFloat(c.letterSpacing) || 0, cor: cor(c.color), caixa: c.textTransform };
      s.asc = ascendente(s);
      estilos.set(el, s); return s;
    }
    function fechar() {
      if (!linha) return; var l = linha; linha = null;
      txt.push("BT /" + l.fonte + " " + n(l.s.tam * pt) + " Tf " + n(l.s.esp * pt) + " Tc " + l.s.cor + " rg 1 0 0 1 " + X(l.x0) + " " + Y(l.y) + " Tm [<" + l.tj + ">] TJ ET");
    }
    function por(s, fonte, cod, larg, x, y) { // uma letra na posição exata; kerning e espaçamento viram ajuste no TJ
      if (linha && (linha.fonte !== fonte || linha.s !== s || Math.abs(linha.y - y) > .1 || x < linha.x - s.tam)) fechar();
      if (!linha) linha = { fonte: fonte, s: s, x0: x, x: x, y: y, tj: "" };
      var aj = Math.round((linha.x - x) / s.tam * 1000);
      if (aj) { linha.tj += "> " + aj + " <"; linha.x -= aj * s.tam / 1000; }
      linha.tj += cod; linha.x += larg * s.tam / 1000 + s.esp;
    }
    function letra(s, c, x, y) { // devolve o avanço em px
      var nfc = c.normalize("NFC"), u = nfc.charCodeAt(0), l = nfc.length === 1 ? s.f.larg[u] : undefined;
      if (l !== undefined) { doc.usados[s.fk][u] = l; por(s, "F" + s.fk, hex(u, 4), l, x, y); return l * s.tam / 1000; }
      if (/^\s*$/.test(nfc)) return letra(s, " ", x, y);
      var ch = s.peso + "|" + nfc, i = doc.extraIdx[ch];
      if (i === undefined) { i = doc.extraIdx[ch] = doc.extras.length; doc.extras.push(desenhar(nfc, s.peso, s.fam)); }
      por(s, "X" + ((i / 255) | 0), hex(i % 255 + 1, 2), doc.extras[i].larg, x, y);
      return doc.extras[i].larg * s.tam / 1000;
    }
    function texto(no) {
      var s = estilo(no.parentNode), v = no.nodeValue; if (!s.cor) return;
      letras(v).forEach(function (g) {
        if (/^[\u00ad\u200b\ufeff]+$/.test(g[1])) return;
        range.setStart(no, g[0]); range.setEnd(no, g[0] + g[1].length);
        var rs = range.getClientRects(), r = null; // na quebra de linha pode vir um retângulo vazio junto
        for (var i = 0; i < rs.length; i++) if (rs[i].width > 0 && (!r || rs[i].width >= r.width)) r = rs[i];
        if (!r) return;
        var b = caixa(r), y = b.y + s.asc, t = g[1], x = b.x;
        if (s.caixa === "uppercase") t = t.toLocaleUpperCase("pt-BR"); else if (s.caixa === "lowercase") t = t.toLocaleLowerCase("pt-BR");
        if (marca) { // número da lista ("1. "): encostado à esquerda do item, na linha de base do primeiro texto
          var m = marca, ms = estilo(m), num = m.value + ". ", w = 0; marca = null;
          num.split("").forEach(function (c) { w += ms.f.larg[c.charCodeAt(0)] * ms.tam / 1000; });
          var mx = caixa(m.getBoundingClientRect()).x - w; num.split("").forEach(function (c) { mx += letra(ms, c, mx, y); }); fechar();
        }
        if (t.length > 1 && t !== g[1] && letras(t).length > 1) letras(t).forEach(function (c) { x += letra(s, c[1], x, y); }); // ß → SS
        else letra(s, t, x, y);
      });
      fechar();
    }
    function elemento(el) {
      var c = getComputedStyle(el), b = caixa(el.getBoundingClientRect()); if (c.display === "none") return false;
      if (el !== folha) {
        if (/hidden|clip/.test(c.overflowX + c.overflowY) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) { var e = new Error("A receita tem conteúdo que não cabe na folha."); e.code = "cortada"; throw e; }
        var fundo = cor(c.backgroundColor); if (fundo) gfx.push(fundo + " rg " + X(b.x) + " " + Y(b.y + b.h) + " " + n(b.w * pt) + " " + n(b.h * pt) + " re f");
        [["Top", b.x, b.y, 1, 0], ["Bottom", b.x, b.y + b.h, 1, 1], ["Left", b.x, b.y, 0, 0], ["Right", b.x + b.w, b.y, 0, 1]].forEach(function (L) {
          var w = parseFloat(c["border" + L[0] + "Width"]), t = c["border" + L[0] + "Style"], q = cor(c["border" + L[0] + "Color"]);
          if (!w || !q || t === "none" || t === "hidden") return;
          var m = (L[4] ? -w : w) / 2, x = L[1] + (L[3] ? 0 : m), y = L[2] + (L[3] ? m : 0), d = /dash|dot/.test(t) ? (t === "dotted" ? w : w * 3) * pt : 0;
          gfx.push("q " + q + " RG " + n(w * pt) + " w " + (d ? "[" + n(d) + "] 0 d " : "") + X(x) + " " + Y(y) + " m " + X(x + (L[3] ? b.w : 0)) + " " + Y(y + (L[3] ? 0 : b.h)) + " l S Q");
        });
      }
      if (el.tagName === "LI" && c.display === "list-item" && c.listStyleType === "decimal") marca = el;
      if (el.tagName === "IMG" && el.naturalWidth && b.w && b.h) {
        var f = Math.min(b.w / el.naturalWidth, b.h / el.naturalHeight), cont = /contain|scale-down/.test(c.objectFit);
        var w = cont ? el.naturalWidth * f : b.w, h = cont ? el.naturalHeight * f : b.h, op = c.objectPosition.split(" ").map(parseFloat);
        imgs.push({ el: el, w: w, h: h });
        gfx.push("q " + n(w * pt) + " 0 0 " + n(h * pt) + " " + X(b.x + (b.w - w) * op[0] / 100) + " " + Y(b.y + (b.h - h) * op[1] / 100 + h) + " cm /@" + (imgs.length - 1) + "@ Do Q");
      }
      return true;
    }
    (function andar(el) { if (!elemento(el)) return; for (var f = el.firstChild; f; f = f.nextSibling) { if (f.nodeType === 3) texto(f); else if (f.nodeType === 1) andar(f); } })(folha);
    return { ops: gfx.concat(txt).join("\n"), imgs: imgs };
  }

  function imagem(pdf, im) { // achata sobre branco (o papel) e guarda sem perda, no máximo ~480 dpi
    var el = im.el, w = Math.max(1, Math.min(el.naturalWidth, Math.ceil(im.w * 5))), h = Math.max(1, Math.round(w * im.h / im.w));
    var c = document.createElement("canvas"); c.width = w; c.height = h; var x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high"; x.drawImage(el, 0, 0, w, h);
    var px = x.getImageData(0, 0, w, h).data, l = w * 3 + 1, u = new Uint8Array(l * h), o = 0;
    for (var j = 0; j < h; j++) { u[o++] = 2; for (var i = 0; i < w; i++) for (var q = 0; q < 3; q++) { var p = (j * w + i) * 4 + q; u[o++] = px[p] - (j ? px[p - w * 4] : 0); } }
    var dic = "/Type/XObject/Subtype/Image/Width " + w + "/Height " + h + "/ColorSpace/DeviceRGB/BitsPerComponent 8";
    if (typeof CompressionStream !== "undefined") return pdf.stream(dic + "/DecodeParms<</Predictor 15/Colors 3/Columns " + w + ">>", u);
    var jpg = bytes(c.toDataURL("image/jpeg", .92).split(",")[1]), id = pdf.novo(["<<" + dic + "/Filter/DCTDecode/Length " + jpg.length + ">>\nstream\n", jpg, "\nendstream"]);
    return Promise.resolve(id);
  }

  function info(s) { // proteção: marca de farmácia nunca vai para os metadados, mesmo que venha no título
    s = String(s || "").trim(); return /\ba[\s._-]*f[óo]rmula|farm[áa]cia/i.test(s.normalize("NFC")) ? "" : s;
  }
  function data() {
    var d = new Date(), z = -d.getTimezoneOffset(), p = function (v) { return ("0" + v).slice(-2); }, a = Math.abs(z);
    return "D:" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + (z < 0 ? "-" : "+") + p((a / 60) | 0) + "'" + p(a % 60) + "'";
  }

  function gerar(el, op) {
    op = op || {};
    return preparar().then(function (fontes) {
      return Promise.all(Array.from(el.querySelectorAll("img"), function (i) { return i.decode ? i.decode().catch(function () {}) : null; })).then(function () { return fontes; });
    }).then(function (fontes) {
      var folhas = el.matches(".rx-sheet") ? [el] : Array.from(el.querySelectorAll(".rx-sheet"));
      if (!folhas.length || !folhas[0].getBoundingClientRect().width) throw new Error("A folha da receita não está no documento.");
      ascs = {};
      var doc = { usados: { 400: {}, 500: {}, 700: {} }, extras: [], extraIdx: {} }, pdf = new Pdf(), raiz = pdf.novo(), arvore = pdf.novo(), recursos = pdf.novo(), fRef = "", xRef = "", tarefas = [];
      var pags = folhas.map(function (f) { return lerFolha(f, fontes, doc); });

      // logo: um objeto só, mesmo repetido em todas as páginas
      var vistos = [];
      pags.forEach(function (p) {
        p.imgs.forEach(function (im, i) {
          var ch = im.el.src + "|" + im.w, j = vistos.indexOf(ch);
          if (j < 0) { j = vistos.push(ch) - 1; tarefas.push(imagem(pdf, im).then(function (id) { xRef += "/I" + j + " " + id + " 0 R"; })); }
          p.ops = p.ops.replace("/@" + i + "@", "/I" + j);
        });
      });

      Object.keys(doc.usados).forEach(function (k) {
        var us = Object.keys(doc.usados[k]).map(Number), f = fontes[k]; if (!us.length) return;
        var id = pdf.novo(); fRef += "/F" + k + " " + id + " 0 R";
        tarefas.push(Promise.all([
          pdf.stream("/Length1 " + f.tam, f.ttf, true), pdf.stream("", f.mapa, true),
          pdf.stream("", unicode(us.map(function (u) { return [hex(u, 4), String.fromCharCode(u)]; })))
        ]).then(function (r) {
          var d = pdf.novo("<</Type/FontDescriptor/FontName/" + f.nome + "/Flags 4/FontBBox[" + f.bbox.join(" ") + "]/ItalicAngle 0/Ascent " + Math.round(f.asc * 1000) + "/Descent " + Math.round(f.desc * 1000) + "/CapHeight 708/StemV " + (k === "700" ? 160 : 85) + "/FontFile2 " + r[0] + " 0 R>>");
          var c = pdf.novo("<</Type/Font/Subtype/CIDFontType2/BaseFont/" + f.nome + "/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor " + d + " 0 R/DW 500/W[" + us.map(function (u) { return u + "[" + doc.usados[k][u] + "]"; }).join("") + "]/CIDToGIDMap " + r[1] + " 0 R>>");
          pdf.obj[id - 1] = "<</Type/Font/Subtype/Type0/BaseFont/" + f.nome + "/Encoding/Identity-H/DescendantFonts[" + c + " 0 R]/ToUnicode " + r[2] + " 0 R>>";
        }));
      });

      for (var b = 0; b * 255 < doc.extras.length; b++) (function (b) { // Type3: letras que a fonte não tem
        var gl = doc.extras.slice(b * 255, b * 255 + 255), id = pdf.novo(); fRef += "/X" + b + " " + id + " 0 R";
        tarefas.push(Promise.all(gl.map(function (g, i) {
          return pdf.stream("/Type/XObject/Subtype/Image/ImageMask true/BitsPerComponent 1/Width " + g.w + "/Height " + g.h, g.bits).then(function (im) {
            var W = g.w / EM * 1000, H = g.h / EM * 1000;
            return pdf.stream("", ascii(n(g.larg) + " 0 " + [g.x, g.y, g.x + W, g.y + H].map(n).join(" ") + " d1 q " + n(W) + " 0 0 " + n(H) + " " + n(g.x) + " " + n(g.y) + " cm /M" + i + " Do Q")).then(function (cp) { return [cp, im]; });
          });
        }).concat(pdf.stream("", unicode(gl.map(function (g, i) { return [hex(i + 1, 2), g.txt]; }))))).then(function (r) {
          var uni = r.pop();
          pdf.obj[id - 1] = "<</Type/Font/Subtype/Type3/FontBBox[0 0 0 0]/FontMatrix[.001 0 0 .001 0 0]/FirstChar 1/LastChar " + gl.length + "/Widths[" + gl.map(function (g) { return n(g.larg); }).join(" ") + "]/Encoding<</Type/Encoding/Differences[1" + gl.map(function (g, i) { return "/g" + i; }).join("") + "]>>/CharProcs<<" + r.map(function (c, i) { return "/g" + i + " " + c[0] + " 0 R"; }).join("") + ">>/Resources<</XObject<<" + r.map(function (c, i) { return "/M" + i + " " + c[1] + " 0 R"; }).join("") + ">>>>/ToUnicode " + uni + " 0 R>>";
        }));
      })(b);

      var idsPag = pags.map(function () { return pdf.novo(); });
      pags.forEach(function (p, i) {
        tarefas.push(pdf.stream("", ascii(p.ops)).then(function (c) {
          pdf.obj[idsPag[i] - 1] = "<</Type/Page/Parent " + arvore + " 0 R/MediaBox[0 0 " + A4W + " " + A4H + "]/Resources " + recursos + " 0 R/Contents " + c + " 0 R>>";
        }));
      });
      return Promise.all(tarefas).then(function () {
        pdf.obj[raiz - 1] = "<</Type/Catalog/Pages " + arvore + " 0 R/Lang(pt-BR)/ViewerPreferences<</DisplayDocTitle true/PrintScaling/None>>>>";
        pdf.obj[arvore - 1] = "<</Type/Pages/Count " + idsPag.length + "/Kids[" + idsPag.map(function (i) { return i + " 0 R"; }).join(" ") + "]>>";
        pdf.obj[recursos - 1] = "<</Font<<" + fRef + ">>/XObject<<" + xRef + ">>>>";
        var au = info(op.autor);
        return pdf.blob(raiz, pdf.novo("<</Title<FEFF" + u16(info(op.titulo) || "Receita") + ">" + (au ? "/Author<FEFF" + u16(au) + ">" : "") + "/CreationDate(" + data() + ")>>"));
      });
    });
  }

  window.AFPdf = { preparar: preparar, gerar: gerar };
})();
