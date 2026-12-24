import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ThemeService } from '../../../core/theme.service';
import { Theme } from '../../../core/models';

type ColorKey = Exclude<keyof Theme, 'name'>;

@Component({
  selector: 'app-theme-admin', standalone: true, imports: [FormsModule],
  template: `
    <h1>Theme</h1>
    <p class="muted">Pick a preset or your own colours. Everything previews live on this page —
      press <strong>Save theme</strong> to keep it for customers.</p>

    <div class="card">
      <h2>Presets</h2>
      <div class="grid cols3">
        @for (p of theme.presets; track p.name) {
          <button type="button" class="preset" (click)="choose(p)">
            <span class="swatches">
              <i [style.background]="p.bg"></i><i [style.background]="p.primary"></i>
              <i [style.background]="p.accent"></i><i [style.background]="p.surfaceAlt"></i>
            </span>
            <strong>{{ p.name }}</strong>
          </button>
        }
      </div>
    </div>

    <div class="card" style="margin-top:20px">
      <h2>Custom colours</h2>
      <div class="grid cols3">
        @for (f of fields; track f.key) {
          <div>
            <label [for]="f.key">{{ f.label }}</label>
            <div class="row">
              <input type="color" [id]="f.key" [name]="f.key" [(ngModel)]="draft[f.key]"
                     (ngModelChange)="preview()">
              <input class="hex" [name]="f.key + '-hex'" [(ngModel)]="draft[f.key]"
                     (ngModelChange)="preview()" aria-label="Hex value">
            </div>
          </div>
        }
      </div>

      <h2 style="margin-top:28px">Preview</h2>
      <div class="preview">
        <p class="eyebrow">Hilina Beauty Salon and Spa</p>
        <h3>Preview heading</h3>
        <p class="muted">Preview text in the colours you choose.</p>
        <p class="row"><span class="price">Price</span>
          <span class="badge">Hair</span>
          <button class="btn small" type="button">Book now</button>
          <button class="btn small ghost" type="button">See services</button></p>
      </div>

      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      <p class="row" style="margin-top:20px">
        <button class="btn" (click)="save()" [disabled]="!theme.loaded()">{{ theme.loaded() ? 'Save theme' : 'Loading saved theme…' }}</button>
        <button class="btn ghost" (click)="undo()">Undo preview</button>
        <button class="btn danger" (click)="reset()" [disabled]="!theme.loaded()">Reset to Coffee & White</button>
      </p>
    </div>`,
  styles: [`
    .preset { text-align: left; background: var(--surface); border: 1px solid var(--border);
      border-radius: 14px; padding: 14px; cursor: pointer; color: var(--text); font: inherit; }
    .preset:hover { border-color: var(--primary); }
    .swatches { display: flex; gap: 6px; margin-bottom: 10px; }
    .swatches i { width: 34px; height: 34px; border-radius: 9px; border: 1px solid var(--border); }
    input[type="color"] { width: 56px; height: 44px; padding: 3px; cursor: pointer; }
    .hex { max-width: 110px; }
    .preview { background: var(--bg); border: 1px solid var(--border);
      border-radius: 16px; padding: 22px; }
    .ok { color: #176b2c; font-weight: 600; }
  @media(max-width:767px){.hex{max-width:none}input[type=color]{min-height:52px}.row .btn{flex:1}}`],
})
export class ThemeAdminComponent {
  fields: { key: ColorKey; label: string }[] = [
    { key: 'bg', label: 'Page background' }, { key: 'surface', label: 'Card background' },
    { key: 'surfaceAlt', label: 'Soft background' }, { key: 'text', label: 'Main text' },
    { key: 'muted', label: 'Soft text' }, { key: 'primary', label: 'Main colour (buttons)' },
    { key: 'primaryText', label: 'Text on buttons' }, { key: 'accent', label: 'Accent colour' },
    { key: 'border', label: 'Borders' },
  ];
  draft: Theme;
  private saved: Theme;
  msg = signal('');
  constructor(public theme: ThemeService) {
    this.saved = { ...theme.current() };
    this.draft = { ...theme.current() };
    if (!theme.loaded()) {
      const timer = setInterval(() => {
        if (theme.loaded()) {
          clearInterval(timer);
          this.saved = { ...theme.current() };
          this.draft = { ...theme.current() };
        }
      }, 300);
      setTimeout(() => clearInterval(timer), 95_000);
    }
  }
  choose(p: Theme): void { this.draft = { ...p }; this.preview(); }
  preview(): void { this.theme.preview({ ...this.draft, name: 'Custom' }); }
  save(): void {
    if (!this.theme.loaded()) return;
    this.theme.save({ ...this.draft });
    this.saved = { ...this.draft };
    this.msg.set('Theme saved. Customers now see these colours.');
  }
  undo(): void { this.draft = { ...this.saved }; this.theme.preview(this.saved); this.msg.set(''); }
  reset(): void {
    if (!this.theme.loaded()) return;
    this.theme.reset();
    this.draft = { ...this.theme.current() }; this.saved = { ...this.draft };
    this.msg.set('Theme reset to Coffee & White.');
  }
}
