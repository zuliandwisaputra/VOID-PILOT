import { Screen, h } from './dom';
import { t, type StringKey } from './i18n';

/** Pesan penuh layar: WebGL2 tidak ada, perangkat mobile, konteks GPU hilang. */
export class NoticeScreen extends Screen {
  constructor() {
    super('notice');
  }

  present(titleKey: StringKey, bodyKey: StringKey, actions: { key: StringKey; onClick: () => void; primary?: boolean }[]): void {
    this.el.replaceChildren(
      h(
        'div',
        { class: 'panel solid ember', attrs: { role: 'alertdialog', 'aria-labelledby': 'notice-title' } },
        h('h2', { text: t(titleKey), attrs: { id: 'notice-title' } }),
        h('p', { text: t(bodyKey) }),
        h(
          'div',
          { class: 'btn-row' },
          ...actions.map((a) => h('button', { class: `btn${a.primary ? ' primary' : ''}`, text: t(a.key), on: { click: a.onClick } })),
        ),
      ),
    );
    this.show();
  }
}
