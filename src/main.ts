import { App } from './core/App';
import { detectCapabilities } from './core/Capabilities';
import { Settings } from './core/Settings';
import { NoticeScreen } from './ui/NoticeScreen';
import { setLanguage } from './ui/i18n';
import './ui/styles.css';

/**
 * Titik masuk VOID PILOT. Cek WebGL2 & perangkat mobile dulu supaya pemain
 * tidak melihat layar hitam tanpa penjelasan (risiko di PRD).
 */
const stage = document.getElementById('stage')!;
const uiRoot = document.getElementById('ui')!;
const caps = detectCapabilities();
setLanguage(new Settings().get('language'));

function boot(): void {
  const app = new App(stage, uiRoot, caps);
  app.renderer.canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    app.loop.stop();
    app.ui.notice.present('error.context.title', 'error.context.body', [
      { key: 'error.reload', primary: true, onClick: () => location.reload() },
    ]);
  });
  app.start();
  dismissBoot();
}

/** Lepas layar awal statis (index.html) begitu UI game sudah tampil. */
function dismissBoot(): void {
  const el = document.getElementById('boot');
  if (!el) return;
  requestAnimationFrame(() => el.classList.add('is-done'));
  setTimeout(() => el.remove(), 700);
}

const forceMobile = new URLSearchParams(location.search).has('mobile');
if (!caps.webgl2) {
  const notice = new NoticeScreen();
  uiRoot.append(notice.el);
  notice.present('error.webgl.title', 'error.webgl.body', [{ key: 'error.reload', primary: true, onClick: () => location.reload() }]);
  dismissBoot();
} else if (caps.isMobile || forceMobile) {
  const notice = new NoticeScreen();
  uiRoot.append(notice.el);
  notice.present('error.mobile.title', 'error.mobile.body', [
    {
      key: 'error.mobile.continue',
      onClick: () => {
        notice.el.remove();
        boot();
      },
    },
  ]);
  dismissBoot();
} else {
  boot();
}
