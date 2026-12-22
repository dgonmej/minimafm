/*
 * «Escuchar en directo» buttons (browser only): they control the fixed player at the bottom and
 * change to «Pausar la radio» while it plays.
 * The button holds a dgonmej-ui-icon and a .listen-label element with the text.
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
  // The player stays alive when the page changes: its listeners are released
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
