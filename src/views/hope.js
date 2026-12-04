import {
  icon
} from '../ui.js';

export function mountHope(main, {
  navigate
}) {
  main.innerHTML =
    `<section class="hope-page"><span class="tag">PRÓXIMAMENTE</span><div class="hope-workshop" aria-hidden="true"><div class="hope-maker">${icon('maker')}</div><span class="hope-work-light"></span><span class="hope-work-dots"><i></i><i></i><i></i></span></div><p class="eyebrow">ALGO NUEVO ESTÁ TOMANDO FORMA</p><h1>Hope.</h1><p>Estamos preparando algo especial.<br>Lo descubrirás a su tiempo.</p><button class="button subtle" id="hope-back">Volver a mi espacio</button></section>`;
  main.querySelector('#hope-back').onclick = () => navigate('home');
}
