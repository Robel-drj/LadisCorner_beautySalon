import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import { SalonSettings } from '../../../core/models';
import { mergeContent } from '../../../core/website-content';
import { PictureEditorComponent } from '../../../shared/picture-editor.component';

@Component({
  selector: 'app-settings-admin', standalone: true, imports: [FormsModule, PictureEditorComponent],
  template: `
    <h1>Salon settings</h1>
    <form class="card" (ngSubmit)="save()">
      <label>Salon name</label><input name="n" [(ngModel)]="form.name" required>
      <label>Tagline</label><input name="tg" [(ngModel)]="form.tagline">
      <div class="grid two">
        <div><label>Phone</label><input name="ph" [(ngModel)]="form.phone"></div>
        <div><label>Telegram</label><input name="tl" [(ngModel)]="form.telegram"></div>
      </div>
      <label>Address</label><input name="ad" [(ngModel)]="form.address">
      <label>Main website photo — choose the focus area</label>
      <app-picture-editor [(imageUrl)]="form.heroImageUrl" alt="Main website photo preview"
        size="hero" focus="person" (uploadingChange)="uploading.set($event)" />
      <label>Or paste a main photo URL</label>
      <input name="hero" [(ngModel)]="form.heroImageUrl">
      <div class="grid two">
        <div><label>Opening time (Mon–Sat)</label><input type="time" name="ot" [(ngModel)]="form.openTime" required></div>
        <div><label>Closing time (Mon–Sat)</label><input type="time" name="ct" [(ngModel)]="form.closeTime" required></div>
        <div><label>Sunday opening time</label><input type="time" name="sot" [(ngModel)]="sundayOpen" required></div>
        <div><label>Sunday closing time</label><input type="time" name="sct" [(ngModel)]="sundayClose" required></div>
        <div><label>Booking start every (minutes, max 30)</label>
          <input type="number" name="sm" min="15" max="30" step="15" [(ngModel)]="form.slotMinutes">
          <p class="muted">30 means customers can start at 5:00, 5:30, 6:00…</p></div>
      </div>
      <label>Open days</label>
      <div class="row">
        @for (d of days; track d.value) {
          <button type="button" class="chip" [class.on]="form.openDays.includes(d.value)"
                  (click)="toggleDay(d.value)">{{ d.label }}</button>
        }
      </div>
      <p class="muted">Customers see these hours in Ethiopian and European time:<br>
        Mon–Sat {{ store.hoursRange(form.openTime, form.closeTime) }}<br>
        Sunday {{ store.hoursRange(sundayOpen, sundayClose) }}<br>
        “Open now / Closed now” and booking times use the same hours.
        Sunday hours must be inside the Mon–Sat hours.</p>
      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      @if (error()) { <p class="err">{{ error() }}</p> }
      <p style="margin-top:16px"><button class="btn" type="submit" [disabled]="uploading() || busy() || !loaded()">{{ !loaded() ? 'Loading saved settings…' : uploading() ? 'Uploading photo…' : busy() ? 'Saving…' : 'Save settings' }}</button></p>
    </form>`,
  styles: [`.two { grid-template-columns: 1fr 1fr; } .ok { color: #176b2c; font-weight: 600; } .err { color: #b3261e; font-weight: 600; overflow-wrap: anywhere; }
    @media (max-width: 800px) { .two { grid-template-columns: 1fr; } }`],
})
export class SettingsAdminComponent {
  days = [
    { value: 1, label: 'Mon' }, { value: 2, label: 'Tue' }, { value: 3, label: 'Wed' },
    { value: 4, label: 'Thu' }, { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' },
    { value: 0, label: 'Sun' },
  ];
  form!: SalonSettings;
  sundayOpen = '10:00'; sundayClose = '18:00';
  msg = signal(''); error = signal(''); uploading = signal(false); busy = signal(false); loaded = signal(false);
  constructor(public store: StoreService) {
    this.initForm();
    if (store.settingsLoaded()) this.loaded.set(true);
    else void store.refreshSettings(true).then((ok) => {
      if (ok) { this.initForm(); this.loaded.set(true); }
      else this.error.set('Saved settings could not load. Refresh before editing, so blank fields cannot overwrite them.');
    });
  }
  private initForm(): void {
    const s = this.store.settings();
    this.form = { ...s, openDays: [...s.openDays],
      content: mergeContent(s.content), heroImageUrl: s.heroImageUrl || '' };
    const sunday = this.store.sundayHours(this.form);
    this.sundayOpen = sunday.open; this.sundayClose = sunday.close;
  }
  toggleDay(d: number): void {
    this.form.openDays = this.form.openDays.includes(d)
      ? this.form.openDays.filter((x) => x !== d) : [...this.form.openDays, d].sort();
  }
  async save(): Promise<void> {
    if (this.busy() || !this.loaded()) return;
    this.msg.set(''); this.error.set(''); this.busy.set(true);
    try {
      const content = mergeContent(this.form.content);
      content.sundayHours = `${this.sundayOpen}–${this.sundayClose}`;
      await this.store.saveSettingsAsync({ ...this.form, content });
      // Show exactly what the backend confirmed it saved.
      const saved = this.store.settings();
      this.form = { ...saved, openDays: [...saved.openDays],
        content: mergeContent(saved.content),
        heroImageUrl: saved.heroImageUrl || '' };
      const sunday = this.store.sundayHours(saved);
      this.sundayOpen = sunday.open; this.sundayClose = sunday.close;
      this.msg.set('Settings saved and confirmed by the server — refresh the customer site on phone and PC to see the same hours.');
    } catch (e: any) {
      this.error.set(e?.error?.message || e?.message
        || 'Could not save. Check you are logged in as owner and the backend is running, then try again.');
    } finally { this.busy.set(false); }
  }
}
