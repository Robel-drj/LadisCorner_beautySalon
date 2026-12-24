import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import { Booking, BookingStatus, Category, PaymentMethod, Service } from '../../../core/models';
import { bookingWindow, eligibleWorkers, formatDuration, selectedServiceTotals } from '../../booking/booking-logic';
import { formatBothCalendars, formatBothTimes } from '../../../core/ethiopian-calendar';

@Component({
  selector: 'app-bookings-admin', standalone: true, imports: [FormsModule],
  template: `
    <h1>Bookings</h1>
    <div class="grid stats">
      <div class="card"><strong>{{ count('pending') }}</strong><br><span class="muted">Pending</span></div>
      <div class="card"><strong>{{ count('confirmed') }}</strong><br><span class="muted">Confirmed</span></div>
      <div class="card"><strong>{{ todayCount() }}</strong><br><span class="muted">Today</span></div>
      <div class="card"><strong>{{ store.blocked().length }}</strong><br><span class="muted">Blocked slots</span></div>
    </div>

    <div class="card" style="margin-top:20px">
      <div class="row">
        <input type="date" [(ngModel)]="filterDate" style="max-width:200px" aria-label="Filter by date">
        <select [(ngModel)]="statusFilter" style="max-width:200px" aria-label="Filter by status">
          <option value="">All statuses</option>
          @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
        </select>
        <select [(ngModel)]="branchFilter" (ngModelChange)="onBranchFilter($event)"
                style="max-width:220px" aria-label="Filter by branch">
          <option value="">All branches</option>
          @for (b of store.allBranches(); track b.id) {
            <option [value]="b.id">{{ b.name }}{{ b.isActive ? '' : ' (inactive)' }}</option>
          }
        </select>
        <button class="btn small ghost" (click)="filterDate = ''">Show all dates</button>
      </div>

      @if (filtered().length === 0) { <p class="muted">No bookings match.</p> }
      <div class="scroll"><table>
        <thead><tr><th>When</th><th>Customer</th><th>Service / stylist</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          @for (b of filtered(); track b.id) {
            <tr>
              <td><strong>{{ bothDates(b.date) }}</strong><br>{{ bothTimes(b.time) }}@if (bookingFinish(b)) { – {{ bothTimes(bookingFinish(b)) }} }@if (b.durationMin) {<br><span class="muted">{{ durationLabel(b.durationMin) }}</span>}@if (bookingNext(b)) {<br><small class="muted">Next booking: {{ bothTimes(bookingNext(b)) }}</small>}<br><span class="muted">{{ b.code }}</span></td>
              <td>{{ b.customerName }}<br><span class="muted">{{ b.phone }}</span>
                  @if (b.walkIn) { <br><span class="badge">walk-in</span> }</td>
              <td>{{ store.bookingServiceLabel(b) }}<br><span class="muted">{{ money(store.bookingTotalPrice(b)) }}@if(b.durationMin){ · {{ durationLabel(b.durationMin) }}}</span><br>
                  <span class="muted">{{ store.workerName(b.workerId) }}</span>
                  @if ((b.services?.length || 0) > 1 && b.mainServiceName) {
                    <br><small class="muted">Main worker for longest service: {{ b.mainServiceName }}@if (b.mainServiceDurationMin) { · {{ durationLabel(b.mainServiceDurationMin) }} }</small>
                  }
                  @if (store.bookingBranchLabel(b)) {
                    <br><span class="badge">{{ store.bookingBranchLabel(b) }}</span>
                  }</td>
              <td><span class="badge">{{ b.status }}</span>
                @if (b.paymentStatus) {
                  <br><span class="badge">{{ paymentLabel(b) }}</span>
                  <br><small class="muted">Paid {{ money(b.amountPaid || 0) }} · Due {{ money(b.balanceDue || 0) }}</small>
                  @if ((b.refundDue || 0) > 0) { <br><small class="error">Refund due {{ money(b.refundDue || 0) }}</small> }
                } @else if (b.status === 'pending') {
                  <br><small class="muted">Confirm to create income</small>
                }
              </td>
              <td>
                <div class="row acts">
                  @if (b.status === 'pending') {
                    <button class="btn small" (click)="set(b, 'confirmed')">Confirm</button> }
                  @if (b.status === 'confirmed' || b.status === 'pending') {
                    <button class="btn small ghost" (click)="set(b, 'finished')">Finish</button>
                    <button class="btn small ghost" (click)="set(b, 'no-show')">No-show</button>
                    <button class="btn small ghost" (click)="startMove(b)">Move</button>
                    <button class="btn small ghost" (click)="set(b, 'released')"
                            title="Free this time slot for other customers">Release slot</button>
                    <button class="btn small danger" (click)="set(b, 'cancelled')">Cancel</button>
                  }
                  @if ((b.balanceDue || 0) > 0) {
                    <button class="btn small" (click)="startPayment(b)">Record payment</button>
                  }
                </div>
                @if (payingId() === b.id) {
                  <form class="row" style="margin-top:10px" (ngSubmit)="savePayment(b)">
                    <input type="number" name="payAmount" [(ngModel)]="pay.amount"
                           min="0.01" step="0.01" style="max-width:140px" aria-label="Payment amount ETB">
                    <select name="payMethod" [(ngModel)]="pay.paymentMethod" style="max-width:150px">
                      @for (m of methods; track m) { <option [value]="m">{{ m }}</option> }
                    </select>
                    <input type="date" name="payDate" [(ngModel)]="pay.paymentDate" style="max-width:160px">
                    <button class="btn small" type="submit" [disabled]="paying()">Save payment</button>
                    <button class="btn small ghost" type="button" (click)="payingId.set('')">Close</button>
                  </form>
                  @if (paymentError()) { <p class="error">{{ paymentError() }}</p> }
                }
                @if (movingId() === b.id) {
                  <div class="row" style="margin-top:10px">
                    <input type="date" [(ngModel)]="moveDate" style="max-width:170px">
                    <select [(ngModel)]="moveTime" style="max-width:130px">
                      @for (t of store.slots(); track t) {
                        <option [value]="t" [disabled]="store.isSlotTaken(moveDate, t, b.workerId, b.branchId, b.durationMin || store.bookingStep(), b.id)">{{ bothTimes(t) }}</option>
                      }
                    </select>
                    <span class="muted">Finish {{ bothTimes(moveWindow(b).finishTime) }} · next {{ bothTimes(moveWindow(b).nextAvailableTime) }}</span>
                    <button class="btn small" (click)="saveMove(b)">Save move</button>
                    <button class="btn small ghost" (click)="movingId.set('')">Close</button>
                  </div>
                }
              </td>
            </tr>
          }
        </tbody>
      </table></div>
    </div>

    <div class="grid two" style="margin-top:20px">
      <form class="card" (ngSubmit)="addWalkIn()">
        <h2>Add walk-in</h2>
        <label>Customer name</label><input name="wn" [(ngModel)]="walk.name" required>
        <label>Phone</label><input name="wp" [(ngModel)]="walk.phone" required>
        <label>Services or packages — choose one or more</label>
        <div class="servicegrid">
          @for (c of walkCategories; track c) {
            @if (walkByCat(c).length) {
              <div class="servicehead">{{ c === 'Bridal & Packages' ? 'Packages' : c }}</div>
              @for (svc of walkByCat(c); track svc.id) {
                <label class="servicecard" [class.on]="walk.selectedIds.includes(svc.id)">
                  <input type="checkbox" [name]="'walk-service-' + svc.id"
                         [checked]="walk.selectedIds.includes(svc.id)"
                         (change)="toggleWalkService(svc.id, $any($event.target).checked)">
                  <span><strong>{{ svc.name }}</strong><br>
                    <span class="muted">{{ svc.category }} · {{ svc.price.toLocaleString() }} birr · {{ durationLabel(svc.durationMin) }}</span></span>
                </label>
              }
            }
          }
        </div>
        @if (!walk.selectedIds.length) { <p class="error">Choose at least one service or package.</p> }
        <div class="summary"><strong>Selected services</strong>
          @if (walkSelectedServices().length) {
            <ul class="selectedlist">
              @for (svc of walkSelectedServices(); track svc.id) {
                <li><span>✓ {{ svc.name }} <span class="muted">({{ svc.category }})</span></span>
                    <strong>{{ svc.price.toLocaleString() }} birr</strong></li>
              }
            </ul>
          }
          <strong>Total price: {{ walkTotalPrice().toLocaleString() }} birr</strong>
          · Total time: {{ durationLabel(walkTotalDuration()) }}</div>
        <label>Branch</label>
        <select name="wb" [(ngModel)]="walk.branchId" (ngModelChange)="onWalkBranch($event)" required>
          <option value="" disabled>Choose branch</option>
          @for (b of store.activeBranches(); track b.id) { <option [value]="b.id">{{ b.name }}</option> }
        </select>
        <label>Stylist</label>
        <select name="ww" [(ngModel)]="walk.workerId" [disabled]="!walk.branchId">
          <option value="any">{{ walk.branchId ? 'Any available at this branch' : 'Choose a branch first' }}</option>
          @for (w of walkWorkers(); track w.id) { <option [value]="w.id">{{ w.name }}</option> }
        </select>
        @if (walkMainWorkerMessage()) {
          <p class="muted">{{ walkMainWorkerMessage() }}</p>
        }
        @if (walk.branchId && walkWorkers().length === 0) {
          <p class="error">{{ walkNoWorkerMessage() }}</p>
        }
        <label>Date</label><input type="date" name="wd" [(ngModel)]="walk.date" required>
        <label>Time</label>
        <select name="wt" [(ngModel)]="walk.time">
          @for (t of store.slots(); track t) {
            <option [value]="t" [disabled]="store.isSlotTaken(walk.date, t, walk.workerId, walk.branchId, walkTotalDuration() || store.bookingStep())">{{ bothTimes(t) }}</option>
          }
        </select>
        @if (walk.time && walkTotalDuration()) {
          <div class="summary" aria-live="polite">
            Start: <strong>{{ bothTimes(walkWindow().time) }}</strong><br>
            Total duration: <strong>{{ durationLabel(walkWindow().durationMin) }}</strong><br>
            Finish: <strong>{{ bothTimes(walkWindow().finishTime) }}</strong><br>
            Next booking can start at: <strong>{{ bothTimes(walkWindow().nextAvailableTime) }}</strong>
          </div>
        }
        <p style="margin-top:16px"><button class="btn" type="submit">Add walk-in booking</button></p>
      </form>

      <form class="card" (ngSubmit)="block()">
        <h2>Block a time slot</h2>
        <p class="muted">Blocked times cannot be booked online (breaks, holidays, private events).</p>
        <label>Date</label><input type="date" name="bd" [(ngModel)]="blk.date" required>
        <label>Time</label>
        <select name="bt" [(ngModel)]="blk.time">
          @for (t of store.slots(); track t) { <option [value]="t">{{ bothTimes(t) }}</option> }
        </select>
        <label>Stylist</label>
        <select name="bw" [(ngModel)]="blk.workerId">
          <option value="any">Whole salon</option>
          @for (w of store.workers(); track w.id) { <option [value]="w.id">{{ w.name }}</option> }
        </select>
        <label>Reason</label><input name="br" [(ngModel)]="blk.reason" placeholder="e.g. Lunch break">
        <p style="margin-top:16px"><button class="btn" type="submit">Block slot</button></p>
        @for (x of store.blocked(); track x.id) {
          <p class="row"><span class="badge">{{ x.date }} {{ bothTimes(x.time) }}@if (x.endTime) { – {{ bothTimes(x.endTime) }} }</span>
            {{ store.workerName(x.workerId) }} — {{ x.reason }}
            <button type="button" class="btn small ghost" (click)="store.unblockSlot(x.id)">Unblock</button></p>
        }
      </form>
    </div>`,
  styles: [`
    .stats { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
    .stats strong { font-size: 28px; color: var(--primary); }
    .two { grid-template-columns: 1fr 1fr; align-items: start; }
    .scroll { overflow-x: auto; } .acts .btn { padding: 5px 10px; }
    @media (max-width: 900px) { .two { grid-template-columns: 1fr; } }
  .error { color: #b3261e; font-weight: 600; }
  .servicegrid{display:grid;gap:8px;margin:10px 0;max-height:420px;overflow-y:auto;padding-right:2px}.servicehead{font-weight:700;color:var(--muted);padding-top:8px}.servicecard{display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid var(--border);border-radius:14px;cursor:pointer}.servicecard.on{border-color:var(--primary);background:var(--surface-alt)}.servicecard input{width:22px;height:22px;flex:0 0 22px}.selectedlist{list-style:none;margin:8px 0;padding:0}.selectedlist li{display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px solid var(--border)}.summary{padding:12px;border:1px solid var(--border);border-radius:14px;background:var(--surface-alt);line-height:1.55}
  @media(max-width:767px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.row input,.row select{max-width:none!important;flex:1 1 150px}.acts{display:flex;flex-wrap:wrap;gap:6px}.acts .btn{min-height:44px;padding:8px 12px}td{min-width:130px}}`],
})
export class BookingsAdminComponent {
  statuses: BookingStatus[] = ['pending', 'confirmed', 'finished', 'cancelled', 'no-show', 'released'];
  filterDate = new Date().toISOString().slice(0, 10);
  statusFilter = ''; branchFilter = '';
  movingId = signal(''); moveDate = ''; moveTime = '';
  payingId = signal(''); paying = signal(false); paymentError = signal('');
  methods: PaymentMethod[] = ['Cash', 'Telebirr', 'Bank transfer', 'Card', 'Other'];
  pay = { amount: 0, paymentMethod: 'Cash' as PaymentMethod,
          paymentDate: new Date().toISOString().slice(0, 10) };
  walkCategories: Category[] = ['Bridal & Packages', 'Hair', 'Makeup', 'Nails'];
  walk = { name: '', phone: '', serviceId: '', selectedIds: [] as string[],
           workerId: 'any', branchId: '',
           date: new Date().toISOString().slice(0, 10), time: '09:00' };
  blk = { date: new Date().toISOString().slice(0, 10), time: '13:00', workerId: 'any', reason: '' };

  filtered(): Booking[] {
    return this.store.bookings()
      .filter((b) => (!this.filterDate || b.date === this.filterDate) &&
                     (!this.statusFilter || b.status === this.statusFilter) &&
                     (!this.branchFilter || b.branchId === this.branchFilter))
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  }

  constructor(public store: StoreService) {
    void store.reloadOwnerBookings(); // fresh DB bookings + blocked slots
    void store.reloadOwnerBranches();
    this.walk.serviceId = store.services().find(s=>s.category!=='Bridal & Packages')?.id ?? store.services()[0]?.id ?? '';
    this.walk.selectedIds = this.walk.serviceId ? [this.walk.serviceId] : [];
    this.walk.time = store.slots()[0] ?? '09:00';
    this.walk.branchId = store.activeBranches()[0]?.id ?? '';
  }
  /** Server-side branch filter (?branchId=); local filter above also
   * applies so walk-ins added here respect it immediately. */
  onBranchFilter(branchId: string): void {
    this.branchFilter = branchId;
    void this.store.reloadOwnerBookings(branchId || undefined);
  }
  walkEligibility() {
    return eligibleWorkers(
      this.store.workersForBranch(this.walk.branchId),
      this.walkSelectedServices(),
    );
  }
  walkWorkers() { return this.walkEligibility().workers; }
  walkMainWorkerMessage(): string {
    const e = this.walkEligibility();
    if (!this.walk.branchId || this.walkSelectedServices().length <= 1
      || !e.fallback || !e.mainService || !e.workers.length) return '';
    return `Main worker will be chosen for ${e.mainService.name} (${this.durationLabel(e.mainService.durationMin)}). Salon will arrange the other selected services.`;
  }
  walkNoWorkerMessage(): string {
    const branchWorkers = this.store.workersForBranch(this.walk.branchId);
    if (!branchWorkers.length) {
      return 'No workers at this branch yet — add one in the Workers tab.';
    }
    const main = this.walkEligibility().mainService;
    return `No worker for ${main?.name || 'the selected service'} at this branch yet — assign one in the Workers tab.`;
  }
  walkByCat(category: Category): Service[] {
    return this.store.services().filter((s) => s.active && s.category === category);
  }
  walkSelectedServices(): Service[] {
    return this.walk.selectedIds
      .map((id) => this.store.services().find((s) => s.id === id && s.active))
      .filter((s): s is Service => !!s);
  }
  walkLabel(): string { return selectedServiceTotals(this.walkSelectedServices()).label; }
  walkTotalPrice(): number { return selectedServiceTotals(this.walkSelectedServices()).totalPrice; }
  walkTotalDuration(): number { return selectedServiceTotals(this.walkSelectedServices()).durationMin; }
  durationLabel(min: number): string { return formatDuration(min); }
  bookingFinish(b: Booking): string {
    if (b.finishTime || b.endTime) return (b.finishTime || b.endTime)!;
    return b.durationMin ? bookingWindow({
      time: b.time, durationMin: b.durationMin,
      slotMinutes: this.store.bookingStep(),
    }).finishTime : '';
  }
  bookingNext(b: Booking): string {
    if (b.nextAvailableTime) return b.nextAvailableTime;
    return b.durationMin ? bookingWindow({
      time: b.time, durationMin: b.durationMin,
      slotMinutes: this.store.bookingStep(),
    }).nextAvailableTime : '';
  }
  moveWindow(b: Booking) {
    return bookingWindow({
      time: this.moveTime || b.time,
      durationMin: b.durationMin || this.store.bookingStep(),
      slotMinutes: this.store.bookingStep(),
      openTime: this.store.settings().openTime,
    });
  }
  walkWindow() {
    return bookingWindow({
      time: this.walk.time, durationMin: this.walkTotalDuration(),
      slotMinutes: this.store.bookingStep(),
      openTime: this.store.settings().openTime,
    });
  }
  toggleWalkService(id: string, checked: boolean): void {
    this.walk.selectedIds = checked
      ? [...new Set([...this.walk.selectedIds, id])]
      : this.walk.selectedIds.filter((x) => x !== id);
    this.walk.serviceId = this.walk.selectedIds[0] ?? '';
    if (this.walk.workerId !== 'any'
        && !this.walkWorkers().some((w) => w.id === this.walk.workerId)) {
      this.walk.workerId = 'any';
    }
  }
  onWalkBranch(branchId: string): void {
    this.walk.branchId = branchId;
    this.walk.workerId = 'any'; // workers belong to one branch only
  }
  bothDates(iso: string): string { return formatBothCalendars(iso); }
  bothTimes(t: string): string { return formatBothTimes(t); }
  count(s: BookingStatus): number { return this.store.bookings().filter((b) => b.status === s).length; }
  todayCount(): number {
    const t = new Date().toISOString().slice(0, 10);
    return this.store.bookings().filter((b) => b.date === t && b.status !== 'cancelled').length;
  }
  set(b: Booking, status: BookingStatus): void { this.store.updateBooking(b.id, { status }); }
  money(value: number): string {
    return `${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`;
  }
  paymentLabel(b: Booking): string {
    return { expected: 'unpaid', partial: 'partially paid', paid: 'paid',
      void: 'income void', refund_due: 'refund due', refunded: 'refunded' }[b.paymentStatus || 'expected'];
  }
  startPayment(b: Booking): void {
    this.payingId.set(b.id);
    this.paymentError.set('');
    this.pay.amount = b.balanceDue || 0;
    this.pay.paymentDate = new Date().toISOString().slice(0, 10);
  }
  async savePayment(b: Booking): Promise<void> {
    this.paying.set(true);
    this.paymentError.set('');
    try {
      await this.store.recordBookingPayment(b.id, {
        amount: Number(this.pay.amount), paymentMethod: this.pay.paymentMethod,
        paymentDate: this.pay.paymentDate, reference: b.code,
      });
      this.payingId.set('');
    } catch (err) {
      const anyErr = err as { error?: { message?: string } };
      this.paymentError.set(anyErr?.error?.message || 'Payment could not be saved.');
    } finally {
      this.paying.set(false);
    }
  }
  startMove(b: Booking): void { this.movingId.set(b.id); this.moveDate = b.date; this.moveTime = b.time; }
  saveMove(b: Booking): void {
    this.store.updateBooking(b.id, { date: this.moveDate, time: this.moveTime, status: 'confirmed' });
    this.movingId.set('');
  }
  addWalkIn(): void {
    // Resolve a placeholder id if real branches loaded after opening,
    // and never save a worker from a different branch than chosen.
    this.walk.branchId = this.store.branchById(this.walk.branchId)?.id
      ?? this.store.resolveBranchId(this.walk.branchId);
    if (!this.walk.name.trim() || !this.walkSelectedServices().length || !this.walk.branchId) return;
    if (this.walk.workerId !== 'any'
        && !this.walkWorkers().some((w) => w.id === this.walk.workerId)) {
      this.walk.workerId = 'any';
    }
    const selected = this.walkSelectedServices();
    this.store.addWalkIn({ serviceId: selected[0].id,
      serviceIds: selected.map((s) => s.id),
      services: selected.map((s) => ({ id: s.id, serviceId: s.id, name: s.name,
        category: s.category, price: s.price, durationMin: s.durationMin })),
      serviceNames: this.walkLabel(), totalPrice: this.walkTotalPrice(),
      durationMin: this.walkTotalDuration(),
      workerId: this.walk.workerId,
      branchId: this.walk.branchId,
      date: this.walk.date, time: this.walk.time,
      customerName: this.walk.name.trim(), phone: this.walk.phone.trim() });
    this.walk.name = ''; this.walk.phone = ''; this.filterDate = this.walk.date;
  }
  block(): void {
    this.store.blockSlot({ ...this.blk, reason: this.blk.reason.trim() || 'Blocked by owner' });
    this.blk.reason = '';
  }
}
