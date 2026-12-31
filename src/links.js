// Links: the address names what is open, so it can be sent to someone, and Back closes one thing at a time.
import { t, lang } from './i18n.js';

/** Opens the phone's own share sheet, or copies the link and says so on the button. */
export async function share(text, path, button) {
  const url = import.meta.env.PROD && /^(story|lift|piste|peak)\//.test(path) ? `${location.origin}/${lang}/${path}` : `${location.origin}${location.pathname}#/${path}`; // these have a readable page with their own picture
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { return await navigator.share({ title: 'Gudauri', text, url }); } catch (e) { if (e.name === 'AbortError') return; } }
  let done = 'Link copied'; try { await navigator.clipboard.writeText(url); } catch { done = 'Copying did not work'; } if (button.dataset.was) return; button.dataset.was = 1; const was = [...button.childNodes]; button.replaceChildren(t(done)); setTimeout(() => { button.replaceChildren(...was); delete button.dataset.was; }, 1800);
}
export function shareButton(text, path) { const b = document.createElement('button'); b.className = 'share'; b.setAttribute('aria-label', t('Share')); b.title = t('Share'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M6 11H4v10h16V11h-2"/></svg>'; b.onclick = () => share(text(), path(), b); return b; }

/** Keeps one step of browser history for each thing that is open.
 *  `depth()` counts them, `back()` closes the top one (true: it opened something instead), `path()` names the place, `open(path)` goes there. */
export class Trail {
  constructor(app) {
    Object.assign(this, app); this.have = 0; this.busy = 0; const first = location.hash; history.replaceState({ n: 0 }, '', location.pathname + location.search); this.url = ''; if (first.startsWith('#/')) this.open(first.slice(2));
    addEventListener('popstate', (e) => {
      const ours = this.busy; this.busy = 0; this.url = null; if (!e.state) { this.have++; history.replaceState({ n: this.have }, ''); if (location.hash.startsWith('#/')) this.open(location.hash.slice(2)); return; } // a link pasted into this tab
      this.have = e.state.n ?? 0; if (!ours) for (let i = 0; i < 6 && this.depth() > this.have; i++) if (this.back()) break;
    });
  }
  sync() {
    if (this.busy && performance.now() - this.busy < 700) return; this.busy = 0; const want = this.depth(), p = this.path(), url = p ? '#/' + p : '';
    if (want < this.have) { this.busy = performance.now(); history.go(want - this.have); return; } while (this.have < want) history.pushState({ n: ++this.have }, '');
    if (url !== this.url) { this.url = url; history.replaceState({ n: this.have }, '', url || location.pathname + location.search); }
  }
}
