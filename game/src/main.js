'use strict';
window.addEventListener('DOMContentLoaded', async () => {
  // Warm up display fonts before measuring the title. A font failure is nonfatal.
  if(document.fonts) await Promise.allSettled([document.fonts.load('700 12px Barlow'),document.fonts.load('40px Bungee')]);
  const canvas=document.getElementById('game');
  G.Engine.init(canvas);
  G.Engine.set('title');
});
