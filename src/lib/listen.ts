/*
 * Botones de «Escuchar en directo» (solo en el navegador): controlan el reproductor fijo de abajo y
 * cambian a «Pausar la radio» mientras suena.
 * El botón lleva dentro un dgonmej-ui-icon y un elemento .listen-label con el texto.
 */
type Player = HTMLElement & { toggle: () => void };

export function bindListenButton(button: HTMLElement) {
  const label = button.querySelector('.listen-label')!;
  const icon = button.querySelector('dgonmej-ui-icon')!;
  const player = document.getElementById('player') as Player;
  const sync = () => {
    const playing = player.hasAttribute('playing');
    label.textContent = playing ? 'Pausar la radio' : 'Escuchar en directo';
    icon.setAttribute('name', playing ? 'pause' : 'play');
  };
  button.addEventListener('ui-click', () => player.toggle());
  player.addEventListener('ui-play', sync);
  player.addEventListener('ui-pause', sync);
  // El reproductor sigue vivo al cambiar de página: se sueltan sus avisos
  document.addEventListener(
    'astro:before-swap',
    () => {
      player.removeEventListener('ui-play', sync);
      player.removeEventListener('ui-pause', sync);
    },
    { once: true }
  );
  sync();
}
