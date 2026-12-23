/* Banner do A Fórmula Mais: só o traçado do "+" oficial, em linha fina, no espaço livre ao lado do médico.
   A foto não é tocada. Sem WebGL fica só a foto; com "reduzir movimento" o traçado aparece parado.
   Fonte: scripts/hero-3d/mais.js (esbuild). */
import { WebGLRenderer, Scene, PerspectiveCamera, Group } from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
const cena = document.querySelector(".pl-cena"), img = cena && cena.querySelector("img");
const titulo = document.querySelector(".pl-hero h1 span span");
const PECAS = [ /* contornos do arquivo oficial do logo */
  { d: "M891.44,134.56c-1.23,6.49-8.21,11.77-15.55,11.77h-28.09c-.72,0-1.41.52-1.53,1.16l-4.66,24.52c-1.24,6.49-8.21,11.76-15.56,11.76h0c-7.35,0-12.32-5.27-11.09-11.76l4.18-21.96h13.75c8.25,0,16.11-6,17.51-13.38l2.64-13.87h27.33C887.71,122.8,892.68,128.08,891.44,134.56Z", cor: "#074349", z: 0 },
  { d: "M855.56,98.85l-4.55,23.95-2.57,13.49c-1.23,6.49-8.21,11.76-15.55,11.76h-42.73c-7.35,0-12.31-5.27-11.08-11.76,1.23-6.48,8.21-11.76,15.55-11.76h28.09c.72,0,1.41-.52,1.54-1.16l4.66-24.52c1.23-6.49,8.21-11.77,15.55-11.77S856.79,92.36,855.56,98.85Z", cor: "#008896", z: 0 }];
const CX = 835.2, CY = 135.4, ALT = 97;                                              /* centro e altura do "+" no arquivo */
const LUGAR = { d: { rosto: .76, y: .255, h: .22 }, m: { x: .845, y: .13, h: .115 } };  /* fração da foto */
function monta() {
  const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let R; try { R = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" }); } catch (_) { return; }
  R.setClearColor(0, 0); const cv = R.domElement; cv.setAttribute("aria-hidden", "true");
  const S = new Scene(), cam = new PerspectiveCamera(24, 1, 10, 9000), g = new Group(), ler = new SVGLoader(); S.add(g);
  const linhas = PECAS.map(p => {
    const c = ler.parse('<svg xmlns="http://www.w3.org/2000/svg"><path d="' + p.d + '"/></svg>').paths[0].subPaths[0], v = [];
    c.getPoints(14).forEach(q => { const x = q.x - CX, y = CY - q.y, n = v.length; if (!n || Math.hypot(x - v[n - 3], y - v[n - 2]) > .02) v.push(x, y, p.z); });
    v.push(v[0], v[1], v[2]);
    const geo = new LineGeometry(); geo.setPositions(v);
    const l = new Line2(geo, new LineMaterial({ color: p.cor, linewidth: 1.25, transparent: true, dashed: true, depthTest: false })); l.computeLineDistances();
    let t = 0; for (let i = 3; i < v.length; i += 3) t += Math.hypot(v[i] - v[i - 3], v[i + 1] - v[i - 2]); l.userData.t = t; g.add(l); return l;
  });
  let W = 0, H = 0, q = 0, ult = 0, s = parado ? 9 : 0, vis = true, morto = false, mx = 0, my = 0, sx = 0, sy = 0;
  function mede() {
    const r = cena.getBoundingClientRect(); if (!r.width) return; W = r.width; H = r.height; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H, false);
    cam.aspect = W / H; cam.position.z = H / 2 / Math.tan(cam.fov * Math.PI / 360); cam.updateProjectionMatrix(); linhas.forEach(l => l.material.resolution.set(W, H));
  }
  function desenha() {
    if (!W || !img.naturalWidth) return;
    const e = Math.max(W / img.naturalWidth, H / img.naturalHeight), op = getComputedStyle(img).objectPosition.split(" ").map(parseFloat), w = img.naturalWidth * e, h = img.naturalHeight * e;
    const L = LUGAR[/-m\.webp/.test(img.currentSrc) ? "m" : "d"], ox = (W - w) * op[0] / 100, oy = (H - h) * op[1] / 100;
    sx += (mx - sx) * .05; sy += (my - sy) * .05;
    let x = ox + L.x * w, a = L.h * h;
    if (L.rosto) { const t = titulo ? titulo.getBoundingClientRect().right - cena.getBoundingClientRect().left : 0, r = ox + L.rosto * w, vao = r - t; x = t + vao / 2; a = Math.min(a, vao * .56); }  /* no meio do vão entre o título e o rosto */
    g.visible = a > 40; g.position.set(x - W / 2 + sx * 4, H / 2 - oy - L.y * h + Math.sin(s * .7) * 3 + sy * 3, 0); g.scale.setScalar(a / ALT);
    /* nunca gira: o desenho do logo fica sempre exato; só o conjunto flutua */
    linhas.forEach((l, i) => { const k = Math.min(1, Math.max(0, (s - .3 - i * .35) / 1.8)), f = 1 - Math.pow(1 - k, 3), m = l.material, t = l.userData.t; l.visible = k > 0; m.dashSize = t * f; m.gapSize = t * 2; if (m.dashed !== k < 1) { m.dashed = k < 1; m.needsUpdate = true; } });
    R.render(S, cam);
  }
  const pode = () => vis && !document.hidden && !morto && !parado && !document.documentElement.classList.contains("pl-lock");
  function roda(t) { q = 0; if (!cena.isConnected) { morto = true; R.dispose(); return; } if (!pode()) return; if (ult && t - ult < 13) { q = requestAnimationFrame(roda); return; } if (ult) s += Math.min(.05, (t - ult) / 1000); ult = t; desenha(); q = requestAnimationFrame(roda); }
  function anda() { if (!q && pode()) { ult = 0; q = requestAnimationFrame(roda); } }
  function refaz() { if (morto) return; mede(); desenha(); anda(); }
  cena.appendChild(cv); refaz(); cena.classList.add("viva"); addEventListener("resize", refaz); img.addEventListener("load", refaz); document.addEventListener("visibilitychange", anda);
  cv.addEventListener("webglcontextlost", () => { morto = true; cena.classList.remove("viva"); });
  new MutationObserver(anda).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  new IntersectionObserver(e => { vis = e[0].isIntersecting; anda(); }).observe(cena);
  if (matchMedia("(hover:hover)").matches) { addEventListener("pointermove", e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true }); document.addEventListener("mouseleave", () => { mx = my = 0; }); }
  window.PLCena = { em(v) { cancelAnimationFrame(q); q = 1; s = v; desenha(); }, solta() { q = 0; anda(); }, estado: () => ({ vivo: cena.classList.contains("viva"), morto, s, rodando: !!q }) };
}
if (img) { if (img.complete && img.naturalWidth) monta(); else img.addEventListener("load", monta, { once: true }); }
