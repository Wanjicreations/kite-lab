import './style.css';

// Scaffold placeholder: proves the toolchain works end to end.
// Replaced by the real boot code (loop, input, renderer, UI) in step 3.
const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #game canvas');
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('Canvas 2D not supported');

function draw(): void {
  if (!(canvas instanceof HTMLCanvasElement) || !ctx) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.fillStyle = '#06090d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#c89b3c';
  ctx.font = `bold ${28 * dpr}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('Kite Lab — scaffold OK', canvas.width / 2, canvas.height / 2);
}

window.addEventListener('resize', draw);
draw();
