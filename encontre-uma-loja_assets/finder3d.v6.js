/* A Fórmula — Encontre uma loja (experiência 3D)
   Motor: MapLibre GL v5 (WebGL, vendorizado) + tiles vetoriais OpenFreeMap (grátis, sem key).
   Vida: abre no globo → voo cinematográfico até o Brasil; pins pulsantes; flyTo inclinado
   (pitch 58° + rotação) ao focar loja; prédios 3D a partir do zoom 14; geolocalização nativa.
   Busca por CEP: ViaCEP (valida) + Nominatim/OSM (geocodifica) → Haversine → 12 mais próximas. */
(function () {
  "use strict";

  var mapEl = document.getElementById("map");
  var railEl = document.getElementById("rail");
  var stateSel = document.getElementById("stateFilter");
  var citySel = document.getElementById("cityFilter");
  var form = document.getElementById("cepForm");
  var cepInput = document.getElementById("cepInput");
  var statusEl = document.getElementById("status");
  var countEl = document.getElementById("count");
  var clearBtn = document.getElementById("clearBtn");
  var geoBtn = document.getElementById("geoBtn");
  if (!mapEl || !railEl || typeof maplibregl === "undefined") return;

  var STORES = [], userMarker = null, activeId = null, introDone = false;

  /* ---------- helpers ---------- */
  function onlyGeo(a) { return a.filter(function (s) { return s.lat && s.lng; }); }
  function haversine(a, b, c, d) {
    var R = 6371, dLat = (c - a) * Math.PI / 180, dLon = (d - b) * Math.PI / 180;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }
  function digits(s) { return (s || "").replace(/\D/g, ""); }
  function waLink(s) {
    var n = digits(s.celular || s.telefone);
    if (!n) return null;
    if (n.length <= 11) n = "55" + n;
    return "https://wa.me/" + n;
  }
  function mapsLink(s) {
    if (s.place_id) return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(s.nome + " A Fórmula") + "&query_place_id=" + s.place_id;
    return "https://www.google.com/maps/search/?api=1&query=" + s.lat + "," + s.lng;
  }
  function status(msg, err) {
    statusEl.textContent = msg || "";
    statusEl.className = "mapx__status" + (err ? " is-error" : "");
  }
  function fmtDist(d) { return d < 1 ? Math.round(d * 1000) + " m" : d.toFixed(1) + " km"; }
  function isSoon(s) { return /em breve/i.test(s.nome || ""); }

  /* ---------- página própria da unidade (v6 — v5 + ícones nos botões do card/popup) ----------
     Existe uma página em /encontre-uma-loja/{slug}/ para TODA unidade aberta — a
     mesma regra do gerador (scripts/build-lojas.mjs usa /em breve/i sobre o nome).
     "Em breve" não tem página de propósito: sem atendimento, a página mentiria.

     DECISÃO DO OPERADOR 2026-08-18: o CARD INTEIRO abre a página da unidade, e o botão
     "Ver a loja" foi REMOVIDO ("não gostei do botão, ficou horrível"). O clique no corpo
     do card navega; os links de dentro (WhatsApp, Como chegar, compartilhar) seguem
     funcionando porque cada um chama event.stopPropagation().
     Consequência aceita: o trilho deixou de servir pra navegar o mapa no clique — quem
     move o mapa agora é o pin, a busca por CEP e os filtros.
     O título continua sendo um <a> de verdade: é o que dá acesso por TECLADO e o que o
     robô de busca segue (um <article> com onclick não é link pra ninguém). */
  var CARD_ABRE_PAGINA = true;

  function pagUnidade(s) {
    return (!isSoon(s) && s.slug) ? "/encontre-uma-loja/" + s.slug : null;
  }
  function shareText(s) {
    return "A Fórmula — " + s.nome +
      (s.endereco ? "\n" + s.endereco : "") +
      (waDisplay(s) ? "\nWhatsApp: " + waDisplay(s) + " — " + waLink(s) : "") +
      (s.lat && s.lng ? "\nComo chegar: " + mapsLink(s) : "");
  }
  /* número exibível (primeiro da lista, sem sobras) */
  function waDisplay(s) {
    var raw = s.celular || s.telefone;
    if (!raw) return null;
    return String(raw).split("|")[0].trim();
  }
  /* título do card: nome + sigla do estado (sem duplicar quando o nome já traz) */
  function cardTitle(s) {
    if (!s.estado || new RegExp("\\b" + s.estado + "\\b").test(s.nome || "")) return s.nome;
    return s.nome + " - " + s.estado;
  }
  var WA_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.297-.497.1-.198.05-.371-.025-.52-.074-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>';
  /* Pino de localização para o botão "Como chegar". No mobile o card tem 216px de área útil
     e os 3 botões com rótulo somavam exatamente 216 — folga zero, e "Como chegar" quebrava em
     2 linhas (medido em 390px). Com o ícone, o rótulo pode sumir no mobile e a ação continua
     legível: pino = rota é convenção, e o aria-label garante o leitor de tela. */
  var PIN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

  /* linha de WhatsApp (ícone + número) no lugar da antiga cidade · UF */
  function phoneLine(s) {
    var num = waDisplay(s), wa = waLink(s);
    if (!num) return s.cidade ? '<p class="railcard__loc">' + s.cidade + (s.estado ? " · " + s.estado : "") + "</p>" : "";
    var inner = WA_ICON + num;
    return '<p class="railcard__loc">' +
      (wa
        ? '<a class="railcard__wanum" href="' + wa + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' + inner + "</a>"
        : '<span class="railcard__wanum">' + inner + "</span>") + "</p>";
  }
  var shareBtn = function (s) {
    return '<button type="button" class="railcard__share" title="Compartilhar unidade" aria-label="Compartilhar unidade" onclick="event.stopPropagation();window.__afShare(' + s.id + ',this)">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"></path></svg></button>';
  };
  window.__afShare = function (id, btn) {
    var s = STORES.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    var txt = shareText(s);
    /* desktop: copiar direto (feedback "Copiado ✓") — share nativo só no mobile */
    var mobile = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent || "");
    if (mobile && navigator.share) { navigator.share({ title: "A Fórmula — " + s.nome, text: txt }).catch(function () {}); return; }
    function done() { if (!btn) return; btn.classList.add("is-copied"); setTimeout(function () { btn.classList.remove("is-copied"); }, 1900); }
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(done, done); }
    else { var t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (_) {} document.body.removeChild(t); done(); }
  };

  /* Raio do cluster de unidades enquadrado junto com a mais próxima (ver rankNearest). */
  var RAIO_CLUSTER_KM = 2;

  /* Todas as unidades são no Brasil — o mapa não sai daqui: abre enquadrado no país e
     nem o zoom-out nem o arrasto mostram o resto do mundo. */
  var BRASIL_BOUNDS = [[-75.5, -34.5], [-32.0, 6.5]];
  var BRASIL_CENTER = [-52.5, -14.8];
  var BRASIL_ZOOM = 3.55;

  /* ---------- mapa ---------- */
  var map = new maplibregl.Map({
    container: mapEl,
    style: "https://tiles.openfreemap.org/styles/positron",
    bounds: BRASIL_BOUNDS,       // já nasce enquadrado no país, sem passar pelo mundo
    fitBoundsOptions: { padding: 24 },
    maxBounds: BRASIL_BOUNDS,
    pitch: 0,
    attributionControl: { compact: true },
    cooperativeGestures: true,
    locale: {
      "CooperativeGesturesHandler.WindowsHelpText": "Use Ctrl + scroll para dar zoom no mapa",
      "CooperativeGesturesHandler.MacHelpText": "Use ⌘ + scroll para dar zoom no mapa",
      "CooperativeGesturesHandler.MobileHelpText": "Use dois dedos para mover o mapa",
      "NavigationControl.ZoomIn": "Aproximar",
      "NavigationControl.ZoomOut": "Afastar",
      "NavigationControl.ResetBearing": "Redefinir orientação para o norte",
      "GeolocateControl.FindMyLocation": "Usar minha localização",
      "GeolocateControl.LocationNotAvailable": "Localização indisponível"
    }
  });
  window.__afMap = map; // debug/inspeção
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
  var geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, showUserLocation: true });
  map.addControl(geo, "bottom-right");
  geo.on("geolocate", function (e) {
    rankNearest(e.coords.latitude, e.coords.longitude, "sua localização");
  });
  geo.on("error", function () {
    status("Não conseguimos acessar sua localização. Autorize no navegador ou busque pelo CEP.", true);
  });
  if (geoBtn) geoBtn.addEventListener("click", function () {
    status("Localizando você…");
    try { geo.trigger(); } catch (_) { status("Não conseguimos acessar sua localização. Autorize no navegador ou busque pelo CEP.", true); }
  });

  map.on("style.load", function () {
    try { map.setProjection({ type: "globe" }); } catch (_) {}
    try {
      map.setSky({
        "sky-color": "#0b3a44", "horizon-color": "#9fd4d9", "fog-color": "#eef6f6",
        "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6,
        "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 6, 0.35, 9, 0]
      });
    } catch (_) {}
    /* água em teal da marca — o positron cru é cinza demais */
    try {
      map.getStyle().layers.forEach(function (l) {
        if (l.type === "fill" && /water/i.test(l.id)) map.setPaintProperty(l.id, "fill-color", "#a7dade");
        if (l.type === "line" && /water/i.test(l.id)) map.setPaintProperty(l.id, "line-color", "#8fcdd3");
      });
      map.setPaintProperty("background", "background-color", "#f4f6f4");
    } catch (_) {}
    /* prédios 3D — tinta teal sutil, entra no zoom 14 */
    try {
      var srcId = null, st = map.getStyle();
      Object.keys(st.sources).forEach(function (k) { if (st.sources[k].type === "vector") srcId = srcId || k; });
      if (srcId) {
        map.addLayer({
          id: "af-3d-buildings", source: srcId, "source-layer": "building",
          type: "fill-extrusion", minzoom: 13.5,
          paint: {
            "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8], 0, "#e2ecec", 60, "#a8ccd0", 160, "#7fb4ba"],
            "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 15, ["coalesce", ["get", "render_height"], 10]],
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": 0.78
          }
        });
      }
    } catch (_) {}
    /* SÓ O BRASIL no mapa: tudo que não é território nacional vira água.
       Pedido do operador em 11/08. A máscara retangular anterior (flancos + teto norte)
       resolvia a África no quadro, mas deixava Peru, Bolívia, Colômbia e Argentina
       desenhados; aqui o recorte é a própria fronteira.
       Por que fronteira de verdade e não retângulo mais fechado: o BRASIL_BOUNDS é quase
       quadrado (aspect 1,004) e a tela não é, então sempre sobra longitude — 16,7° de cada
       lado em 16:9, 30° em 21:9. Fechar o zoom até a largura mandar cortaria 56% da altura
       do país, e maxBounds limita arrasto, não enquadramento. Recortar no polígono é a única
       saída que não corta o Brasil nem deixa vizinho aparecendo.
       Malha oficial do IBGE (v3/malhas/paises/BR), arredondada a 4 decimais (~11 m):
       21 polígonos, ~3.400 vértices, 64 KB — inclui Fernando de Noronha (-32,41) e as
       ilhas oceânicas, que um retângulo em -32,0 apagaria. */
    fetch("encontre-uma-loja_assets/brasil-fronteira.geojson")
      .then(function (r) { return r.json(); })
      .then(function (br) {
        if (!br || !br.coordinates || !br.coordinates.length) return;
        /* Inverso do país: um anel do mundo com cada polígono do Brasil como BURACO.
           Vértices a cada 5° no anel externo — 4 cantos deformam na projeção globo.
           Só o anel externo de cada polígono (ring[0]) entra como buraco: lagoa interna
           do IBGE continua água de verdade, que é o que ela é. */
        var mundo = [], s = 5, x, y;
        for (x = -180; x < 180; x += s) mundo.push([x, -85]);
        for (y = -85; y < 85; y += s) mundo.push([180, y]);
        for (x = 180; x > -180; x -= s) mundo.push([x, 85]);
        for (y = 85; y > -85; y -= s) mundo.push([-180, y]);
        mundo.push([-180, -85]);
        var recorte = [mundo];
        br.coordinates.forEach(function (poly) { recorte.push(poly[0]); });

        map.addSource("af-fora-do-brasil", {
          type: "geojson",
          data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: recorte } }
        });
        /* ⚠️ beforeId obrigatório: este bloco é assíncrono (fetch) e pode chegar DEPOIS do
           load das lojas — sem ele a máscara entra no topo e cobre as unidades. */
        var antes = map.getLayer("af-pin-halo") ? "af-pin-halo" : undefined;
        map.addLayer({
          id: "af-mascara-oceano", type: "fill", source: "af-fora-do-brasil",
          /* opacidade 0.999 de propósito: fill 100% opaco vai pra passada "opaque" e os
             rótulos (passada translucent, sem depth test) atravessam por cima — os nomes
             dos países ficavam visíveis sobre a máscara. Abaixo de 1 o fill entra na mesma
             passada dos símbolos, onde a ordem do estilo é respeitada.
             Gate por zoom (decisão do operador em 11/08): "só o Brasil" é sobre a vista de
             PAÍS. Em Foz do Iguaçu no z11 a máscara pintava Paraguai e Argentina de água e a
             cidade terminava no talho da fronteira — no zoom de rua o vizinho real informa
             mais do que atrapalha. Some entre z6 e z7,5, que é acima de qualquer
             enquadramento de país (o mais fechado medido foi 4,34 em 3440x1440). */
          paint: {
            "fill-color": "#a7dade",
            "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.999, 7.5, 0]
          }
        }, antes);
        /* ...e os RÓTULOS ainda passam por cima: símbolo é desenhado sem depth test, então
           "Peru", "Lima" e "Bolivia" flutuavam na água mesmo com o país coberto. `within`
           na fronteira é o que de fato resolve — e agora o critério é "está no Brasil",
           não "está na janela". Só nas layers de PONTO (país/estado/cidade/aeroporto/nome
           de água): as de linha (rodovia, curso de água) cruzam a fronteira e `within` as
           apagaria inteiras. */
        var BR_POLY = { type: "MultiPolygon", coordinates: br.coordinates };
        var filtrosOriginais = {};
        map.getStyle().layers.forEach(function (l) {
          if (l.type !== "symbol") return;
          if (!/^(label_|water_name|airport)/.test(l.id)) return;
          try { filtrosOriginais[l.id] = map.getFilter(l.id) || null; } catch (_) { return; }
          /* rótulo em português: o positron cai em `name_en` no fallback, e era por isso que
             o país aparecia como "Brazil" no meio do mapa. As tiles têm `name:pt` ("Brasil"),
             só não era a primeira escolha. Cidade brasileira já vinha certa por não ter
             name_en — o país tinha. Mantém o ramo de escrita não-latina intacto. */
          try {
            map.setLayoutProperty(l.id, "text-field", [
              "case", ["has", "name:nonlatin"],
              ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]],
              ["coalesce", ["get", "name:pt"], ["get", "name"], ["get", "name:latin"], ["get", "name_en"]]
            ]);
          } catch (_) {}
        });
        /* Recorte dos rótulos, casado com o gate da máscara acima. `filter` NÃO aceita
           expressão de zoom no MapLibre, então o liga/desliga vem de um handler no limiar —
           não de uma interpolação. Ganho de desempenho junto: acima do limiar o `within` de
           ~3.400 vértices deixa de ser avaliado por símbolo, e é justamente no zoom de rua
           que há mais rótulo na tela. */
        var LIMIAR_RECORTE = 7.2; // meio da faixa 6→7,5 em que a máscara desaparece
        var recorteLigado = null;
        function recortarRotulos(ligar) {
          if (ligar === recorteLigado) return; // só mexe na virada, não a cada frame de zoom
          recorteLigado = ligar;
          Object.keys(filtrosOriginais).forEach(function (id) {
            var f = filtrosOriginais[id];
            try {
              map.setFilter(id, ligar ? (f ? ["all", f, ["within", BR_POLY]] : ["within", BR_POLY]) : f);
            } catch (_) {}
          });
        }
        recortarRotulos(map.getZoom() < LIMIAR_RECORTE);
        map.on("zoom", function () { recortarRotulos(map.getZoom() < LIMIAR_RECORTE); });
      })
      .catch(function () { /* sem máscara o mapa ainda funciona: degrada, não quebra */ });
  });

  /* voo de abertura: aproximação DENTRO do Brasil (não parte mais do globo do mundo).
     No fim, o zoom do enquadramento vira o piso: afastar não devolve o resto do mundo.
     O piso é calculado (não fixo) porque depende da altura do mapa — no celular ele é
     empilhado com ~60svh e o mesmo zoom não caberia. */
  function padBrasil() {
    /* padding proporcional: no mobile o mapa é uma faixa e padding fixo de desktop
       espremia o enquadramento a ponto de devolver o globo inteiro */
    var c = map.getContainer();
    var flutua = c.clientWidth > 760; // desktop = painel e trilho sobrepõem o mapa
    var v = Math.min(80, Math.round(c.clientHeight * 0.08));
    var h = Math.min(60, Math.round(c.clientWidth * 0.05));
    var pad = { top: v, bottom: flutua ? Math.min(180, Math.round(c.clientHeight * 0.2)) : v, left: h, right: h };
    if (!flutua) return pad; // mobile empilha: nada sobrepõe, nada a reservar
    /* ⚠️ Conhecido e DELIBERADO: o trilho de unidades mede 256px e o 20% reserva 172, então a
       ponta do Rio Grande do Sul fica ~60px atrás dos cards (medido em 1440; é assim desde
       antes de 11/08, não é regressão). Reservar a altura real do trilho foi testado e
       rejeitado: derruba o país de 546px pra 419px de largura (-23%) mesmo cedendo o topo
       ocioso. Esconder a ponta do Chuí custa menos que encolher o país inteiro. */
    /* 🔴 Reservar à ESQUERDA o que o painel REALMENTE ocupa, medido no DOM — não um palpite.
       O `min(60px, 5%)` era chute: o .mapx__panel tem 400px e sua borda direita fica a 443px
       do mapa, então em 1440 o Acre e Cruzeiro do Sul ficavam ATRÁS do painel (em 1920 o país
       escapava por poucos px — o defeito só aparecia na janela menor). Medir em vez de fixar
       também sobrevive a mudança de CSS no painel.
       ⚠️ Só a esquerda. Eu também tentei reservar a altura real do trilho (256px em vez dos
       172px que o 20% dá) e foi um erro medido: a ponta sul JÁ estava livre dele (555 contra
       604 em 1440), e a reserva extra derrubou o zoom de 3,41 pra 2,85 — o país encolheu 1,5×
       pra resolver um problema que não existia. O 20% da altura fica como está. */
    var box = c.getBoundingClientRect();
    var painel = document.querySelector(".mapx__panel");
    if (painel) {
      var p = painel.getBoundingClientRect();
      if (p.width) pad.left = Math.max(pad.left, Math.round(p.right - box.left) + 16);
    }
    /* teto de 45%: padding que engole o contêiner faz o cameraForBounds devolver zoom
       absurdo (ou NaN) e o mapa volta pro globo. */
    pad.left = Math.min(pad.left, Math.round(c.clientWidth * 0.45));
    return pad;
  }
  /* Câmera do país NESTE contêiner. Substitui o BRASIL_ZOOM fixo, que era largo demais em
     desktop: 3,55 abria de lon -128 a +20,5 — Cuba e Bahamas no quadro, o Brasil em ~20% da
     tela e os pins do Nordeste empilhados. O zoom certo depende da largura E da altura, então
     tem que ser calculado (~4,15 em 1920x1080, ~4,55 em 3440x1440, mais fechado no mobile).
     ⚠️ Antes daqui o fit era calculado e logo descartado por um `setZoom(z)` que restaurava o
     zoom largo — o fit só servia pra derivar o piso. Agora ele é o enquadramento de verdade. */
  function camBrasil() {
    var cam = null;
    try { cam = map.cameraForBounds(BRASIL_BOUNDS, { padding: padBrasil() }); } catch (_) {}
    return cam && isFinite(cam.zoom) ? cam : { center: BRASIL_CENTER, zoom: BRASIL_ZOOM };
  }
  function travarNoBrasil() {
    var cam = camBrasil();
    map.jumpTo({ center: cam.center, zoom: cam.zoom });
    map.setMinZoom(cam.zoom - 0.05); // o enquadramento vira o piso: afastar não devolve o mundo
  }
  function intro() {
    if (introDone) return; introDone = true;
    var cam = camBrasil();
    map.flyTo({ center: cam.center, zoom: cam.zoom, pitch: 0, bearing: 0, duration: 3000, essential: true });
    map.once("moveend", function () { travarNoBrasil(); window.__mapReady = true; });
  }
  map.on("load", function () { setTimeout(intro, 650); });
  /* o pulso dos pins repinta o mapa continuamente e pode segurar o evento "load" —
     fallback garante o voo de abertura mesmo assim */
  setTimeout(intro, 3000);

  /* Redimensionar / girar o aparelho: a câmera do país e o piso de zoom saem do contêiner,
     e antes disto eram calculados uma única vez no load. Medido em 11/08: girando de
     390x844 pra paisagem o zoom ficava em 2,535 quando o contêiner pedia 2,986 — o país
     continuava inteiro no quadro, mas frouxo, e o piso seguia preso ao valor do retrato.
     ⚠️ Só re-enquadra quem AINDA está na vista de país: se a pessoa deu zoom numa unidade,
     mexer na câmera seria arrancá-la de onde ela está — nesse caso corrige só o piso, e
     apenas pra baixo, pra ninguém ficar travado acima do que o novo contêiner precisa. */
  var reajuste;
  function aoRedimensionar() {
    if (!introDone) return;
    clearTimeout(reajuste);
    reajuste = setTimeout(function () {
      var cam = camBrasil();
      if (!isFinite(cam.zoom)) return;
      if (map.getZoom() <= map.getMinZoom() + 0.35) {
        map.jumpTo({ center: cam.center, zoom: cam.zoom });
        map.setMinZoom(cam.zoom - 0.05);
      } else {
        map.setMinZoom(Math.min(map.getMinZoom(), cam.zoom - 0.05));
      }
    }, 220); // debounce: arrastar a borda da janela dispara resize a cada frame
  }
  window.addEventListener("resize", aoRedimensionar);
  window.addEventListener("orientationchange", aoRedimensionar);

  /* ---------- pins (WebGL circle layers — projetam perfeito no globo e no 3D) ---------- */
  var styleReady = false, pinsReady = false;
  map.on("style.load", function () { styleReady = true; tryPins(); });

  function pinGeojson(arr) {
    return {
      type: "FeatureCollection",
      features: onlyGeo(arr).map(function (s) {
        return { type: "Feature", geometry: { type: "Point", coordinates: [s.lng, s.lat] }, properties: { id: s.id } };
      })
    };
  }

  function tryPins() {
    if (pinsReady || !styleReady || !STORES.length) return;
    pinsReady = true;
    map.addSource("af-stores", { type: "geojson", data: pinGeojson(STORES) });
    map.addLayer({
      id: "af-pin-halo", source: "af-stores", type: "circle",
      paint: {
        "circle-radius": 8, "circle-color": "#008896", "circle-opacity": 0.35, "circle-pitch-alignment": "map",
        /* Transição 0 porque quem interpola é o pulso, que já calcula o valor do quadro —
           os 300ms padrão só empilhariam uma segunda interpolação sobre a primeira.
           ⚠️ NÃO resolve a repintura contínua, e isto está medido (11/08): com transição 0
           registrada e confirmada por getPaintProperty, os renders seguiram em ~130/s e
           style.hasTransitions() seguiu true. A prova por eliminação foi outra — neutralizar
           as CHAMADAS do pulso derruba de 144/s pra 0/s. Ou seja: mapa com animação repinta
           na taxa do monitor, ponto. É custo de animação, não defeito. O que dá pra cortar
           é QUANDO ela roda (fora da viewport, reduced-motion) e quantas escritas por
           segundo ela faz — ver o pulso adiante. */
        "circle-radius-transition": { duration: 0, delay: 0 },
        "circle-opacity-transition": { duration: 0, delay: 0 }
      }
    });
    map.addLayer({
      id: "af-pin-dot", source: "af-stores", type: "circle",
      paint: {
        "circle-radius": 9, "circle-color": "#008896",
        "circle-stroke-width": 2.5, "circle-stroke-color": "#ffffff",
        "circle-pitch-alignment": "viewport"
      }
    });
    /* folha A Fórmula dentro de cada pin */
    map.loadImage("encontre-uma-loja_assets/folha-af.webp").then(function (res) {
      if (!map.hasImage("af-leaf")) map.addImage("af-leaf", res.data, { pixelRatio: 2 });
      map.addLayer({
        id: "af-pin-leaf", source: "af-stores", type: "symbol",
        layout: {
          "icon-image": "af-leaf", "icon-size": 0.48,
          "icon-allow-overlap": true, "icon-ignore-placement": true,
          "icon-pitch-alignment": "viewport", "icon-rotation-alignment": "viewport"
        }
      });
      if (leafFilter) map.setFilter("af-pin-leaf", leafFilter);
    }).catch(function () {});
    ["af-pin-dot", "af-pin-leaf"].forEach(function (layer) {
      map.on("click", layer, function (e) {
        var id = e.features[0].properties.id;
        var s = STORES.filter(function (x) { return x.id === id; })[0];
        if (s) focusStore(s, true);
      });
      map.on("mouseenter", layer, function () { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", layer, function () { map.getCanvas().style.cursor = ""; });
    });
    iniciarPulso();
  }

  /* Pulso do halo — a "respiração" do mapa.
     Medido em 11/08: o rAF cru escrevia 2 paint properties por quadro, ~288 escritas/s a
     144Hz, e o mapa repintava a 131–144/s **parado**. Três freios, nenhum muda o visual:
     - teto de ~30fps: o ciclo é de 2,4s, 30 quadros descrevem a respiração igual. Corta as
       escritas de ~288/s pra ~60/s. ⚠️ Isto reduz o trabalho de JS, NÃO a taxa de repintura:
       enquanto a animação existe o MapLibre repinta na taxa do monitor (medido, ver a nota
       da transição no af-pin-halo). Quem quiser o repaint em zero tem que parar a animação.
     - fora da viewport não anima, via IntersectionObserver. Vale no celular, onde a página é
       longa; em desktop 1440x860 o mapa tem 860px numa página de 1254px e nunca sai do
       viewport — testei e o IO diz "visível" com razão, o cenário é que não existe ali.
     - prefers-reduced-motion: halo estático, sem laço nenhum.
     Aba em background já é coberta pelo próprio rAF, que não dispara ali. */
  var pulsoAtivo = false, pulsoNaTela = true, ultimoPulso = 0, semAnimacao = false;
  try { semAnimacao = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) {}

  function iniciarPulso() {
    if (semAnimacao) { // respeita quem pediu menos movimento: halo parado, no meio do ciclo
      try {
        map.setPaintProperty("af-pin-halo", "circle-radius", 12);
        map.setPaintProperty("af-pin-halo", "circle-opacity", 0.28);
      } catch (_) {}
      return;
    }
    if (pulsoAtivo) return;
    pulsoAtivo = true;
    requestAnimationFrame(pulse);
  }
  function pulse(now) {
    if (!pulsoAtivo) return;              // parou: não reagenda, o laço morre
    requestAnimationFrame(pulse);
    if (!pinsReady || !pulsoNaTela) return;
    if (now - ultimoPulso < 33) return;   // ~30fps
    ultimoPulso = now;
    var t = (now % 2400) / 2400;
    try {
      map.setPaintProperty("af-pin-halo", "circle-radius", 7 + t * 20);
      map.setPaintProperty("af-pin-halo", "circle-opacity", 0.5 * (1 - t));
    } catch (_) {}
  }
  try {
    new IntersectionObserver(function (entradas) {
      pulsoNaTela = entradas.some(function (e) { return e.isIntersecting; });
      if (pulsoNaTela) { if (pinsReady) iniciarPulso(); } else { pulsoAtivo = false; }
    }, { threshold: 0 }).observe(map.getContainer());
  } catch (_) { /* sem IO o pulso segue como antes: degrada, não quebra */ }

  function paintActive() {
    if (!pinsReady) return;
    var col = activeId != null
      ? ["case", ["==", ["get", "id"], activeId], "#4FB6C0", "#008896"] : "#008896";
    var rad = activeId != null
      ? ["case", ["==", ["get", "id"], activeId], 12, 9] : 9;
    map.setPaintProperty("af-pin-dot", "circle-color", col);
    map.setPaintProperty("af-pin-dot", "circle-radius", rad);
    if (map.getLayer("af-pin-leaf")) {
      var sz = activeId != null
        ? ["case", ["==", ["get", "id"], activeId], 0.64, 0.48] : 0.48;
      map.setLayoutProperty("af-pin-leaf", "icon-size", sz);
    }
  }

  function popupFor(s, dist) {
    var wa = waLink(s);
    return new maplibregl.Popup({ offset: 22, closeButton: true, className: "af-pop", maxWidth: "290px" })
      .setLngLat([s.lng, s.lat])
      .setHTML(
        '<div class="af-pop__in"><strong>' +
        (pagUnidade(s)
          ? '<a class="railcard__link" href="' + pagUnidade(s) + '">' + cardTitle(s) + "</a>"
          : cardTitle(s)) + "</strong>" +
        '<span class="af-pop__loc">' + (s.cidade || "") + (dist != null ? " — " + fmtDist(dist) : "") + "</span>" +
        phoneLine(s) +
        (s.endereco ? "<p>" + s.endereco + "</p>" : "") +
        '<div class="af-pop__acts">' +
        (isSoon(s)
          ? '<span class="railcard__soon">Em breve</span>' +
            (wa ? '<a class="wa" href="' + wa + '" target="_blank" rel="noopener">WhatsApp</a>' : "")
          : '<a class="rota" href="' + mapsLink(s) + '" target="_blank" rel="noopener" aria-label="Como chegar">' + PIN_ICON + '<span class="railcard__rot">Como chegar</span></a>' +
            (wa ? '<a class="wa" href="' + wa + '" target="_blank" rel="noopener">' + WA_ICON + '<span>WhatsApp</span></a>' : "") +
            shareBtn(s)) + "</div></div>"
      );
  }

  var openPopup = null;
  function focusStore(s, fly) {
    activeId = s.id;
    paintActive();
    document.querySelectorAll(".railcard.is-active").forEach(function (c) { c.classList.remove("is-active"); });
    var card = railEl.querySelector('[data-id="' + s.id + '"]');
    if (card) { card.classList.add("is-active"); card.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); }
    if (openPopup) openPopup.remove();
    var dist = card && card.getAttribute("data-dist") ? parseFloat(card.getAttribute("data-dist")) : null;
    openPopup = popupFor(s, dist).addTo(map);
    if (fly !== false) {
      map.flyTo({
        center: [s.lng, s.lat], zoom: 15.6, pitch: 58,
        bearing: (s.id % 2 ? -24 : 24),
        duration: 2600, essential: true
      });
    }
  }

  /* ---------- trilho de cards ---------- */
  function railCard(s, dist) {
    var wa = waLink(s);
    var el = document.createElement("article");
    el.className = "railcard";
    el.setAttribute("data-id", s.id);
    if (dist != null) el.setAttribute("data-dist", dist);
    var pag = pagUnidade(s);
    // Título é link de verdade (acesso por teclado + rastreável). stopPropagation pra
    // não disparar DUAS navegações: a do <a> e a do clique no card.
    var titulo = pag
      ? '<a class="railcard__link" href="' + pag + '" onclick="event.stopPropagation()">' + cardTitle(s) + "</a>"
      : cardTitle(s);
    el.innerHTML =
      '<div class="railcard__top"><h3>' + titulo + "</h3>" +
      (dist != null ? '<span class="railcard__dist">' + fmtDist(dist) + "</span>" : "") + "</div>" +
      phoneLine(s) +
      (s.endereco ? '<p class="railcard__addr">' + s.endereco + "</p>" : "") +
      '<div class="railcard__acts">' +
      (isSoon(s)
        ? '<span class="railcard__soon">Em breve</span>' +
          (wa ? '<a class="wa" href="' + wa + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">WhatsApp</a>' : "")
        : '<a class="rota" href="' + mapsLink(s) + '" target="_blank" rel="noopener" aria-label="Como chegar" onclick="event.stopPropagation()">' + PIN_ICON + '<span class="railcard__rot">Como chegar</span></a>' +
          (wa ? '<a class="wa" href="' + wa + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' + WA_ICON + '<span>WhatsApp</span></a>' : "") +
          shareBtn(s)) +
      "</div>";
    el.addEventListener("click", function () {
      if (CARD_ABRE_PAGINA && pag) { window.location.href = pag; return; }
      focusStore(s, true);
    });
    return el;
  }

  function renderRail(arr, dists) {
    railEl.innerHTML = "";
    arr.forEach(function (s, i) { railEl.appendChild(railCard(s, dists ? dists[i] : null)); });
    railEl.scrollLeft = 0;
    countEl.textContent = (STORES.length && arr.length === STORES.length) ? "" : arr.length + (arr.length === 1 ? " unidade" : " unidades");
  }

  var leafFilter = null;
  function setVisibleMarkers(arr) {
    if (!pinsReady) return;
    var ids = onlyGeo(arr).map(function (s) { return s.id; });
    var f = ["in", ["get", "id"], ["literal", ids]];
    map.setFilter("af-pin-halo", f);
    map.setFilter("af-pin-dot", f);
    leafFilter = f;
    if (map.getLayer("af-pin-leaf")) map.setFilter("af-pin-leaf", f);
  }

  function fitTo(arr, opts) {
    var pts = onlyGeo(arr);
    if (!pts.length) return;
    if (pts.length === 1) { map.flyTo({ center: [pts[0].lng, pts[0].lat], zoom: 14.5, pitch: 45, duration: 2200 }); return; }
    var b = new maplibregl.LngLatBounds();
    pts.forEach(function (s) { b.extend([s.lng, s.lat]); });
    map.fitBounds(b, Object.assign({ padding: { top: 130, bottom: 240, left: 60, right: 60 }, pitch: 0, bearing: 0, maxZoom: 12.5, duration: 2000 }, opts || {}));
  }

  /* ---------- filtros ---------- */
  function currentFilter() {
    var st = stateSel.value, ci = citySel.value;
    return STORES.filter(function (s) { return (!st || s.estado === st) && (!ci || s.cidade === ci); });
  }
  function populateCities() {
    var st = stateSel.value, seen = {};
    STORES.forEach(function (s) { if ((!st || s.estado === st) && s.cidade) seen[s.cidade] = 1; });
    var list = Object.keys(seen).sort(function (a, b) { return a.localeCompare(b, "pt"); });
    citySel.innerHTML = '<option value="">Todas as cidades</option>';
    list.forEach(function (c) { var o = document.createElement("option"); o.value = c; o.textContent = c; citySel.appendChild(o); });
    citySel.disabled = !list.length;
  }
  function applyFilter() {
    var arr = currentFilter();
    renderRail(arr);
    setVisibleMarkers(arr);
    fitTo(arr);
    status("");
  }
  stateSel.addEventListener("change", function () { populateCities(); applyFilter(); });
  citySel.addEventListener("change", applyFilter);
  clearBtn.addEventListener("click", function () {
    stateSel.value = ""; populateCities(); citySel.value = ""; cepInput.value = "";
    if (userMarker) { userMarker.remove(); userMarker = null; }
    if (openPopup) { openPopup.remove(); openPopup = null; }
    applyFilter();
    /* volta pro MESMO enquadramento da abertura — com o zoom fixo, "Limpar" devolvia o quadro
       largo mesmo depois de a abertura ter sido corrigida */
    var cam = camBrasil();
    map.flyTo({ center: cam.center, zoom: cam.zoom, pitch: 0, bearing: 0, duration: 2400 });
  });

  /* ---------- mais próximas (CEP ou geolocalização) ---------- */
  function rankNearest(lat, lng, label, opts) {
    // Ordena a rede inteira por distância. Filtrar pelo estado do CEP escondia a loja mais próxima quando ela
    // fica do outro lado da divisa (Curitiba recebia Foz, a 534 km, em vez de Florianópolis, a 251 km).
    var ranked = onlyGeo(STORES).map(function (s) { return { s: s, d: haversine(lat, lng, s.lat, s.lng) }; })
      .sort(function (a, b) { return a.d - b.d; });
    ranked = ranked.slice(0, 12);
    // Loja aberta vem antes de "Em breve": a primeira da lista é a que o mapa enquadra.
    ranked = ranked.filter(function (r) { return !isSoon(r.s); }).concat(ranked.filter(function (r) { return isSoon(r.s); }));
    stateSel.value = ""; citySel.value = ""; populateCities();
    renderRail(ranked.map(function (r) { return r.s; }), ranked.map(function (r) { return r.d; }));
    setVisibleMarkers(ranked.map(function (r) { return r.s; }));
    if (userMarker) userMarker.remove();
    var uel = document.createElement("div");
    uel.className = "upin";
    uel.innerHTML = '<span class="upin__pulse"></span><span class="upin__dot"></span>';
    userMarker = new maplibregl.Marker({ element: uel, anchor: "center" }).setLngLat([lng, lat]).addTo(map);
    if (opts && opts.exact) {
      /* CEP: enquadra o ponto do CEP JUNTO com a unidade mais próxima.
         Antes era flyTo(zoom 15.4) no ponto exato — e o quadro final não tinha loja
         nenhuma: com a unidade a 3,5 km, o mapa parava numa rua vazia (medido em
         07/08/2026, CEP 01310-100: 0 lojas visíveis no fim do voo). O maxZoom mantém o
         nível de rua quando a loja é pertinho; quando é longe, abre o suficiente p/ caber. */
      var bx = new maplibregl.LngLatBounds().extend([lng, lat]);
      var maisProxima = ranked[0];
      var noQuadro = [];
      if (maisProxima) {
        /* A mais próxima sempre entra. Depois, até 4 vizinhas — mas só as que estiverem
           dentro do RAIO_CLUSTER_KM DELA (não do CEP): é o cluster ao redor da loja, não
           as 5 mais próximas de você. Sem esse corte, uma unidade a 40 km entraria no
           quadro e obrigaria o mapa a abrir demais, escondendo a rua que interessa.

           Por que 2 km e não 1: medindo a rede inteira, só 2 unidades têm vizinha a ≤1 km (o par
           de Brasília, e uma delas é "Em Breve"). A 2 km entram Feira de Santana (1,43) e
           as 5 de Maceió (1,49–1,89) — 10% da rede, nas cidades onde a pessoa de fato
           escolhe entre unidades. Medido em 07/08/2026 sobre encontre-uma-loja_assets/lojas.json. */
        noQuadro.push(maisProxima);
        for (var k = 1; k < ranked.length && noQuadro.length < 5; k++) {
          var dCluster = haversine(maisProxima.s.lat, maisProxima.s.lng, ranked[k].s.lat, ranked[k].s.lng);
          if (dCluster <= RAIO_CLUSTER_KM) noQuadro.push(ranked[k]);
        }
        noQuadro.forEach(function (r) { bx.extend([r.s.lng, r.s.lat]); });
      }
      var estreito = window.matchMedia && window.matchMedia("(max-width:760px)").matches;
      map.fitBounds(bx, {
        padding: estreito
          ? { top: 90, bottom: 90, left: 40, right: 40 }
          : { top: 140, bottom: 250, left: 70, right: 70 },
        maxZoom: 15.4, pitch: 48, bearing: 0, duration: 4600, essential: true
      });
    } else {
      var b = new maplibregl.LngLatBounds().extend([lng, lat]);
      ranked.slice(0, 4).forEach(function (r) { b.extend([r.s.lng, r.s.lat]); });
      map.fitBounds(b, { padding: { top: 140, bottom: 250, left: 70, right: 70 }, pitch: 38, bearing: -12, maxZoom: 13.5, duration: 2800 });
    }
    status("Mostrando as " + ranked.length + " unidades mais próximas de " + label + ".");
    revelarLista();
  }

  /* Mobile (≤760px, onde o rail vira position:relative e cai ABAIXO do mapa): depois de
     buscar por CEP ou geolocalização, traz a lista pro campo de visão. Sem isso a pessoa
     digita o CEP, o mapa voa, e o resultado — as lojas e as distâncias — fica fora da tela.
     No desktop o rail já é overlay sobre o mapa, então não faz nada. */
  function revelarLista() {
    if (!window.matchMedia || !window.matchMedia("(max-width:760px)").matches) return;
    var alvo = (railEl && railEl.closest && railEl.closest(".mapx__railwrap")) || railEl;
    if (!alvo) return;
    var suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // block:"end" e não "start": o rail é uma faixa horizontal baixa (~190px). Alinhado ao
    // topo, ele fica espremido sob o header fixo e o resto da tela vira rodapé. Alinhado ao
    // fim, o mapa continua visível em cima e a lista entra embaixo — leitura de app de mapa.
    setTimeout(function () {
      try { alvo.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "end" }); }
      catch (_) { alvo.scrollIntoView(); }
    }, 450);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var cep = digits(cepInput.value);
    if (cep.length !== 8) { status("Digite um CEP válido com 8 dígitos.", true); return; }
    status("Localizando você no mapa…");
    /* 1) AwesomeAPI: coordenada precisa (nível de rua) direto do CEP */
    fetch("https://cep.awesomeapi.com.br/json/" + cep)
      .then(function (r) { return r.json(); })
      .then(function (a) {
        var lat = parseFloat(a && a.lat), lng = parseFloat(a && a.lng);
        if (isFinite(lat) && isFinite(lng) && lat !== 0 && lng !== 0) {
          rankNearest(lat, lng, a.city || "você", { exact: true });
          return;
        }
        throw new Error("sem-coords");
      })
      .catch(function () {
        /* 2) fallback: ViaCEP (valida) + Nominatim (geocodifica) */
        fetch("https://viacep.com.br/ws/" + cep + "/json/")
          .then(function (r) { return r.json(); })
          .then(function (via) {
            if (via.erro) throw new Error("cep");
            var q = [via.logradouro, via.bairro, via.localidade, via.uf, "Brasil"].filter(Boolean).join(", ");
            return fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=" + encodeURIComponent(q))
              .then(function (r) { return r.json(); })
              .then(function (geo) {
                if (geo.length) return { geo: geo, via: via };
                return fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=" + encodeURIComponent(via.localidade + ", " + via.uf + ", Brasil"))
                  .then(function (r) { return r.json(); }).then(function (g2) { return { geo: g2, via: via }; });
              });
          })
          .then(function (res) {
            if (!res.geo || !res.geo.length) throw new Error("geo");
            rankNearest(parseFloat(res.geo[0].lat), parseFloat(res.geo[0].lon), res.via.localidade || "você", { exact: true });
          })
          .catch(function () { status("Não conseguimos localizar esse CEP agora. Tente filtrar por estado e cidade.", true); });
      });
  });

  /* ---------- boot ---------- */
  fetch("encontre-uma-loja_assets/lojas.json")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      STORES = data;
      // espaço sobrando no cadastro criava a mesma cidade duas vezes no filtro (João Pessoa)
      STORES.forEach(function (s) { for (var k in s) if (typeof s[k] === "string") s[k] = s[k].trim(); });
      var states = {};
      STORES.forEach(function (s) { if (s.estado) states[s.estado] = 1; });
      Object.keys(states).sort().forEach(function (st) {
        var o = document.createElement("option"); o.value = st; o.textContent = st; stateSel.appendChild(o);
      });
      populateCities();
      tryPins();
      renderRail(STORES);
    })
    .catch(function () { railEl.innerHTML = '<p class="mapx__empty">Não foi possível carregar as unidades.</p>'; });
})();
