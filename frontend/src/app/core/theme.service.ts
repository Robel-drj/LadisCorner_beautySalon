import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Theme } from './models';

export const THEME_PRESETS: Theme[] = [
  { name:'Light coffee & white', bg:'#fffdf9', surface:'#ffffff', surfaceAlt:'#f1e3d0', text:'#453227', muted:'#7a5f4f', primary:'#86582f', primaryText:'#ffffff', accent:'#86582f', border:'#e8d8c8' },
  { name:'Blush rose', bg:'#fff8f7', surface:'#ffffff', surfaceAlt:'#f7ddd8', text:'#4a2c33', muted:'#96606d', primary:'#a84a5e', primaryText:'#ffffff', accent:'#a84a5e', border:'#f2ccd3' },
  { name:'Burgundy & gold', bg:'#2e141b', surface:'#45222d', surfaceAlt:'#45222d', text:'#f7e8dd', muted:'#d8bfae', primary:'#c9a24b', primaryText:'#2e141b', accent:'#c9a24b', border:'#5b3442' },
  { name:'Sage & cream', bg:'#fbfaf3', surface:'#ffffff', surfaceAlt:'#dde5d2', text:'#33402c', muted:'#62745c', primary:'#5c7350', primaryText:'#ffffff', accent:'#5c7350', border:'#d3e0c6' },
  { name:'Lavender & white', bg:'#fbfaff', surface:'#ffffff', surfaceAlt:'#e3dcf5', text:'#38304f', muted:'#756a91', primary:'#6d5aa8', primaryText:'#ffffff', accent:'#6d5aa8', border:'#ddd2f2' },
  { name:'Black & gold', bg:'#171512', surface:'#2a251e', surfaceAlt:'#2a251e', text:'#f5eedd', muted:'#c9b99b', primary:'#c9a24b', primaryText:'#171512', accent:'#c9a24b', border:'#453b2c' },
];

const KEY = 'lulit-theme';
const MODE_KEY = 'lulit-mode';
export type ColorMode = 'light' | 'dark';
/** Visitor dark mode: warm feminine coffee-dark, independent of owner colors. */
const DARK: Theme = { name:'Dark coffee', bg:'#211712', surface:'#2e2019', surfaceAlt:'#3a2a20', text:'#f7ead9', muted:'#d8bfa5', primary:'#e8b98a', primaryText:'#2a1a12', accent:'#e8b98a', border:'#55402f' };

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly presets = THEME_PRESETS;
  /** Owner-saved base theme (light mode). Dark mode never overwrites this. */
  readonly current = signal<Theme>(THEME_PRESETS[0]);
  readonly mode = signal<ColorMode>('light');
  /** True once the server theme arrived; owner save waits for it. */
  readonly loaded = signal(false);

  constructor(private http: HttpClient) {}

  init(): void {
    try { this.mode.set(localStorage.getItem(MODE_KEY) === 'dark' ? 'dark' : 'light'); } catch { this.mode.set('light'); }
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) this.apply(JSON.parse(saved) as Theme);
      else this.apply(THEME_PRESETS[0]);
    } catch { this.apply(THEME_PRESETS[0]); }
    // Server theme (if any) wins over local, but never blocks first paint.
    this.http.get<Theme>(`${environment.apiBaseUrl}/theme`).subscribe({
      next: (t) => { if (t?.bg) this.apply(t); this.loaded.set(true); },
      error: () => undefined,
    });
  }

  setMode(mode: ColorMode): void {
    this.mode.set(mode);
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* private mode */ }
    this.render();
  }
  toggleMode(): void { this.setMode(this.mode() === 'dark' ? 'light' : 'dark'); }

  /** Live preview only — does not persist until save(). */
  preview(theme: Theme): void { this.apply(theme); }

  save(theme: Theme): void {
    this.apply(theme);
    localStorage.setItem(KEY, JSON.stringify(theme));
    this.http.put(`${environment.apiBaseUrl}/owner/theme`, theme).subscribe({ error: () => undefined });
  }

  reset(): void {
    localStorage.removeItem(KEY);
    this.save({ ...THEME_PRESETS[0] });
  }

  private apply(t: Theme): void { this.current.set(t); this.render(); }

  private render(): void {
    const t = this.mode() === 'dark' ? DARK : this.current();
    const root = document.documentElement;
    root.dataset['mode'] = this.mode();
    root.style.colorScheme = this.mode();
    const r = root.style;
    r.setProperty('--bg', t.bg); r.setProperty('--surface', t.surface);
    r.setProperty('--surface-alt', t.surfaceAlt); r.setProperty('--text', t.text);
    r.setProperty('--muted', t.muted); r.setProperty('--primary', t.primary);
    r.setProperty('--primary-text', t.primaryText); r.setProperty('--accent', t.accent);
    r.setProperty('--border', t.border);
  }
}
