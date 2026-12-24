import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import { SalonSettings, WebsiteContent } from '../../../core/models';
import { mergeContent } from '../../../core/website-content';
import { PictureEditorComponent } from '../../../shared/picture-editor.component';

/**
 * Owner "Website content" editor: every part of the customer website,
 * in the same order it appears on the page. Text and pictures save to
 * the database (salon_settings + salon_settings.content); pictures use
 * the choose-from-file + drag focus + zoom editor.
 */
@Component({
  selector: 'app-content-admin', standalone: true,
  imports: [FormsModule, PictureEditorComponent],
  template: `
    <h1>Website content</h1>
    <p class="muted">Edit every part of the website here, in page order.
      Change the words or pictures, then press <strong>Save website content</strong>
      at the bottom. Customers will see your changes.</p>
    <form (ngSubmit)="save()">

    <section class="card part"><h2>1. Top strip &amp; header</h2>
      <label>Top strip text</label><input name="topStrip" [(ngModel)]="c.topStripText">
      <div class="grid two">
        <div><label>Salon name (header &amp; Visit us)</label><input name="sname" [(ngModel)]="form.name" required></div>
        <div><label>Header big name</label><input name="brand" [(ngModel)]="c.headerBrand"></div>
        <div><label>Header small text</label><input name="hsub" [(ngModel)]="c.headerSubtitle"></div>
        <div><label>Book button</label><input name="bbtn" [(ngModel)]="c.bookButton"></div>
        <div><label>Phone call button (phone)</label><input name="mcall" [(ngModel)]="c.mobileCallButton"></div>
        <div><label>Book button (phone)</label><input name="mbook" [(ngModel)]="c.mobileBookButton"></div>
      </div>
      <label>Menu words</label>
      <div class="grid three">
        <input name="n1" [(ngModel)]="c.navServices" aria-label="Services menu">
        <input name="n2" [(ngModel)]="c.navGallery" aria-label="Gallery menu">
        <input name="n3" [(ngModel)]="c.navPrices" aria-label="Prices menu">
        <input name="n4" [(ngModel)]="c.navTeam" aria-label="Team menu">
        <input name="n5" [(ngModel)]="c.navReviews" aria-label="Reviews menu">
        <input name="n6" [(ngModel)]="c.navVisit" aria-label="Visit menu">
      </div>
    </section>

    <section class="card part"><h2>2. Welcome / hero (first part)</h2>
      <label>Small welcome line</label><input name="heye" [(ngModel)]="c.heroEyebrow">
      <label>Big title</label><input name="htitle" [(ngModel)]="c.heroTitle">
      <label>Welcome text</label><textarea name="htext" rows="4" [(ngModel)]="c.heroText"></textarea>
      <div class="grid two">
        <div><label>First button</label><input name="hb1" [(ngModel)]="c.heroPrimaryButton"></div>
        <div><label>Second button</label><input name="hb2" [(ngModel)]="c.heroSecondaryButton"></div>
      </div>
      <label>Numbers under the buttons</label>
      @for (st of c.heroStats; track $index) {
        <div class="grid two">
          <input [name]="'stv'+$index" [(ngModel)]="st.value" aria-label="Number">
          <input [name]="'stl'+$index" [(ngModel)]="st.label" aria-label="Number label">
        </div>
      }
      <label>Wedding season / top picture</label>
      <app-picture-editor [(imageUrl)]="form.heroImageUrl" alt="Welcome picture preview"
        size="hero" focus="person" (uploadingChange)="setUploading($event)" />
      <label>Or paste a picture URL</label><input name="heroUrl" [(ngModel)]="form.heroImageUrl">
      <div class="grid two">
        <div><label>Picture box title (Wedding season?)</label><input name="capT" [(ngModel)]="c.heroCaptionTitle"></div>
        <div><label>Picture box text</label><input name="capX" [(ngModel)]="c.heroCaptionText"></div>
      </div>
    </section>

    <section class="card part"><h2>3. Hair / Makeup / Nails pictures</h2>
      @for (d of c.doors; track $index) {
        <h3>{{ ['Hair','Makeup','Nails'][$index] }} option</h3>
        <div class="grid two">
          <div><label>Title</label><input [name]="'doorT'+$index" [(ngModel)]="d.name"></div>
          <div><label>Small text</label><input [name]="'doorX'+$index" [(ngModel)]="d.text"></div>
        </div>
        <label>Picture</label>
        <app-picture-editor [(imageUrl)]="d.imageUrl" [alt]="d.name + ' picture preview'"
          size="door" [focus]="$index === 2 ? 'nails' : 'person'"
          (uploadingChange)="setUploading($event)" />
        <label>Or paste a picture URL</label><input [name]="'doorU'+$index" [(ngModel)]="d.imageUrl">
      }
    </section>

    <section class="card part"><h2>4. Our services heading</h2>
      <label>Heading</label><input name="svH" [(ngModel)]="c.servicesHeading">
      <label>Text under heading</label><textarea name="svX" rows="3" [(ngModel)]="c.servicesText"></textarea>
      <div class="grid two">
        <div><label>Search box words</label><input name="svS" [(ngModel)]="c.servicesSearchPlaceholder"></div>
        <div><label>Nothing-found text</label><input name="svE" [(ngModel)]="c.servicesEmptyText"></div>
      </div>
      <p class="muted">The services, prices and their pictures are in
        <strong>Services &amp; prices</strong>.</p>
    </section>

    <section class="card part"><h2>5. Bridal full package banner</h2>
      <label>Small line</label><input name="brE" [(ngModel)]="c.bridalEyebrow">
      <label>Title</label><input name="brT" [(ngModel)]="c.bridalTitle">
      <label>Text (one line for each ✓)</label>
      <textarea name="brX" rows="5" [(ngModel)]="c.bridalText"></textarea>
      <div class="grid two">
        <div><label>Button</label><input name="brB" [(ngModel)]="c.bridalButton"></div>
        <div><label>Small note under button</label><input name="brN" [(ngModel)]="c.bridalNote"></div>
      </div>
      <label>Bridal picture</label>
      <app-picture-editor [(imageUrl)]="c.bridalImageUrl" alt="Bridal picture preview"
        size="wide" focus="person" (uploadingChange)="setUploading($event)" />
      <label>Or paste a picture URL</label><input name="brU" [(ngModel)]="c.bridalImageUrl">
    </section>

    <section class="card part"><h2>6. Recent work heading</h2>
      <label>Heading</label><input name="gH" [(ngModel)]="c.galleryHeading">
      <label>Text under heading</label><textarea name="gX" rows="2" [(ngModel)]="c.galleryText"></textarea>
      <label>Empty text</label><input name="gE" [(ngModel)]="c.galleryEmptyText">
      <p class="muted">The Recent work pictures are in <strong>Gallery pictures</strong>.</p>
    </section>

    <section class="card part"><h2>7. Price list heading</h2>
      <label>Heading</label><input name="pH" [(ngModel)]="c.priceHeading">
      <label>Text under heading</label><textarea name="pX" rows="2" [(ngModel)]="c.priceText"></textarea>
    </section>

    <section class="card part"><h2>8. Meet the girls heading</h2>
      <label>Heading</label><input name="tH" [(ngModel)]="c.teamHeading">
      <label>Text under heading</label><textarea name="tX" rows="2" [(ngModel)]="c.teamText"></textarea>
      <label>Book button words (before worker name)</label><input name="tB" [(ngModel)]="c.teamBookPrefix">
      <p class="muted">Worker names, roles and photos are in <strong>Workers</strong>.</p>
    </section>

    <section class="card part"><h2>9. Small friendly place</h2>
      <label>Title</label><input name="smT" [(ngModel)]="c.smallTitle">
      <label>Text</label><textarea name="smX" rows="4" [(ngModel)]="c.smallText"></textarea>
      <label>Picture</label>
      <app-picture-editor [(imageUrl)]="c.smallImageUrl" alt="Small friendly place picture preview"
        size="wide" focus="person" (uploadingChange)="setUploading($event)" />
      <label>Or paste a picture URL</label><input name="smU" [(ngModel)]="c.smallImageUrl">
    </section>

    <section class="card part"><h2>10. Reviews &amp; booking headings</h2>
      <label>Reviews heading</label><input name="rH" [(ngModel)]="c.reviewsHeading">
      <label>Booking heading</label><input name="bkH" [(ngModel)]="c.bookingHeading">
      <label>Booking text</label><textarea name="bkX" rows="3" [(ngModel)]="c.bookingText"></textarea>
      <div class="grid two">
        <div><label>Upcoming heading</label><input name="upH" [(ngModel)]="c.upcomingHeading"></div>
        <div><label>Upcoming empty text</label><input name="upE" [(ngModel)]="c.upcomingEmptyText"></div>
        <div><label>Cancel heading</label><input name="cnH" [(ngModel)]="c.cancelHeading"></div>
        <div><label>Cancel text</label><input name="cnX" [(ngModel)]="c.cancelText"></div>
      </div>
    </section>

    <section class="card part"><h2>11. Visit us, contact &amp; hours</h2>
      <label>Visit heading</label><input name="vH" [(ngModel)]="c.visitHeading">
      <label>Address</label><textarea name="addr" rows="2" [(ngModel)]="form.address"></textarea>
      <div class="grid two">
        <div><label>Phone</label><input name="phone" [(ngModel)]="form.phone"></div>
        <div><label>Telegram</label><input name="tg" [(ngModel)]="form.telegram"></div>
      </div>
      <label>Hours heading</label><input name="hrH" [(ngModel)]="c.hoursHeading">
      <div class="grid two">
        <div><label>Weekday label</label><input name="wdL" [(ngModel)]="c.weekdayHoursLabel"></div>
        <div><label>Sunday label</label><input name="suL" [(ngModel)]="c.sundayHoursLabel"></div>
        <div><label>Opening time (Mon–Sat)</label><input type="time" name="ot" [(ngModel)]="form.openTime" required></div>
        <div><label>Closing time (Mon–Sat)</label><input type="time" name="ct" [(ngModel)]="form.closeTime" required></div>
        <div><label>Sunday opening time</label><input type="time" name="sot" [(ngModel)]="sundayOpen" required></div>
        <div><label>Sunday closing time</label><input type="time" name="sct" [(ngModel)]="sundayClose" required></div>
      </div>
      <p class="muted">Customers see these hours in Ethiopian and European time:<br>
        {{ c.weekdayHoursLabel }} {{ store.hoursRange(form.openTime, form.closeTime) }}<br>
        {{ c.sundayHoursLabel }} {{ store.hoursRange(sundayOpen, sundayClose) }}<br>
        The same hours update the top strip, entry page, Visit us, footer,
        branch cards and booking times. Sunday hours must be inside the
        Mon–Sat hours.</p>
      <label>Hours note</label><textarea name="hrN" rows="2" [(ngModel)]="c.hoursNote"></textarea>
    </section>

    <section class="card part"><h2>12. Questions (FAQ)</h2>
      <label>Heading</label><input name="qH" [(ngModel)]="c.questionsHeading">
      @for (f of c.faqs; track $index) {
        <label>Question {{ $index + 1 }}</label>
        <input [name]="'fq'+$index" [(ngModel)]="f.question">
        <label>Answer</label>
        <textarea [name]="'fa'+$index" rows="3" [(ngModel)]="f.answer"></textarea>
        <p><button type="button" class="btn ghost small" (click)="removeFaq($index)">
          Remove this question</button></p>
      }
      <p><button type="button" class="btn ghost small" (click)="addFaq()">+ Add a question</button></p>
    </section>

    <section class="card part"><h2>13. Footer (bottom of website)</h2>
      <label>Footer title</label><input name="fT" [(ngModel)]="c.footerTitle">
      <label>Footer text</label><textarea name="fX" rows="2" [(ngModel)]="c.footerText"></textarea>
      <label>Footer line (opening hours are added automatically)</label><input name="fL" [(ngModel)]="c.footerLine">
    </section>

    @if (msg()) { <p class="ok">{{ msg() }}</p> }
    @if (error()) { <p class="err">{{ error() }}</p> }
    <p class="savebar">
      <button class="btn" type="submit" [disabled]="busy() || uploading() > 0 || !loaded()">
        {{ !loaded() ? 'Loading saved content…' : busy() ? 'Saving…' : uploading() > 0 ? 'Uploading photo…' : 'Save website content' }}
      </button>
    </p>
    </form>`,
  styles: [`
    .part { margin-bottom: 20px; }
    .two { grid-template-columns: 1fr 1fr; }
    .three { grid-template-columns: repeat(3, 1fr); }
    .ok { color: #176b2c; font-weight: 600; }
    .err { color: #b3261e; font-weight: 600; }
    .savebar { position: sticky; bottom: 12px; background: var(--surface);
      padding: 12px; border: 1px solid var(--border); border-radius: 16px; }
    .savebar .btn { width: 100%; }
    @media (max-width: 800px) { .two, .three { grid-template-columns: 1fr; } }
  `],
})
export class ContentAdminComponent {
  form!: SalonSettings;
  c!: WebsiteContent;
  sundayOpen = '10:00'; sundayClose = '18:00';
  msg = signal(''); error = signal(''); busy = signal(false);
  uploading = signal(0); loaded = signal(false);

  constructor(public store: StoreService) {
    this.initForm();
    if (store.settingsLoaded()) this.loaded.set(true);
    else void store.refreshSettings(true).then((ok) => {
      if (ok) { this.initForm(); this.loaded.set(true); }
      else this.error.set('Saved content could not load. Refresh before editing, so blank fields cannot overwrite it.');
    });
  }
  private initForm(): void {
    const s = this.store.settings();
    this.form = { ...s, openDays: [...s.openDays],
      heroImageUrl: s.heroImageUrl || '' };
    this.c = mergeContent(s.content);
    const sunday = this.store.sundayHours({ ...s, content: this.c });
    this.sundayOpen = sunday.open; this.sundayClose = sunday.close;
    // Edit only the words before the hours; hours are re-added from
    // the saved opening/closing times on every save and display.
    this.c.footerLine = this.store.footerPrefix(this.c.footerLine);
  }
  setUploading(on: boolean): void {
    this.uploading.update((n) => Math.max(0, n + (on ? 1 : -1)));
  }
  addFaq(): void { this.c.faqs = [...this.c.faqs, { question: '', answer: '' }]; }
  removeFaq(i: number): void { this.c.faqs = this.c.faqs.filter((_, x) => x !== i); }

  async save(): Promise<void> {
    if (!this.loaded()) return;
    this.msg.set(''); this.error.set(''); this.busy.set(true);
    try {
      this.c.weekdayHours = `${this.form.openTime}–${this.form.closeTime}`;
      this.c.sundayHours = `${this.sundayOpen}–${this.sundayClose}`;
      await this.store.saveSettingsAsync({ ...this.form, content: this.c });
      const saved = this.store.settings();
      this.form = { ...saved, openDays: [...saved.openDays],
        heroImageUrl: saved.heroImageUrl || '' };
      this.c = mergeContent(saved.content);
      this.c.footerLine = this.store.footerPrefix(this.c.footerLine);
      const sunday = this.store.sundayHours(saved);
      this.sundayOpen = sunday.open; this.sundayClose = sunday.close;
      this.msg.set('Saved and confirmed by the server — refresh the customer website on phone and PC to see the same changes.');
    } catch (e: any) {
      this.error.set(e?.error?.message || e?.message
        || 'Could not save. Check the backend is running and you are logged in as owner.');
    } finally { this.busy.set(false); }
  }
}
