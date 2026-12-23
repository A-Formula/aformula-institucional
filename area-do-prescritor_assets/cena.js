/* Banner do A Fórmula Mais: a foto vira cena (cenário, médico e cápsulas em profundidades diferentes).
   Sem WebGL, com "reduzir movimento" ligado ou em caso de erro, fica a foto parada de sempre. */
(function(){
"use strict";
var cena=document.querySelector(".pl-cena"), img=cena&&cena.querySelector("img");
if(!img||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
var cv=document.createElement("canvas"); cv.setAttribute("aria-hidden","true");
var gl=cv.getContext("webgl",{alpha:false,antialias:false,powerPreference:"low-power",failIfMajorPerformanceCaveat:true});
if(!gl)return;
var N=6;
var VS="attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
var FS=[
"#ifdef GL_FRAGMENT_PRECISION_HIGH","precision highp float;","#else","precision mediump float;","#endif",
"uniform sampler2D tFoto,tFundo,tMasc,tFolha;uniform vec2 uRes,uImg,uPos,uBg,uDoc;uniform float uEsc,uZoom,uResp;",
"uniform vec4 uC[6];uniform vec4 uD[6];uniform vec2 uE[6];", /* E: folha ao longo do eixo (1) ou atravessada (0), giro */ /* C: x,y,raio,meio-comprimento (px) · D: eixo xyz, desfoque px */
"vec2 uvDe(vec2 p,vec2 d,float z){vec2 f=vec2(uRes.x*.66,uRes.y*.9);p=(p-f)/z+f+d;return (p-uPos)/(uImg*uEsc);}",
"vec3 fundo(vec2 p){return texture2D(tFundo,clamp(uvDe(p,uBg,1.+(uZoom-1.)*.55),.001,.999)).rgb;}",
"vec3 estudio(vec3 r){float v=.60+.30*r.y;",
" float a=smoothstep(.20,.06,abs(r.x+.46))*smoothstep(-.35,.1,r.y)*smoothstep(1.,.8,r.y);",
" float b=smoothstep(.10,.03,abs(r.x-.58))*smoothstep(-.6,-.1,r.y);",
" return vec3(v)+a*1.5+b*.65;}",
"float seg(vec2 p,vec2 b,out vec2 g){float h=clamp(dot(p,b)/max(dot(b,b),1e-3),-1.,1.);vec2 d=p-b*h;float l=length(d);g=d/max(l,1e-3);return l;}",
"vec3 capsulas(vec3 col,vec2 p,bool frente){",
" for(int i=0;i<6;i++){",
"  if((uD[i].w>4.)!=frente)continue;",
"  vec3 ax=uD[i].xyz;float r=uC[i].z,L=uC[i].w,bl=uD[i].w;vec2 q=p-uC[i].xy,g;vec2 b2=ax.xy*L;",
"  if(!frente){vec2 gs;float s=seg(q-vec2(r*.9,r*1.5),b2,gs)-r;col*=1.-.17*smoothstep(r*.95,-r*.7,s);}",
"  float sd=seg(q,b2,g)-r;float w=1.+bl;if(sd>w)continue;",
"  float al=smoothstep(w,-w,sd);",
"  q-=g*max(0.,sd+max(1.,bl*.5));",
/* interseção exata do raio com a cápsula (câmera ortográfica) */
"  vec3 ba=ax*2.*L,oa=vec3(q,900.)+ax*L,rd=vec3(0.,0.,-1.);float bb=dot(ba,ba),bd=dot(ba,rd),bo=dot(ba,oa),ro=dot(rd,oa),oo=dot(oa,oa);",
"  float A=bb-bd*bd,B=bb*ro-bo*bd,C=bb*oo-bo*bo-r*r*bb,h=B*B-A*C,t=900.,y=0.;",
"  if(A>bb*.0005&&h>=0.){t=(-B-sqrt(h))/A;y=bo+t*bd;}else y=bd>0.?-1.:bb+1.;",
"  if(y<=0.||y>=bb){vec3 oc=y<=0.?oa:oa-ba;float B2=dot(rd,oc),C2=dot(oc,oc)-r*r;t=-B2-sqrt(max(B2*B2-C2,0.));}",
"  vec3 P=oa+t*rd;float k=clamp(dot(P,ba)/bb,0.,1.);vec3 n=normalize(P-ba*k);",
"  float s=dot(P-ba*.5,ax);",                                  /* posição ao longo do eixo */
"  float tampa=smoothstep(-1.,1.,s+r*.12);float nz=clamp(n.z,0.,1.);",
"  vec3 atras=fundo(p-n.xy*r*(.75-.45*nz));",
/* metade clara: gelatina transparente com microgrânulos */
"  vec3 e2=normalize(cross(ax,abs(ax.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.)));vec3 e3=cross(ax,e2);",
"  float fi=atan(dot(n,e2),-dot(n,e3))+uE[i].y;vec2 cel=vec2(s,fi*r)/(r*.24);cel.x+=.5*mod(floor(cel.y),2.);vec2 ci=floor(cel),cf=fract(cel)-.5;",
"  float rn=fract(sin(dot(ci,vec2(12.98,78.23)))*4375.85);float gr=smoothstep(.44,.36,length(cf))*step(-r*1.25,-s)*smoothstep(.12,.45,nz)*(1.-tampa);",
"  gr*=step(s,-r*.35);vec3 cg=mix(vec3(.97,.98,.98),vec3(.10,.62,.66),step(.62,rn));cg*=.80+.42*(-cf.y*.7-cf.x*.5+.35);",
"  vec3 clara=atras*vec3(.90,.975,.98)+.03;clara=mix(clara,cg,gr*.88*(bl>4.?0.:1.));if(bl>4.)clara=mix(clara,vec3(.66,.86,.87),(1.-tampa)*.55*smoothstep(0.,.6,nz));",
"  clara*=.80+.20*smoothstep(0.,.55,nz);",
/* metade teal da marca (#008896), com luz atravessando */
"  vec3 teal=mix(vec3(0.,.30,.345),vec3(.02,.565,.615),smoothstep(.05,.95,nz*.72+.34*(-n.y)))+atras*vec3(.0,.07,.08);",
/* símbolo oficial da A Fórmula impresso na metade teal, acompanhando a curva */
"  vec2 fo=vec2(s/r-.72,fi);fo=mix(fo,vec2(-fo.y,fo.x),uE[i].x)/1.5;fo.y=-fo.y;",
"  float folha=texture2D(tFolha,clamp(fo+.5,0.,1.),bl>4.?3.2:.35).r*tampa;",
"  teal=mix(teal,vec3(.97,.995,1.)*(.74+.28*smoothstep(.1,.9,nz)),folha*.96);",
"  vec3 c=mix(clara,teal,tampa);",
"  c*=1.-.34*exp(-pow((s+r*.16)/(r*.055),2.));",              /* encaixe das duas metades */
"  float F=.04+.96*pow(1.-nz,4.);vec3 rf=reflect(rd,n);rf.y=-rf.y;",
"  float mac=bl>4.?.45:1.;vec3 en=estudio(rf);c=mix(c,en*.86,clamp(F,0.,1.)*.62*mac)+max(en-1.,0.)*.42*mac;",
"  col=mix(col,min(c,1.),al*(bl>4.?.93:1.));",
" }return col;}",
"void main(){vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);",
" vec3 col=capsulas(fundo(p),p,false);",
" vec2 u=uvDe(p,uDoc,uZoom);u.y+=uResp*smoothstep(1.,.25,u.y);u=clamp(u,.001,.999);",
" col=mix(col,texture2D(tFoto,u).rgb,texture2D(tMasc,u).r);",
" col=capsulas(col,p,true);gl_FragColor=vec4(col,1.);}"].join("\n");
function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o;}
var pr,U={};
try{
  pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);
  if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
}catch(e){console.warn("cena:",e.message);return;}
gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,"a");gl.vertexAttribPointer(gl.getAttribLocation(pr,"a"),2,gl.FLOAT,false,0,0);
["tFoto","tFundo","tMasc","tFolha","uE","uRes","uImg","uPos","uBg","uDoc","uEsc","uZoom","uResp","uC","uD"].forEach(function(n){U[n]=gl.getUniformLocation(pr,n);});

/* cápsulas: x,y em fração da FOTO · r em fração da altura da foto · prof = quanto respondem ao mouse e à rolagem · foco = desfoque */
var CAPS={
  d:[{x:.706,y:.155,r:.050,a:-1.2,prof:.9,foco:0},{x:.733,y:.335,r:.033,a:.55,prof:.6,foco:0},{x:.868,y:.13,r:.040,a:.70,prof:.75,foco:0},
     {x:.893,y:.45,r:.032,a:-.40,prof:.5,foco:0},{x:.985,y:.70,r:.088,a:-.62,prof:2.0,foco:1},{x:.905,y:1.9,r:.052,a:.35,prof:1.6,foco:1}],
  m:[{x:.17,y:.21,r:.045,a:-1.2,prof:.9,foco:0},{x:.24,y:.41,r:.033,a:.6,prof:.6,foco:0},{x:.87,y:.20,r:.040,a:.7,prof:.8,foco:0},
     {x:.80,y:.38,r:.031,a:-.4,prof:.5,foco:0},{x:.97,y:.44,r:.062,a:-.6,prof:1.7,foco:1},{x:.02,y:.50,r:.058,a:.4,prof:1.6,foco:1}]};
/* de onde as cápsulas saem: atrás do médico */
var ORI={d:[.785,.66],m:[.55,.42]};
var folha=null,modo="",T={},W=0,H=0,dpr=1,vivo=false,quadro=0,ini=0,acum=0,ult=0,visivel=true,morto=false;
var mx=0,my=0,sx=0,sy=0,px=-9999,py=-9999,emp=[];for(var i=0;i<N;i++)emp.push([0,0]);
var arrC=new Float32Array(N*4),arrD=new Float32Array(N*4),arrE=new Float32Array(N*2);
function carrega(src){return new Promise(function(ok,no){var i=new Image();i.decoding="async";i.onload=function(){ok(i);};i.onerror=no;i.src=src;});}
function textura(u,i){var t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texImage2D(gl.TEXTURE_2D,0,u===2?gl.LUMINANCE:gl.RGB,u===2?gl.LUMINANCE:gl.RGB,gl.UNSIGNED_BYTE,i);
  [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]].forEach(function(p){gl.texParameteri(gl.TEXTURE_2D,p[0],p[1]);});return t;}
function prepara(){
  var m=/-m\.webp/.test(img.currentSrc)?"m":"d";if(m===modo)return Promise.resolve();
  var base=img.currentSrc.replace(/\.webp.*$/,""),alvo=m;modo=m;
  return Promise.all([carrega(img.currentSrc),carrega(base+"-fundo.webp"),carrega(base+"-recorte.webp"),carrega("/area-do-prescritor_assets/folha.webp")]).then(function(a){
    if(alvo!==modo)return;
    [T.a,T.b,T.c].forEach(function(t){if(t)gl.deleteTexture(t);});
    if(!folha){folha=textura(3,a[3]);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);}
    T={a:textura(0,a[0]),b:textura(1,a[1]),c:textura(2,a[2]),w:a[0].naturalWidth,h:a[0].naturalHeight,m:alvo};
  });
}
function mede(){var r=cena.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,r.width<800?1.75:1.5);W=Math.round(r.width*dpr);H=Math.round(r.height*dpr);if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}}
function sai(t){t=t<0?0:t>1?1:t;return 1-Math.pow(1-t,4);}
function desenha(s){
  if(!T.w||!W)return;
  var esc=Math.max(W/T.w,H/T.h),op=getComputedStyle(img).objectPosition.split(" ").map(parseFloat);
  var ox=(W-T.w*esc)*op[0]/100,oy=(H-T.h*esc)*op[1]/100,fh=T.h*esc,k=fh/700,rol=Math.min(1.2,Math.max(0,scrollY/(cena.offsetHeight||1)));
  sx+=(mx-sx)*.055;sy+=(my-sy)*.055;
  var zoom=1+.045*sai(s/5)+.006*Math.sin(s*.35);
  gl.viewport(0,0,W,H);
  gl.uniform1i(U.tFoto,0);gl.uniform1i(U.tFundo,1);gl.uniform1i(U.tMasc,2);gl.uniform1i(U.tFolha,3);
  gl.uniform2f(U.uRes,W,H);gl.uniform2f(U.uImg,T.w,T.h);gl.uniform2f(U.uPos,ox,oy);gl.uniform1f(U.uEsc,esc);gl.uniform1f(U.uZoom,zoom);
  gl.uniform2f(U.uBg,(-sx*7)*k,(-sy*3)*k);gl.uniform2f(U.uDoc,(sx*11)*k,Math.min(0,sy*2)*k);
  gl.uniform1f(U.uResp,.0026*Math.sin(s*1.5));
  CAPS[T.m].forEach(function(c,i){
    var e=sai((s-.15-i*.13)/2.1),b=c.foco?1:0,f=s*(.42+.05*i)+i*1.9;
    var x=ox+c.x*T.w*esc,y=oy+c.y*fh,r=c.r*fh;
    if(b)y+=(1-e)*fh*.7;else{x+=(ox+ORI[T.m][0]*T.w*esc-x)*(1-e);y+=(oy+ORI[T.m][1]*fh-y)*(1-e)*(1-e);}
    x+=(-sx*26*c.prof+Math.cos(f*.7)*8)*k;
    y+=(-sy*16*c.prof+Math.sin(f)*12)*k-rol*fh*.22*c.prof;
    /* afasta do ponteiro, com retorno macio */
    var dx=x-px*dpr,dy=y-py*dpr,d=Math.sqrt(dx*dx+dy*dy)||1,al=r*4.2,q=d<al?(1-d/al)*r*1.5:0;
    emp[i][0]+=(dx/d*q-emp[i][0])*.07;emp[i][1]+=(dy/d*q-emp[i][1])*.07;x+=emp[i][0];y+=emp[i][1];
    var a=c.a+Math.sin(f*.6)*.22+(1-e)*3.2+sx*.12+rol*.9*(i%2?1:-1),z=Math.sin(f*.5+i)*.5+(1-e)*.6;
    arrC.set([x,y,r*(.7+.3*e),r*1.18*(.7+.3*e)],i*4);
    arrD.set([Math.cos(a)*Math.cos(z),Math.sin(a)*Math.cos(z),Math.sin(z),b?r*.20+4.1:0],i*4);
    arrE.set([c.a<-.8?1:0,Math.sin(f*.55+i*2)*.38+(1-e)*5],i*2);
  });
  gl.uniform4fv(U.uC,arrC);gl.uniform4fv(U.uD,arrD);gl.uniform2fv(U.uE,arrE);gl.drawArrays(gl.TRIANGLES,0,3);
}
function roda(t){
  quadro=0;if(!cena.isConnected){morto=true;return;}
  if(!pode())return;
  if(ult&&t-ult<13){quadro=requestAnimationFrame(roda);return;}   /* teto de ~72 quadros por segundo: poupa bateria */
  if(ult)acum+=Math.min(.05,(t-ult)/1000);ult=t;desenha(acum);
  if(!vivo){vivo=true;cena.classList.add("viva");}
  quadro=requestAnimationFrame(roda);
}
function pode(){return visivel&&!document.hidden&&!morto&&!document.documentElement.classList.contains("pl-lock")&&!!T.w;}
function anda(){if(!quadro&&pode()){ult=0;quadro=requestAnimationFrame(roda);}}
cv.addEventListener("webglcontextlost",function(){morto=true;cena.classList.remove("viva");});
function refaz(){if(!cv.isConnected||morto)return;mede();prepara().then(anda,falha);anda();}
addEventListener("resize",refaz);img.addEventListener("load",refaz); /* a foto do celular só chega depois do resize */
document.addEventListener("visibilitychange",anda);
new MutationObserver(anda).observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
new IntersectionObserver(function(e){visivel=e[0].isIntersecting;anda();}).observe(cena);
if(matchMedia("(hover:hover)").matches){
  addEventListener("pointermove",function(e){mx=e.clientX/innerWidth*2-1;my=e.clientY/innerHeight*2-1;var r=cena.getBoundingClientRect();px=e.clientX-r.left;py=e.clientY-r.top;},{passive:true});
  document.addEventListener("mouseleave",function(){mx=my=0;px=py=-9999;});
}
function falha(){morto=true;cena.classList.remove("viva");}
function comeca(){mede();prepara().then(function(){cena.appendChild(cv);anda();},falha);}
if(img.complete&&img.naturalWidth)comeca();else img.addEventListener("load",comeca,{once:true});
/* conferência: congela a cena num instante */
window.PLCena={em:function(s){cancelAnimationFrame(quadro);quadro=1;acum=s;desenha(s);cena.classList.add("viva");},solta:function(){quadro=0;anda();},estado:function(){return {vivo:vivo,morto:morto,modo:modo,w:W,h:H,s:acum,rodando:!!quadro};}};
})();
