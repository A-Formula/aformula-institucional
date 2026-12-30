// Vídeos de cartão (data-visivel): baixam e tocam só quando chegam perto da tela; fora dela, pausam.
(function(){
  var L=[].slice.call(document.querySelectorAll("video[data-visivel]")); if(!L.length)return;
  function toca(v){v.muted=true;v.preload="auto";var p=v.play();if(p&&p.catch)p.catch(function(){});}
  if(!("IntersectionObserver" in window)){L.forEach(toca);return;}
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)toca(e.target);else if(!e.target.paused)e.target.pause();});},{rootMargin:"200px"});
  L.forEach(function(v){io.observe(v);});
})();
