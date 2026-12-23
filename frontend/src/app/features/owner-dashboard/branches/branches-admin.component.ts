import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { StoreService } from '../../../core/store.service';
import { Branch } from '../../../core/models';

const blank = (sortOrder = 1): Branch => ({
  id: '', name: '', location: '', phone: '', hours: '',
  mapUrl: '', mapQuery: '', isActive: true, sortOrder,
});

@Component({
  selector: 'app-branches-admin', standalone: true, imports: [FormsModule],
  template: `
    <h1>Branches</h1>
    <p class="muted">Customers choose a branch first when they book, and each
      worker belongs to one branch. Both branches show in “Visit us” with a
      Google Map. An inactive branch is hidden from customers.</p>

    <form class="card" (ngSubmit)="save()">
      <h2>{{ form.id ? 'Edit branch' : 'Add a branch' }}</h2>
      <div class="grid two">
        <div>
          <label>Branch name</label>
          <input name="n" [(ngModel)]="form.name" required placeholder="e.g. Bole Branch">
          <label>Location (shown to customers)</label>
          <textarea name="loc" rows="2" [(ngModel)]="form.location"
            placeholder="e.g. Bole Medhanialem, near Edna Mall, Addis Ababa"></textarea>
          <label>Phone</label>
          <input name="ph" [(ngModel)]="form.phone" inputmode="tel" placeholder="0911 23 45 67">
          <label>Opening hours (shown on the branch card)</label>
          <input name="hr" [(ngModel)]="form.hours" placeholder="Leave empty to use the salon opening hours">
          <p class="muted hint">Leave empty — or keep the old default text — and this
            branch automatically follows Salon settings opening/closing and
            Sunday hours, shown in Ethiopian and European time. Only type
            hours here if this branch is genuinely different.</p>
        </div>
        <div>
          <label>Google Maps search words (mapQuery)</label>
          <input name="mq" [(ngModel)]="form.mapQuery"
            placeholder="What to search in Google Maps, e.g. Edna Mall Bole Addis Ababa">
          <p class="muted hint">The map on the website searches these words.
            Leave empty to search the location above.</p>
          <label>Google Maps link (mapUrl, optional)</label>
          <input name="mu" [(ngModel)]="form.mapUrl" inputmode="url"
            placeholder="Paste the salon's Google Maps link for the “Open in Google Maps” button">
          <label>Order on the website (sort)</label>
          <input name="so" type="number" [(ngModel)]="form.sortOrder">
          <label class="check"><input type="checkbox" name="act" [(ngModel)]="form.isActive">
            Active — customers can see and book this branch</label>
        </div>
      </div>
      @if (previewUrl()) {
        <label>Map preview — this is what customers see</label>
        <iframe class="map-preview" [src]="previewUrl()" title="Branch map preview"
          loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      }
      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      @if (err()) { <p class="error">{{ err() }}</p> }
      <p class="row actions" style="margin-top:16px">
        <button class="btn" type="submit" [disabled]="busy()">
          {{ busy() ? 'Saving…' : (form.id ? 'Save changes' : 'Add branch') }}</button>
        @if (form.id) {
          <button class="btn ghost" type="button" (click)="cancelEdit()">Cancel edit</button>
        }
      </p>
    </form>

    <div class="grid branch-list" style="margin-top:20px">
      @for (b of store.allBranches(); track b.id) {
        <article class="card branch-item">
          <h3>{{ b.name }}
            @if (!b.isActive) { <span class="badge closed">inactive</span> }
          </h3>
          @if (b.location) { <p>{{ b.location }}</p> }
          @if (b.phone) { <p class="muted">{{ b.phone }}</p> }
          <p class="muted">{{ store.branchHoursDisplay(b) }}</p>
          <p class="muted">{{ workerCount(b.id) }} worker(s) · order {{ b.sortOrder }}</p>
          <p class="row actions">
            <button class="btn small" (click)="edit(b)">Edit</button>
            <button class="btn small ghost" [disabled]="busy()" (click)="toggleActive(b)">
              {{ b.isActive ? 'Deactivate' : 'Activate' }}</button>
            <a class="btn small ghost" [href]="store.branchMapOpenUrl(b)"
               target="_blank" rel="noopener">Open map</a>
            <button class="btn small danger" [disabled]="busy()" (click)="remove(b)">Delete</button>
          </p>
        </article>
      }
    </div>
    @if (store.allBranches().length === 0) {
      <p class="card" style="margin-top:20px">No branches yet — add your first branch above.</p>
    }`,
  styles: [`
    .two { grid-template-columns: 1fr 1fr; align-items: start; }
    .check { display: flex; gap: 8px; align-items: center; }
    .check input { width: auto; }
    .hint { font-size: 14px; margin: 4px 0 0; }
    .ok { color: #176b2c; font-weight: 600; }
    .error { color: #b3261e; font-weight: 600; overflow-wrap: anywhere; }
    .map-preview { width: 100%; height: 220px; border: 0; border-radius: 16px;
      background: var(--surface-alt); }
    .branch-list { grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); }
    .branch-item { min-width: 0; }
    .branch-item p { margin: 4px 0; overflow-wrap: anywhere; }
    @media (max-width: 800px) { .two { grid-template-columns: 1fr; } }
    @media (max-width: 767px) {
      .actions .btn { flex: 1 1 120px; }
      .map-preview { height: 190px; }
    }`],
})
export class BranchesAdminComponent implements OnInit {
  form: Branch = blank();
  msg = signal(''); err = signal(''); busy = signal(false);

  constructor(public store: StoreService, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    void this.store.reloadOwnerBranches().then(() => {
      if (!this.form.id) this.form = blank(this.nextSort());
    });
    this.form = blank(this.nextSort());
  }

  private nextSort(): number {
    const list = this.store.allBranches();
    return list.length ? Math.max(...list.map((b) => b.sortOrder)) + 1 : 1;
  }

  previewUrl(): SafeResourceUrl | null {
    const q = (this.form.mapQuery || this.form.location || this.form.name).trim();
    if (!q) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      this.store.branchMapEmbedUrl(this.form));
  }

  workerCount(branchId: string): number {
    return this.store.workers().filter((w) => w.branchId === branchId).length;
  }

  edit(b: Branch): void {
    this.form = { ...b }; this.msg.set(''); this.err.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  cancelEdit(): void { this.form = blank(this.nextSort()); this.err.set(''); }

  private fail(e: any, what: string): void {
    const detail = e?.error?.message || e?.message || '';
    this.err.set(`Could not ${what}. ${detail} `
      + 'Check the backend is running with the branches update, then try again.');
  }

  async save(): Promise<void> {
    if (!this.form.name.trim() || this.busy()) return;
    this.busy.set(true); this.msg.set(''); this.err.set('');
    try {
      const saved = await this.store.saveBranch({ ...this.form });
      this.msg.set(`Saved “${saved.name}”.`);
      this.form = blank(this.nextSort());
    } catch (e) { this.fail(e, 'save this branch'); }
    finally { this.busy.set(false); }
  }

  async toggleActive(b: Branch): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true); this.msg.set(''); this.err.set('');
    try {
      await this.store.saveBranch({ ...b, isActive: !b.isActive });
      this.msg.set(b.isActive
        ? `“${b.name}” is now inactive — customers cannot see or book it.`
        : `“${b.name}” is active again.`);
      if (this.form.id === b.id) this.form = { ...this.form, isActive: !b.isActive };
    } catch (e) { this.fail(e, 'change this branch'); }
    finally { this.busy.set(false); }
  }

  async remove(b: Branch): Promise<void> {
    if (this.busy()) return;
    const workers = this.workerCount(b.id);
    const warning = workers
      ? ` ${workers} worker(s) belong to this branch — move them to another branch first if the delete is refused.`
      : '';
    if (!confirm(`Delete branch “${b.name}”?${warning}`)) return;
    this.busy.set(true); this.msg.set(''); this.err.set('');
    try {
      await this.store.deleteBranch(b.id);
      this.msg.set(`Deleted “${b.name}”.`);
      if (this.form.id === b.id) this.form = blank(this.nextSort());
    } catch (e) { this.fail(e, 'delete this branch'); }
    finally { this.busy.set(false); }
  }
}
