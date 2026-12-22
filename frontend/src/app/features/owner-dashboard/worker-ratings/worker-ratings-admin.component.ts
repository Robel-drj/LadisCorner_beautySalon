import { Component, OnInit, signal } from '@angular/core';
import { StoreService } from '../../../core/store.service';
import { WorkerRating, WorkerRatingsOverview } from '../../../core/models';
import { formatBothTimes, formatBothCalendars } from '../../../core/ethiopian-calendar';
import { PictureComponent } from '../../../shared/picture.component';

@Component({
  selector: 'app-worker-ratings-admin', standalone: true, imports: [PictureComponent],
  template: `
    <div class="card">
      <p class="eyebrow">Worker ratings</p>
      <h2>Best workers</h2>
      <p class="muted">Customers rate the worker from their finished booking.
        Ranked by average stars, then by number of ratings. Hidden ratings
        do not count on the website.</p>
      @if (error()) { <p class="msg err" role="alert">{{ error() }}</p> }
      @if (loading()) { <p class="muted">Loading ratings…</p> }
      @if (data(); as d) {
        <p class="row totals">
          <span class="badge">{{ d.totalRatings }} total ratings</span>
          <span class="badge">{{ d.visibleRatings }} showing on website</span>
          <button type="button" class="btn small ghost" (click)="load()">Refresh</button>
        </p>
        <div class="ranking">
          @for (w of d.ranking; track w.id; let i = $index) {
            <article class="rank-row" [class.inactive]="!w.active">
              <strong class="place">{{ i + 1 }}</strong>
              <div class="thumb"><app-picture [src]="w.imageUrl" [alt]="w.name" size="thumb" focus="person" /></div>
              <div class="who">
                <h3>{{ w.name }} @if (i === 0 && w.ratingCount > 0) { <span class="badge">Best worker</span> }</h3>
                <p class="muted">{{ w.role }}{{ w.active ? '' : ' · inactive' }}</p>
              </div>
              <div class="score">
                @if (w.ratingCount > 0) {
                  <strong>★ {{ w.ratingAverage.toFixed(1) }}</strong>
                  <span class="muted">{{ w.ratingCount }} {{ w.ratingCount === 1 ? 'rating' : 'ratings' }}</span>
                } @else { <span class="muted">No ratings yet</span> }
              </div>
            </article>
          }
        </div>

        <h3 class="recent-title">Recent ratings</h3>
        @if (d.recent.length === 0) { <p class="muted">No customer ratings yet.</p> }
        <div class="recent">
          @for (r of d.recent; track r.id) {
            <article class="rating-row" [class.hidden-row]="r.hidden">
              <div class="rating-main">
                <p class="stars-line"><span class="stars">{{ starText(r.stars) }}</span>
                  <strong>{{ r.workerName }}</strong>
                  @if (r.hidden) { <span class="badge">Hidden</span> }</p>
                @if (r.comment) { <p>“{{ r.comment }}”</p> }
                <p class="muted small">
                  {{ r.displayName || r.customerName }} · {{ r.serviceName }} ·
                  {{ dateText(r) }} · {{ timeText(r) }} · code {{ r.bookingCode }}
                </p>
              </div>
              <div class="row actions">
                <button type="button" class="btn small ghost" [disabled]="busyId() === r.id"
                        (click)="toggleHidden(r)">{{ r.hidden ? 'Show' : 'Hide' }}</button>
                <button type="button" class="btn small danger" [disabled]="busyId() === r.id"
                        (click)="remove(r)">Delete</button>
              </div>
            </article>
          }
        </div>
      }
    </div>`,
  styles: [`
    .msg{padding:12px 14px;border-radius:12px}
    .err{background:color-mix(in srgb,#c0392b 12%,var(--surface))}
    .totals{align-items:center;gap:10px;flex-wrap:wrap}
    .ranking,.recent{display:grid;gap:12px;margin-top:16px}
    .rank-row,.rating-row{display:flex;gap:14px;align-items:center;
      border:1px solid var(--border);border-radius:16px;padding:14px;background:var(--surface)}
    .rank-row.inactive{opacity:.65}.place{font-size:22px;min-width:28px;text-align:center}
    .thumb{width:64px;flex:0 0 64px}.thumb ::ng-deep .frame{height:64px;border-radius:14px}.who{flex:1;min-width:0}
    .who h3,.who p{margin:0}.score{text-align:right;display:grid;gap:2px}
    .score strong{font-size:21px;color:var(--accent)}
    .recent-title{margin-top:28px}.rating-main{flex:1;min-width:0}
    .rating-main p{margin:4px 0}.stars{color:var(--accent);letter-spacing:.12em}
    .small{font-size:14px}.hidden-row{opacity:.65}.actions{flex-wrap:wrap}
    @media(max-width:767px){
      .rank-row,.rating-row{align-items:flex-start;flex-wrap:wrap}
      .thumb{width:52px;flex-basis:52px}.thumb ::ng-deep .frame{height:52px}.score{margin-left:auto}
      .actions{width:100%}.actions .btn{flex:1;min-height:44px}
    }
  `],
})
export class WorkerRatingsAdminComponent implements OnInit {
  data = signal<WorkerRatingsOverview | null>(null);
  loading = signal(true); error = signal(''); busyId = signal('');
  constructor(private store: StoreService) {}
  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try { this.data.set(await this.store.workerRatingsOverview()); }
    catch (e: any) {
      this.error.set(e?.error?.error?.message
        || 'Could not load worker ratings. Make sure the backend is updated, migrated, and restarted.');
    } finally { this.loading.set(false); }
  }
  starText(n: number): string { return '★'.repeat(n) + '☆'.repeat(5 - n); }
  dateText(r: WorkerRating): string {
    try { return formatBothCalendars(r.bookingDate); } catch { return r.bookingDate; }
  }
  timeText(r: WorkerRating): string {
    try { return formatBothTimes(r.bookingTime); } catch { return r.bookingTime; }
  }
  async toggleHidden(r: WorkerRating): Promise<void> {
    this.busyId.set(r.id); this.error.set('');
    try { await this.store.setWorkerRatingHidden(r.id, !r.hidden); await this.load(); }
    catch { this.error.set('Could not change that rating. Please try again.'); }
    finally { this.busyId.set(''); }
  }
  async remove(r: WorkerRating): Promise<void> {
    if (!confirm(`Delete this ${r.stars}-star rating for ${r.workerName}?`)) return;
    this.busyId.set(r.id); this.error.set('');
    try { await this.store.deleteWorkerRating(r.id); await this.load(); }
    catch { this.error.set('Could not delete that rating. Please try again.'); }
    finally { this.busyId.set(''); }
  }
}
