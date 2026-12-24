import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoreService } from '../../core/store.service';
import { PictureComponent } from '../../shared/picture.component';

@Component({
  selector: 'app-workers', standalone: true, imports: [RouterLink, PictureComponent],
  template: `
    <section class="block wrap">
      <h1>{{ store.content().teamHeading }}</h1>
      @if (store.content().teamText) { <p class="muted">{{ store.content().teamText }}</p> }
      <div class="row branch-filter" role="group" aria-label="Filter team by branch">
        <button class="chip" [class.on]="!branchFilter()" (click)="branchFilter.set('')">All branches</button>
        @for (br of store.activeBranches(); track br.id) {
          <button class="chip" [class.on]="branchFilter() === br.id" (click)="branchFilter.set(br.id)">{{ br.name }}</button>
        }
      </div>
      <div class="grid team-grid">
        @for (w of teamWorkers(); track w.id) {
            <article class="card worker">
              <div class="pic"><app-picture [src]="w.imageUrl" [alt]="w.name" size="team" focus="person" /></div>
              <div class="pad">
                <h3>{{ w.name }}</h3>
                <p class="muted role">{{ w.role }}</p>
                @if (store.workerBranchLabel(w)) { <p><span class="badge">{{ store.workerBranchLabel(w) }}</span></p> }
                <p class="rating">{{ ratingText(w) }}</p>
                <p class="bio">{{ w.bio }}</p>
                <p class="row specialties">@for (s of w.specialties; track s) { <span class="badge">{{ s }}</span> }</p>
                <a class="btn ghost small" [routerLink]="['/booking']" [queryParams]="{ worker: w.id, branch: w.branchId }">{{ store.content().teamBookPrefix }} {{ w.name.split(' ')[0] }}</a>
              </div>
            </article>
        }
      </div>
      @if (teamWorkers().length === 0) { <p class="card" style="margin-top:16px">No workers are listed at this branch yet.</p> }
    </section>`,
  styles: [`
    .branch-filter{margin-top:16px;flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}
    .branch-filter .chip{flex:0 0 auto}
    .team-grid{margin-top:24px;gap:16px;grid-template-columns:repeat(2,minmax(0,1fr))}
    @media(min-width:1024px){.team-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
    .worker{padding:0;overflow:hidden;display:flex;flex-direction:column;border-radius:20px;box-shadow:0 8px 24px rgba(69,50,39,.08)}
    .worker .pic ::ng-deep .frame{border-radius:0}
    .pad{padding:13px 14px 14px;flex:1;display:flex;flex-direction:column;gap:5px}
    .pad h3{font-size:20px;margin:0;line-height:1.25}
    .pad p{margin:0;font-size:15px;line-height:1.45}.rating{color:var(--accent);font-weight:700}
    .bio{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .specialties{gap:6px}
    .pad .btn{margin-top:8px;align-self:flex-start;padding:7px 14px;font-size:14.5px}
    @media(max-width:767px){.team-grid{gap:10px}.worker{border-radius:17px}.pad{padding:11px 12px 12px}.pad h3{font-size:17px}.pad p{font-size:13.5px}.pad .btn{padding:7px 11px;font-size:13.5px}}
  `],
})
export class WorkersComponent {
  branchFilter = signal('');
  teamWorkers = computed(() => {
    const br = this.store.resolveBranchId(this.branchFilter());
    return this.store.workers().filter((w) => w.active && (!br || !w.branchId || w.branchId === br));
  });
  constructor(public store: StoreService) {}
  ratingText(w: { ratingAverage?: number; ratingCount?: number }): string {
    const n = w.ratingCount ?? 0;
    return n > 0 ? `★ ${(w.ratingAverage ?? 0).toFixed(1)} · ${n} ${n === 1 ? 'rating' : 'ratings'}` : 'No ratings yet';
  }
}
