import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../../../core/store.service';
import {
  FinanceEntry, FinanceOverview, FinancePayment, FinanceRecurring, PaymentMethod,
} from '../../../core/models';

type Section = 'overview' | 'entries' | 'bookings' | 'recurring';
type Preset = 'today' | 'week' | 'month' | 'last-month' | 'custom';

function salonToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function monthStart(date: string): string { return `${date.slice(0, 7)}-01`; }
function monthEnd(date: string): string {
  const [y, m] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

@Component({
  selector: 'app-finance-admin', standalone: true, imports: [FormsModule],
  template: `
    <div class="finance">
      <div class="row between">
        <div>
          <h1>Income &amp; expenses</h1>
          <p class="muted">Confirmed bookings become expected income automatically.
            Record payment when money is received.</p>
        </div>
        <div class="row no-print">
          <button class="btn small ghost" type="button" (click)="exportCsv()">Export CSV</button>
          <button class="btn small ghost" type="button" (click)="printReport()">Print report</button>
        </div>
      </div>

      <div class="card filters no-print">
        <div class="row presets">
          @for (p of presets; track p.value) {
            <button type="button" class="btn small" [class.ghost]="preset !== p.value"
                    (click)="setPreset(p.value)">{{ p.label }}</button>
          }
        </div>
        <div class="filter-grid">
          <label>From<input type="date" [(ngModel)]="from" (ngModelChange)="preset='custom'"></label>
          <label>To<input type="date" [(ngModel)]="to" (ngModelChange)="preset='custom'"></label>
          <label>Branch
            <select [(ngModel)]="branchId">
              <option value="">All branches</option>
              @for (b of store.allBranches(); track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </label>
          <label>Type
            <select [(ngModel)]="entryType">
              <option value="">Income + expenses</option>
              <option value="income">Income only</option>
              <option value="expense">Expenses only</option>
            </select>
          </label>
          <label>Category<input [(ngModel)]="categoryFilter" placeholder="e.g. Rent"></label>
          <label>Payment method
            <select [(ngModel)]="paymentMethodFilter">
              <option value="">All methods</option>
              @for (m of methods; track m) { <option [value]="m">{{ m }}</option> }
            </select>
          </label>
          <label>Search<input [(ngModel)]="search" placeholder="Customer, vendor, code, note"></label>
          <button class="btn" type="button" (click)="load()" [disabled]="loading()">
            {{ loading() ? 'Loading…' : 'Apply filters' }}
          </button>
        </div>
      </div>

      @if (error()) { <p class="error card">{{ error() }}</p> }
      @if (message()) { <p class="success card">{{ message() }}</p> }

      <nav class="tabs no-print" aria-label="Finance sections">
        <button type="button" [class.on]="section() === 'overview'" (click)="section.set('overview')">Overview</button>
        <button type="button" [class.on]="section() === 'entries'" (click)="section.set('entries')">Entries</button>
        <button type="button" [class.on]="section() === 'bookings'" (click)="section.set('bookings')">Booking payments</button>
        <button type="button" [class.on]="section() === 'recurring'" (click)="section.set('recurring')">Recurring &amp; budgets</button>
      </nav>

      @if (data(); as d) {
        @if (section() === 'overview') {
          <div class="grid cards">
            <div class="card metric"><span>Expected confirmed income</span><strong>{{ money(d.summary.expectedIncome) }}</strong><small>{{ d.summary.incomeCount }} income entries</small></div>
            <div class="card metric good"><span>Received income</span><strong>{{ money(d.summary.receivedIncome) }}</strong><small>Money actually received in this period</small></div>
            <div class="card metric warn"><span>Outstanding balance</span><strong>{{ money(d.summary.outstandingBalance) }}</strong><small>Confirmed but not fully paid</small></div>
            <div class="card metric bad"><span>Expenses</span><strong>{{ money(d.summary.expenses) }}</strong><small>{{ d.summary.expenseCount }} expense entries</small></div>
            <div class="card metric" [class.good]="d.summary.netProfit >= 0" [class.bad]="d.summary.netProfit < 0"><span>Net profit</span><strong>{{ money(d.summary.netProfit) }}</strong><small>Received − expenses</small></div>
            <div class="card metric"><span>Projected net</span><strong>{{ money(d.summary.projectedNet) }}</strong><small>Expected − expenses</small></div>
            @if (d.summary.refundDue > 0) {
              <div class="card metric bad"><span>Refund due</span><strong>{{ money(d.summary.refundDue) }}</strong><small>Paid money to return</small></div>
            }
          </div>

          <div class="card">
            <h2>Income vs expenses by {{ d.groupBy }}</h2>
            @if (d.chart.length === 0) { <p class="muted">No finance entries in this period yet.</p> }
            <div class="chart" role="img" aria-label="Income and expense bar chart">
              @for (bar of d.chart; track bar.label) {
                <div class="bar-group">
                  <div class="bars">
                    <span class="bar income" [style.height.%]="barHeight(bar.receivedIncome)"
                          [title]="'Received ' + money(bar.receivedIncome)"></span>
                    <span class="bar expected" [style.height.%]="barHeight(bar.expectedIncome)"
                          [title]="'Expected ' + money(bar.expectedIncome)"></span>
                    <span class="bar expense" [style.height.%]="barHeight(bar.expenses)"
                          [title]="'Expenses ' + money(bar.expenses)"></span>
                  </div>
                  <small>{{ bar.label }}</small>
                  <small class="muted">Net {{ money(bar.net) }}</small>
                </div>
              }
            </div>
            <p class="legend"><i class="income"></i> Received <i class="expected"></i> Expected <i class="expense"></i> Expenses</p>
          </div>

          <div class="grid two">
            <div class="card">
              <h2>Daily cash closing by payment method</h2>
              <div class="scroll"><table>
                <thead><tr><th>Method</th><th>Received</th><th>Refunds</th><th>Expenses paid</th><th>Net</th></tr></thead>
                <tbody>
                  @for (row of d.dailyClosing; track row.method) {
                    <tr><td>{{ row.method }}</td><td>{{ money(row.incomeReceived) }}</td>
                      <td>{{ money(row.refunds) }}</td><td>{{ money(row.expensesPaid) }}</td>
                      <td><strong>{{ money(row.net) }}</strong></td></tr>
                  }
                </tbody>
              </table></div>
            </div>
            <div class="card">
              <h2>Category breakdown</h2>
              @if (d.categories.length === 0) { <p class="muted">Nothing yet.</p> }
              @for (row of d.categories; track row.key) {
                <div class="break-row"><span>{{ row.label }} <small class="muted">({{ row.count }})</small></span>
                  <strong>{{ money(row.expected || row.expenses) }}</strong></div>
              }
            </div>
          </div>

          <div class="grid three">
            <div class="card"><h2>Top services / packages</h2>
              @for (row of d.services.slice(0, 8); track row.key) {
                <div class="break-row"><span>{{ row.label }}</span><strong>{{ money(row.expected) }}</strong></div>
                <small class="muted">Received {{ money(row.received) }} · Due {{ money(row.outstanding) }}</small>
              } @empty { <p class="muted">No booking income yet.</p> }
            </div>
            <div class="card"><h2>Worker income</h2>
              @for (row of d.workers.slice(0, 8); track row.key) {
                <div class="break-row"><span>{{ row.label }}</span><strong>{{ money(row.expected) }}</strong></div>
                <small class="muted">Received {{ money(row.received) }} · Due {{ money(row.outstanding) }}</small>
              } @empty { <p class="muted">No worker income yet.</p> }
            </div>
            <div class="card"><h2>Branch comparison</h2>
              @for (row of d.branches; track row.key) {
                <div class="break-row"><span>{{ row.label }}</span><strong>{{ money(row.expected - row.expenses) }}</strong></div>
                <small class="muted">Expected {{ money(row.expected) }} · Received {{ money(row.received) }} · Expenses {{ money(row.expenses) }}</small>
              } @empty { <p class="muted">No branch entries yet.</p> }
            </div>
          </div>
        }

        @if (section() === 'entries' || section() === 'bookings') {
          <div class="grid entry-layout">
            <form class="card no-print" (ngSubmit)="saveEntry()">
              <h2>{{ editingId ? 'Edit entry' : 'Add income / expense' }}</h2>
              @if (editingSource === 'booking') {
                <p class="muted">Booking amount/date/category come from the booking.
                  You can edit note, reference, customer and tip here.</p>
              }
              <label>Type
                <select name="type" [(ngModel)]="form.entryType" (ngModelChange)="onTypeChange()"
                        [disabled]="editingSource === 'booking'">
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                </select>
              </label>
              <label>Date<input type="date" name="date" [(ngModel)]="form.entryDate" required
                                [disabled]="editingSource === 'booking'"></label>
              <label>Category
                <select name="category" [(ngModel)]="form.category"
                        [disabled]="editingSource === 'booking'">
                  @for (c of categoryOptions(); track c) { <option [value]="c">{{ c }}</option> }
                </select>
              </label>
              <label>Custom category (optional)
                <input name="customCategory" [(ngModel)]="form.customCategory"
                       placeholder="Type your own category"
                       [disabled]="editingSource === 'booking'"></label>
              <label>Amount (ETB)<input type="number" name="amount" [(ngModel)]="form.amount"
                                         min="0.01" step="0.01" required
                                         [disabled]="editingSource === 'booking'"></label>
              @if (form.entryType === 'income') {
                <label>Tip (ETB)<input type="number" name="tip" [(ngModel)]="form.tipAmount"
                                        min="0" step="0.01"></label>
                <label>Already paid (ETB)
                  <input type="number" name="paid" [(ngModel)]="form.amountPaid" min="0" step="0.01"
                         [disabled]="editingSource === 'booking'">
                  <small class="muted">Leave equal to amount if fully paid, 0 if unpaid, or part amount.</small>
                </label>
              }
              <label>Payment method
                <select name="method" [(ngModel)]="form.paymentMethod">
                  @for (m of methods; track m) { <option [value]="m">{{ m }}</option> }
                </select>
              </label>
              <label>Payment date<input type="date" name="paymentDate" [(ngModel)]="form.paymentDate"></label>
              <label>Branch
                <select name="branch" [(ngModel)]="form.branchId" [disabled]="editingSource === 'booking'">
                  <option value="">No branch / whole salon</option>
                  @for (b of store.allBranches(); track b.id) { <option [value]="b.id">{{ b.name }}</option> }
                </select>
              </label>
              @if (form.entryType === 'income') {
                <label>Worker (optional)
                  <select name="worker" [(ngModel)]="form.workerId" [disabled]="editingSource === 'booking'">
                    <option value="">No worker</option>
                    @for (w of store.workers(); track w.id) { <option [value]="w.id">{{ w.name }}</option> }
                  </select>
                </label>
              }
              <label>{{ form.entryType === 'income' ? 'Customer' : 'Vendor / paid to' }}
                <input name="counterparty" [(ngModel)]="form.counterparty"></label>
              <label>Reference / receipt number<input name="reference" [(ngModel)]="form.reference"></label>
              <label>Note<textarea name="note" [(ngModel)]="form.note" rows="3"></textarea></label>
              <div class="row">
                <button class="btn" type="submit" [disabled]="saving()">{{ editingId ? 'Save changes' : 'Add entry' }}</button>
                @if (editingId) { <button class="btn ghost" type="button" (click)="resetForm()">Cancel edit</button> }
              </div>
            </form>

            <div class="card">
              <h2>{{ section() === 'bookings' ? 'Booking payments' : 'Entries' }}</h2>
              @if (visibleEntries().length === 0) {
                <p class="muted">{{ section() === 'bookings'
                  ? 'No confirmed booking income in this period. Confirm a booking and it will appear here as unpaid expected income.'
                  : 'No entries match these filters.' }}</p>
              }
              <div class="entry-list">
                @for (e of visibleEntries(); track e.id) {
                  <article class="entry" [class.expense]="e.entryType === 'expense'">
                    <div class="row between">
                      <div>
                        <strong>{{ e.category }}</strong>
                        <span class="badge">{{ statusLabel(e) }}</span>
                        @if (e.source === 'booking') { <span class="badge">automatic booking</span> }
                        <br><small class="muted">{{ e.entryDate }} · {{ e.serviceName || e.counterparty || '—' }}
                          @if (e.bookingCode) { · {{ e.bookingCode }} }
                          @if (e.branchName) { · {{ e.branchName }} }
                          @if (e.workerName) { · {{ e.workerName }} }</small>
                      </div>
                      <div class="amount">
                        <strong>{{ e.entryType === 'expense' ? '−' : '+' }}{{ money(e.totalDue) }}</strong>
                        @if (e.entryType === 'income') {
                          <br><small>Received {{ money(e.receivedAmount) }} · Due {{ money(e.balanceDue) }}</small>
                          @if (e.refundDue > 0) { <br><small class="danger-text">Refund due {{ money(e.refundDue) }}</small> }
                        }
                      </div>
                    </div>
                    @if (e.note || e.reference) {
                      <p class="muted">{{ e.note }} @if (e.reference) { <span>Ref: {{ e.reference }}</span> }</p>
                    }
                    <div class="row no-print">
                      @if (e.entryType === 'income' && e.balanceDue > 0) {
                        <button class="btn small" type="button" (click)="startPayment(e, 'payment', true)">Mark fully paid</button>
                        <button class="btn small ghost" type="button" (click)="startPayment(e, 'payment', false)">Record partial</button>
                      }
                      @if (e.entryType === 'income' && e.receivedAmount > 0) {
                        <button class="btn small ghost" type="button" (click)="startPayment(e, 'refund', false)">Record refund</button>
                      }
                      <button class="btn small ghost" type="button" (click)="editEntry(e)">Edit</button>
                      @if (e.source !== 'booking') {
                        <button class="btn small danger" type="button" (click)="deleteEntry(e)">Delete</button>
                      }
                      <button class="btn small ghost" type="button" (click)="togglePayments(e.id)">
                        {{ expandedEntryId() === e.id ? 'Hide payments' : 'Payments' }}
                      </button>
                    </div>

                    @if (paymentEntryId() === e.id) {
                      <form class="payment-form no-print" (ngSubmit)="savePayment(e)">
                        <h3>{{ paymentForm.kind === 'refund' ? 'Record refund' : 'Record payment' }}</h3>
                        <label>Amount (ETB)<input type="number" name="payAmount" [(ngModel)]="paymentForm.amount"
                                                   min="0.01" step="0.01" required></label>
                        @if (paymentForm.kind === 'payment') {
                          <label>Extra tip (ETB)<input type="number" name="payTip" [(ngModel)]="paymentForm.tipAmount"
                                                        min="0" step="0.01"></label>
                        }
                        <label>Method
                          <select name="payMethod" [(ngModel)]="paymentForm.paymentMethod">
                            @for (m of methods; track m) { <option [value]="m">{{ m }}</option> }
                          </select>
                        </label>
                        <label>Date<input type="date" name="payDate" [(ngModel)]="paymentForm.paymentDate" required></label>
                        <label>Reference<input name="payRef" [(ngModel)]="paymentForm.reference"></label>
                        <label>Note<input name="payNote" [(ngModel)]="paymentForm.note"></label>
                        <div class="row">
                          <button class="btn small" type="submit" [disabled]="saving()">Save {{ paymentForm.kind }}</button>
                          <button class="btn small ghost" type="button" (click)="paymentEntryId.set('')">Cancel</button>
                        </div>
                      </form>
                    }

                    @if (expandedEntryId() === e.id) {
                      <div class="payments">
                        @for (p of paymentsFor(e.id); track p.id) {
                          <div class="break-row">
                            <span>{{ p.paymentDate }} · {{ p.kind }} · {{ p.paymentMethod }}
                              @if (p.reference) { · {{ p.reference }} }</span>
                            <span><strong>{{ money(p.amount) }}</strong>
                              <button class="btn small ghost no-print" type="button" (click)="editPayment(p)">Edit</button>
                              <button class="btn small danger no-print" type="button" (click)="deletePayment(p)">Delete</button>
                            </span>
                          </div>
                          @if (editingPaymentId() === p.id) {
                            <form class="payment-form no-print" (ngSubmit)="saveEditedPayment(p)">
                              <label>Amount<input type="number" name="editPayAmount" [(ngModel)]="paymentEdit.amount" min="0.01" step="0.01"></label>
                              <label>Method<select name="editPayMethod" [(ngModel)]="paymentEdit.paymentMethod">
                                @for (m of methods; track m) { <option [value]="m">{{ m }}</option> }
                              </select></label>
                              <label>Date<input type="date" name="editPayDate" [(ngModel)]="paymentEdit.paymentDate"></label>
                              <label>Reference<input name="editPayRef" [(ngModel)]="paymentEdit.reference"></label>
                              <div class="row"><button class="btn small" type="submit">Save payment</button>
                                <button class="btn small ghost" type="button" (click)="editingPaymentId.set('')">Cancel</button></div>
                            </form>
                          }
                        } @empty { <p class="muted">No payments recorded yet.</p> }
                      </div>
                    }
                  </article>
                }
              </div>
            </div>
          </div>
        }

        @if (section() === 'recurring') {
          <div class="grid two">
            <form class="card no-print" (ngSubmit)="saveRecurring()">
              <h2>{{ recurringEditingId ? 'Edit recurring expense' : 'Add recurring expense' }}</h2>
              <p class="muted">Rent, salary and utilities can remind you each month.
                Marking paid creates the real expense entry.</p>
              <label>Category
                <select name="recCategory" [(ngModel)]="recurringForm.category">
                  @for (c of expenseCategories; track c) { <option [value]="c">{{ c }}</option> }
                </select>
              </label>
              <label>Custom category<input name="recCustom" [(ngModel)]="recurringForm.customCategory"></label>
              <label>Amount (ETB)<input type="number" name="recAmount" [(ngModel)]="recurringForm.amount" min="0.01" step="0.01" required></label>
              <label>Due day each month<input type="number" name="recDay" [(ngModel)]="recurringForm.dayOfMonth" min="1" max="31" required></label>
              <label>Next due date<input type="date" name="recDue" [(ngModel)]="recurringForm.nextDueDate" required></label>
              <label>Branch<select name="recBranch" [(ngModel)]="recurringForm.branchId">
                <option value="">Whole salon</option>
                @for (b of store.allBranches(); track b.id) { <option [value]="b.id">{{ b.name }}</option> }
              </select></label>
              <label>Paid to<input name="recCounterparty" [(ngModel)]="recurringForm.counterparty"></label>
              <label>Payment method<select name="recMethod" [(ngModel)]="recurringForm.paymentMethod">
                @for (m of methods; track m) { <option [value]="m">{{ m }}</option> }
              </select></label>
              <label>Reference<input name="recRef" [(ngModel)]="recurringForm.reference"></label>
              <label>Note<textarea name="recNote" [(ngModel)]="recurringForm.note" rows="2"></textarea></label>
              <label class="check"><input type="checkbox" name="recActive" [(ngModel)]="recurringForm.isActive"> Active reminder</label>
              <div class="row">
                <button class="btn" type="submit" [disabled]="saving()">{{ recurringEditingId ? 'Save recurring' : 'Add recurring' }}</button>
                @if (recurringEditingId) { <button class="btn ghost" type="button" (click)="resetRecurring()">Cancel</button> }
              </div>
            </form>

            <div class="card">
              <h2>Recurring expenses</h2>
              @for (r of d.recurring; track r.id) {
                <article class="entry">
                  <div class="row between">
                    <div><strong>{{ r.category }}</strong>
                      @if (!r.isActive) { <span class="badge">paused</span> }
                      @else if (r.overdue) { <span class="badge danger-badge">overdue</span> }
                      @else if (r.due) { <span class="badge">due now</span> }
                      <br><small class="muted">Next due {{ r.nextDueDate }} · day {{ r.dayOfMonth }}
                        @if (r.branchName) { · {{ r.branchName }} }
                        @if (r.counterparty) { · {{ r.counterparty }} }</small>
                    </div>
                    <strong>{{ money(r.amount) }}</strong>
                  </div>
                  <div class="row no-print">
                    @if (r.isActive) {
                      <button class="btn small" type="button" (click)="startMarkRecurring(r)">Mark paid</button>
                      <button class="btn small ghost" type="button" (click)="toggleRecurring(r, false)">Pause</button>
                    } @else {
                      <button class="btn small" type="button" (click)="toggleRecurring(r, true)">Resume</button>
                    }
                    <button class="btn small ghost" type="button" (click)="editRecurring(r)">Edit</button>
                    <button class="btn small danger" type="button" (click)="deleteRecurring(r)">Delete</button>
                  </div>
                  @if (markingRecurringId() === r.id) {
                    <form class="payment-form no-print" (ngSubmit)="markRecurringPaid(r)">
                      <label>Paid amount<input type="number" name="markAmount" [(ngModel)]="markForm.amount" min="0.01" step="0.01"></label>
                      <label>Method<select name="markMethod" [(ngModel)]="markForm.paymentMethod">
                        @for (m of methods; track m) { <option [value]="m">{{ m }}</option> }
                      </select></label>
                      <label>Payment date<input type="date" name="markDate" [(ngModel)]="markForm.paymentDate"></label>
                      <label>Reference<input name="markRef" [(ngModel)]="markForm.reference"></label>
                      <div class="row"><button class="btn small" type="submit" [disabled]="saving()">Save expense</button>
                        <button class="btn small ghost" type="button" (click)="markingRecurringId.set('')">Cancel</button></div>
                    </form>
                  }
                </article>
              } @empty { <p class="muted">No recurring expenses yet.</p> }
            </div>
          </div>

          <div class="grid two">
            <form class="card no-print" (ngSubmit)="saveBudget()">
              <h2>Monthly expense budget</h2>
              <label>Category<select name="budgetCategory" [(ngModel)]="budgetForm.category">
                @for (c of expenseCategories; track c) { <option [value]="c">{{ c }}</option> }
              </select></label>
              <label>Custom category<input name="budgetCustom" [(ngModel)]="budgetForm.customCategory"></label>
              <label>Branch<select name="budgetBranch" [(ngModel)]="budgetForm.branchId">
                <option value="">Whole salon</option>
                @for (b of store.allBranches(); track b.id) { <option [value]="b.id">{{ b.name }}</option> }
              </select></label>
              <label>Monthly budget (ETB)<input type="number" name="budgetAmount"
                                                 [(ngModel)]="budgetForm.monthlyAmount"
                                                 min="0.01" step="0.01" required></label>
              <button class="btn" type="submit" [disabled]="saving()">Save budget</button>
            </form>
            <div class="card">
              <h2>Budget progress</h2>
              @for (b of d.budgets; track b.id) {
                <div class="budget">
                  <div class="row between"><strong>{{ b.category }}</strong>
                    <span>{{ money(b.spent) }} / {{ money(b.monthlyAmount) }}</span></div>
                  <small class="muted">{{ b.month }} @if (b.branchName) { · {{ b.branchName }} }
                    · Remaining {{ money(b.remaining) }} · {{ b.percent }}%</small>
                  <div class="progress"><span [style.width.%]="budgetWidth(b.percent)"
                                               [class.near]="b.warning === 'near'"
                                               [class.over]="b.warning === 'over'"></span></div>
                  @if (b.warning === 'over') { <p class="danger-text">Over budget.</p> }
                  @else if (b.warning === 'near') { <p class="warn-text">Near budget limit.</p> }
                  <button class="btn small danger no-print" type="button" (click)="deleteBudget(b.id)">Delete budget</button>
                </div>
              } @empty { <p class="muted">No budgets yet.</p> }
            </div>
          </div>
        }
      } @else if (loading()) {
        <div class="card"><p>Loading finance…</p></div>
      }
    </div>`,
  styles: [`
    .between { justify-content: space-between; align-items: start; }
    .filters { margin: 16px 0; }
    .presets { margin-bottom: 12px; flex-wrap: wrap; }
    .filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; align-items: end; }
    .tabs { display: flex; gap: 8px; overflow-x: auto; margin: 16px 0; padding-bottom: 4px; }
    .tabs button { flex: 0 0 auto; min-height: 44px; padding: 10px 16px; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      font-weight: 700; cursor: pointer; }
    .tabs button.on { background: var(--primary); color: var(--primary-text); border-color: var(--primary); }
    .cards { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); margin-bottom: 20px; }
    .metric span { color: var(--muted); font-weight: 700; }
    .metric strong { display: block; font-size: 28px; margin: 6px 0; color: var(--primary); }
    .metric.good strong { color: #1f7a3d; } .metric.bad strong { color: #b3261e; }
    .metric.warn strong { color: #9a6200; }
    .two { grid-template-columns: 1fr 1fr; align-items: start; margin-top: 20px; }
    .three { grid-template-columns: repeat(3, 1fr); align-items: start; margin-top: 20px; }
    .chart { display: flex; align-items: end; gap: 18px; min-height: 220px; overflow-x: auto; padding: 18px 4px 4px; }
    .bar-group { flex: 1 0 72px; text-align: center; }
    .bars { height: 170px; display: flex; align-items: end; justify-content: center; gap: 4px;
      border-bottom: 1px solid var(--border); }
    .bar { width: 18px; min-height: 2px; border-radius: 6px 6px 0 0; display: block; }
    .bar.income, .legend i.income { background: #1f7a3d; }
    .bar.expected, .legend i.expected { background: var(--accent); opacity: .65; }
    .bar.expense, .legend i.expense { background: #b3261e; }
    .legend i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin: 0 4px 0 14px; }
    .break-row { display: flex; justify-content: space-between; gap: 14px; padding: 8px 0;
      border-bottom: 1px solid var(--border); }
    .entry-layout { grid-template-columns: minmax(300px, 420px) 1fr; align-items: start; }
    .entry { border: 1px solid var(--border); border-radius: 16px; padding: 14px; margin: 12px 0;
      background: var(--surface); }
    .entry.expense { border-left: 5px solid #b3261e; }
    .entry:not(.expense) { border-left: 5px solid #1f7a3d; }
    .amount { text-align: right; }
    .payment-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px; margin-top: 14px; padding: 14px; border-radius: 14px;
      background: var(--surface-alt); align-items: end; }
    .payment-form h3 { grid-column: 1 / -1; margin: 0; }
    .payments { margin-top: 10px; }
    .scroll { overflow-x: auto; }
    .error { color: #b3261e; font-weight: 700; }
    .success { color: #1f7a3d; font-weight: 700; }
    .danger-text { color: #b3261e; font-weight: 700; }
    .warn-text { color: #9a6200; font-weight: 700; }
    .danger-badge { background: #b3261e; color: white; }
    .check { display: flex; gap: 10px; align-items: center; }
    .check input { width: auto; }
    .budget { padding: 12px 0; border-bottom: 1px solid var(--border); }
    .progress { height: 12px; background: var(--surface-alt); border-radius: 999px; overflow: hidden; margin: 8px 0; }
    .progress span { display: block; height: 100%; background: #1f7a3d; }
    .progress span.near { background: #d98e00; } .progress span.over { background: #b3261e; }
    @media (max-width: 1000px) { .three { grid-template-columns: 1fr; } }
    @media (max-width: 860px) {
      .two, .entry-layout { grid-template-columns: 1fr; }
      .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .metric strong { font-size: 22px; overflow-wrap: anywhere; }
      .amount { text-align: left; }
    }
    @media (max-width: 520px) { .cards { grid-template-columns: 1fr; } }
    @media print {
      .no-print { display: none !important; }
      .finance { color: #000; }
      .card { box-shadow: none; break-inside: avoid; }
    }
  `],
})
export class FinanceAdminComponent {
  section = signal<Section>('overview');
  data = signal<FinanceOverview | null>(null);
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  message = signal('');
  expandedEntryId = signal('');
  paymentEntryId = signal('');
  editingPaymentId = signal('');
  markingRecurringId = signal('');

  presets: { value: Preset; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: 'week', label: 'This week' },
    { value: 'month', label: 'This month' },
    { value: 'last-month', label: 'Last month' },
    { value: 'custom', label: 'Custom' },
  ];
  preset: Preset = 'month';
  from = monthStart(salonToday());
  to = monthEnd(salonToday());
  branchId = '';
  entryType = '';
  categoryFilter = '';
  paymentMethodFilter = '';
  search = '';

  methods: PaymentMethod[] = ['Cash', 'Telebirr', 'Bank transfer', 'Card', 'Other'];
  incomeCategories = ['Booking/package', 'Walk-in', 'Product sale', 'Deposit', 'Other'];
  expenseCategories = ['Rent', 'Salary', 'Products/supplies', 'Utilities', 'Transport',
    'Marketing', 'Maintenance', 'Tax/fee', 'Other'];

  editingId = '';
  editingSource = '';
  form = this.blankForm();
  paymentForm = this.blankPayment();
  paymentEdit = { amount: 0, paymentMethod: 'Cash' as PaymentMethod, paymentDate: salonToday(), reference: '', note: '' };
  recurringEditingId = '';
  recurringForm = this.blankRecurring();
  markForm = { amount: 0, paymentMethod: 'Cash' as PaymentMethod, paymentDate: salonToday(), reference: '', note: '' };
  budgetForm = { category: 'Rent', customCategory: '', branchId: '', monthlyAmount: 0 };

  constructor(public store: StoreService) {
    void store.reloadOwnerBranches();
    void this.load();
  }

  private blankForm() {
    return {
      entryType: 'expense' as 'income' | 'expense', entryDate: salonToday(),
      category: 'Rent', customCategory: '', amount: 0, tipAmount: 0,
      amountPaid: 0, paymentMethod: 'Cash' as PaymentMethod,
      paymentDate: salonToday(), branchId: '', workerId: '',
      counterparty: '', reference: '', note: '',
    };
  }
  private blankPayment() {
    return {
      kind: 'payment' as 'payment' | 'refund', amount: 0, tipAmount: 0,
      paymentMethod: 'Cash' as PaymentMethod, paymentDate: salonToday(),
      reference: '', note: '',
    };
  }
  private blankRecurring() {
    const today = salonToday();
    return {
      category: 'Rent', customCategory: '', amount: 0, branchId: '',
      counterparty: '', paymentMethod: 'Cash' as PaymentMethod,
      reference: '', note: '', dayOfMonth: Number(today.slice(8, 10)),
      nextDueDate: today, isActive: true,
    };
  }

  filters(): Record<string, string | undefined> {
    return {
      from: this.from, to: this.to, branchId: this.branchId || undefined,
      entryType: this.entryType || undefined,
      category: this.categoryFilter.trim() || undefined,
      paymentMethod: this.paymentMethodFilter || undefined,
      q: this.search.trim() || undefined,
    };
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.data.set(await this.store.financeOverview(this.filters()));
      this.store.apiOnline.set(true);
    } catch (err) {
      this.error.set(this.errorText(err, 'Finance could not load. Check backend connection and try again.'));
    } finally {
      this.loading.set(false);
    }
  }

  setPreset(preset: Preset): void {
    this.preset = preset;
    const today = salonToday();
    if (preset === 'today') { this.from = today; this.to = today; }
    if (preset === 'week') {
      const day = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
      this.from = addDays(today, -day);
      this.to = addDays(this.from, 6);
    }
    if (preset === 'month') { this.from = monthStart(today); this.to = monthEnd(today); }
    if (preset === 'last-month') {
      const previous = addDays(monthStart(today), -1);
      this.from = monthStart(previous); this.to = monthEnd(previous);
    }
    if (preset !== 'custom') void this.load();
  }

  money(value: number): string {
    return `${Number(value || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2, maximumFractionDigits: 2,
    })} ETB`;
  }
  statusLabel(entry: FinanceEntry): string {
    return {
      expected: 'unpaid', partial: 'partially paid', paid: 'paid',
      void: 'void', refund_due: 'refund due', refunded: 'refunded',
    }[entry.status];
  }
  barHeight(value: number): number {
    const max = Math.max(1, ...(this.data()?.chart.flatMap((b) => [
      b.expectedIncome, b.receivedIncome, b.expenses,
    ]) || [1]));
    return Math.max(2, Math.round((Math.abs(value) / max) * 100));
  }
  budgetWidth(percent: number): number { return Math.min(100, Math.max(0, percent)); }
  categoryOptions(): string[] {
    return this.form.entryType === 'income' ? this.incomeCategories : this.expenseCategories;
  }
  visibleEntries(): FinanceEntry[] {
    const entries = this.data()?.entries || [];
    return this.section() === 'bookings'
      ? entries.filter((e) => e.source === 'booking') : entries;
  }
  paymentsFor(entryId: string): FinancePayment[] {
    return (this.data()?.payments || []).filter((p) => p.entryId === entryId);
  }
  togglePayments(id: string): void {
    this.expandedEntryId.set(this.expandedEntryId() === id ? '' : id);
  }

  onTypeChange(): void {
    this.form.category = this.form.entryType === 'income' ? 'Product sale' : 'Rent';
    this.form.customCategory = '';
  }
  resetForm(): void {
    this.editingId = '';
    this.editingSource = '';
    this.form = this.blankForm();
  }
  editEntry(entry: FinanceEntry): void {
    this.editingId = entry.id;
    this.editingSource = entry.source;
    this.section.set(entry.source === 'booking' ? 'bookings' : 'entries');
    this.form = {
      entryType: entry.entryType, entryDate: entry.entryDate,
      category: this.categoryOptionsFor(entry).includes(entry.category)
        ? entry.category : 'Other',
      customCategory: this.categoryOptionsFor(entry).includes(entry.category)
        ? '' : entry.category,
      amount: entry.amount, tipAmount: entry.tipAmount,
      amountPaid: entry.receivedAmount,
      paymentMethod: entry.paymentMethod || 'Cash',
      paymentDate: entry.paymentDate || entry.entryDate,
      branchId: entry.branchId || '', workerId: entry.workerId || '',
      counterparty: entry.counterparty, reference: entry.reference, note: entry.note,
    };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  private categoryOptionsFor(entry: FinanceEntry): string[] {
    return entry.entryType === 'income' ? this.incomeCategories : this.expenseCategories;
  }

  async saveEntry(): Promise<void> {
    await this.run(async () => {
      const category = this.form.customCategory.trim() || this.form.category;
      const payload: Record<string, unknown> = this.editingSource === 'booking'
        ? {
          tipAmount: Number(this.form.tipAmount || 0),
          counterparty: this.form.counterparty.trim(),
          reference: this.form.reference.trim(), note: this.form.note.trim(),
        }
        : {
          entryType: this.form.entryType, entryDate: this.form.entryDate, category,
          amount: Number(this.form.amount), tipAmount: Number(this.form.tipAmount || 0),
          amountPaid: this.form.entryType === 'expense'
            ? Number(this.form.amount) : Number(this.form.amountPaid || 0),
          paymentMethod: this.form.paymentMethod, paymentDate: this.form.paymentDate,
          branchId: this.form.branchId || null,
          workerId: this.form.entryType === 'income' ? (this.form.workerId || null) : null,
          counterparty: this.form.counterparty.trim(),
          reference: this.form.reference.trim(), note: this.form.note.trim(),
        };
      await this.store.saveFinanceEntry(payload, this.editingId || undefined);
      this.message.set(this.editingId ? 'Finance entry saved.' : 'Finance entry added.');
      this.resetForm();
      await this.load();
    });
  }

  async deleteEntry(entry: FinanceEntry): Promise<void> {
    if (!window.confirm(`Delete this ${entry.entryType} entry (${this.money(entry.amount)})?`)) return;
    await this.run(async () => {
      await this.store.deleteFinanceEntry(entry.id);
      this.message.set('Finance entry deleted.');
      await this.load();
    });
  }

  startPayment(entry: FinanceEntry, kind: 'payment' | 'refund', full: boolean): void {
    this.paymentEntryId.set(entry.id);
    this.paymentForm = {
      ...this.blankPayment(), kind,
      amount: kind === 'refund' ? entry.refundDue || entry.receivedAmount
        : full ? entry.balanceDue : 0,
      reference: entry.bookingCode || entry.reference || '',
    };
  }
  async savePayment(entry: FinanceEntry): Promise<void> {
    await this.run(async () => {
      await this.store.recordFinancePayment(entry.id, {
        kind: this.paymentForm.kind, amount: Number(this.paymentForm.amount),
        tipAmount: Number(this.paymentForm.tipAmount || 0),
        paymentMethod: this.paymentForm.paymentMethod,
        paymentDate: this.paymentForm.paymentDate,
        reference: this.paymentForm.reference.trim(), note: this.paymentForm.note.trim(),
      });
      this.message.set(this.paymentForm.kind === 'refund' ? 'Refund recorded.' : 'Payment recorded.');
      this.paymentEntryId.set('');
      await this.load();
      await this.store.reloadOwnerBookings();
    });
  }
  editPayment(payment: FinancePayment): void {
    this.editingPaymentId.set(payment.id);
    this.paymentEdit = {
      amount: payment.amount, paymentMethod: payment.paymentMethod,
      paymentDate: payment.paymentDate, reference: payment.reference, note: payment.note,
    };
  }
  async saveEditedPayment(payment: FinancePayment): Promise<void> {
    await this.run(async () => {
      await this.store.updateFinancePayment(payment.id, {
        amount: Number(this.paymentEdit.amount),
        paymentMethod: this.paymentEdit.paymentMethod,
        paymentDate: this.paymentEdit.paymentDate,
        reference: this.paymentEdit.reference.trim(), note: this.paymentEdit.note.trim(),
      });
      this.editingPaymentId.set('');
      this.message.set('Payment saved.');
      await this.load();
      await this.store.reloadOwnerBookings();
    });
  }
  async deletePayment(payment: FinancePayment): Promise<void> {
    if (!window.confirm(`Delete this ${payment.kind} of ${this.money(payment.amount)}?`)) return;
    await this.run(async () => {
      await this.store.deleteFinancePayment(payment.id);
      this.message.set('Payment deleted.');
      await this.load();
      await this.store.reloadOwnerBookings();
    });
  }

  resetRecurring(): void {
    this.recurringEditingId = '';
    this.recurringForm = this.blankRecurring();
  }
  editRecurring(recurring: FinanceRecurring): void {
    this.recurringEditingId = recurring.id;
    this.recurringForm = {
      category: this.expenseCategories.includes(recurring.category) ? recurring.category : 'Other',
      customCategory: this.expenseCategories.includes(recurring.category) ? '' : recurring.category,
      amount: recurring.amount, branchId: recurring.branchId || '',
      counterparty: recurring.counterparty, paymentMethod: recurring.paymentMethod,
      reference: recurring.reference, note: recurring.note,
      dayOfMonth: recurring.dayOfMonth, nextDueDate: recurring.nextDueDate,
      isActive: recurring.isActive,
    };
  }
  async saveRecurring(): Promise<void> {
    await this.run(async () => {
      await this.store.saveRecurringExpense({
        category: this.recurringForm.customCategory.trim() || this.recurringForm.category,
        amount: Number(this.recurringForm.amount),
        branchId: this.recurringForm.branchId || null,
        counterparty: this.recurringForm.counterparty.trim(),
        paymentMethod: this.recurringForm.paymentMethod,
        reference: this.recurringForm.reference.trim(), note: this.recurringForm.note.trim(),
        dayOfMonth: Number(this.recurringForm.dayOfMonth),
        nextDueDate: this.recurringForm.nextDueDate,
        isActive: this.recurringForm.isActive,
      }, this.recurringEditingId || undefined);
      this.message.set('Recurring expense saved.');
      this.resetRecurring();
      await this.load();
    });
  }
  async toggleRecurring(recurring: FinanceRecurring, isActive: boolean): Promise<void> {
    await this.run(async () => {
      await this.store.saveRecurringExpense({ isActive }, recurring.id);
      this.message.set(isActive ? 'Recurring expense resumed.' : 'Recurring expense paused.');
      await this.load();
    });
  }
  async deleteRecurring(recurring: FinanceRecurring): Promise<void> {
    if (!window.confirm(`Delete recurring ${recurring.category} reminder? Past expenses stay.`)) return;
    await this.run(async () => {
      await this.store.deleteRecurringExpense(recurring.id);
      this.message.set('Recurring expense deleted.');
      await this.load();
    });
  }
  startMarkRecurring(recurring: FinanceRecurring): void {
    this.markingRecurringId.set(recurring.id);
    this.markForm = {
      amount: recurring.amount, paymentMethod: recurring.paymentMethod,
      paymentDate: salonToday(), reference: recurring.reference, note: recurring.note,
    };
  }
  async markRecurringPaid(recurring: FinanceRecurring): Promise<void> {
    await this.run(async () => {
      await this.store.markRecurringPaid(recurring.id, {
        amount: Number(this.markForm.amount), paymentMethod: this.markForm.paymentMethod,
        paymentDate: this.markForm.paymentDate,
        reference: this.markForm.reference.trim(), note: this.markForm.note.trim(),
      });
      this.markingRecurringId.set('');
      this.message.set(`${recurring.category} expense recorded. Next reminder moved to next month.`);
      await this.load();
    });
  }

  async saveBudget(): Promise<void> {
    await this.run(async () => {
      await this.store.saveFinanceBudget({
        category: this.budgetForm.customCategory.trim() || this.budgetForm.category,
        branchId: this.budgetForm.branchId || null,
        monthlyAmount: Number(this.budgetForm.monthlyAmount),
      });
      this.message.set('Monthly budget saved.');
      this.budgetForm.monthlyAmount = 0;
      this.budgetForm.customCategory = '';
      await this.load();
    });
  }
  async deleteBudget(id: string): Promise<void> {
    if (!window.confirm('Delete this monthly budget?')) return;
    await this.run(async () => {
      await this.store.deleteFinanceBudget(id);
      this.message.set('Budget deleted.');
      await this.load();
    });
  }

  async exportCsv(): Promise<void> {
    await this.run(async () => {
      const blob = await this.store.downloadFinanceCsv(this.filters());
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `hilina-finance-${this.from}-to-${this.to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      this.message.set('CSV downloaded for the current filters.');
    });
  }
  printReport(): void {
    this.section.set('overview');
    setTimeout(() => window.print(), 50);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await action();
    } catch (err) {
      this.error.set(this.errorText(err, 'Finance action failed. Please check the values and try again.'));
    } finally {
      this.saving.set(false);
    }
  }
  private errorText(err: unknown, fallback: string): string {
    const anyErr = err as { error?: { message?: string; details?: { message: string }[] } };
    return anyErr?.error?.details?.map((d) => d.message).join(' ')
      || anyErr?.error?.message || fallback;
  }
}
