import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  BlockedSlot, Booking, BookingStatus, Branch, GalleryItem, Review, SalonSettings, Service, Worker,
  WorkerRating, WorkerRatingsOverview, FinanceOverview, FinanceEntry, FinancePayment, FinanceRecurring, FinanceBudget,
} from './models';
import { DEFAULT_CONTENT, mergeContent } from './website-content';
import { formatEthiopianTime, formatEuropeanTime } from './ethiopian-calendar';
import { WebsiteContent } from './models';
import { bookingStepMinutes, bookingWindow, timeRangesOverlap } from '../features/booking/booking-logic';

/**
 * Single source of truth (signals), populated only from the API.
 * Initial public data is empty/blank: reload shows a loading state,
 * never seed/demo content, while the backend wakes up. Owner mutations
 * update local state and send the change to the API.
 *
 * Expected API (base = environment.apiBaseUrl):
 *   GET    /services /workers /gallery /reviews /settings /branches
 *   POST   /bookings       {serviceId,workerId,branchId,date,time,customerName,phone}
 *   POST   /bookings/cancel               {code,phone}
 *   POST   /bookings/lookup               {code,phone} (own booking only)
 *   GET    /owner/bookings[?branchId=]  PATCH /owner/bookings/:id {status?,date?,time?}
 *   POST   /owner/bookings/walk-in        POST /owner/blocked-slots
 *   GET|POST /owner/branches   PATCH|DELETE /owner/branches/:id
 *   POST|PUT|DELETE /owner/services|workers|gallery[/:id]
 *   PUT    /owner/settings   PUT /owner/theme   POST /auth/login
 *   GET|POST|PATCH|DELETE /owner/finance... (owner-only income/expenses)
 * Workers carry branchId/branchName; bookings carry branchId/branchName.
 */
const EMPTY_SETTINGS: SalonSettings = {
  name: 'Hilina Beauty Salon and Spa', tagline: '', phone: '', telegram: '',
  address: '', openTime: '09:00', closeTime: '20:00', slotMinutes: 30,
  openDays: [0, 1, 2, 3, 4, 5, 6], heroImageUrl: '', content: DEFAULT_CONTENT,
};

export type PublicLoadState = 'loading' | 'ready' | 'error';

@Injectable({ providedIn: 'root' })
export class StoreService {
  private api = environment.apiBaseUrl;
  /** Public branches (active only from GET /branches), sorted. */
  readonly branches = signal<Branch[]>([]);
  /** Owner branch list incl. inactive (GET /owner/branches);
   * null until that load succeeds — then it is the source of truth. */
  readonly ownerBranches = signal<Branch[] | null>(null);
  readonly services = signal<Service[]>([]);
  readonly workers = signal<Worker[]>([]);
  readonly gallery = signal<GalleryItem[]>([]);
  readonly reviews = signal<Review[]>([]);
  /** Owner-only list from GET /owner/bookings. Never shown to customers. */
  readonly bookings = signal<Booking[]>([]);
  /** This browser customer's own bookings, restored from localStorage
   * after a close/restart and refreshed from the database by code+phone. */
  readonly myBookings = signal<Booking[]>([]);
  readonly blocked = signal<BlockedSlot[]>([]);
  readonly settings = signal<SalonSettings>(EMPTY_SETTINGS);
  readonly apiOnline = signal(false);
  /** Public pages render only in 'ready'; owner routes bypass this gate. */
  readonly publicState = signal<PublicLoadState>('loading');
  readonly publicLoadError = signal('');
  /** True once real settings arrived; owner forms must not save before. */
  readonly settingsLoaded = signal(false);

  constructor(private http: HttpClient) {}

  // ---- Opening hours: ONE source of truth ----
  // Weekday (Mon-Sat) hours live in settings.openTime/closeTime.
  // Sunday hours live canonically in content.sundayHours as
  // "HH:MM–HH:MM" (existing backend field, no backend change needed).
  // Every customer display derives from these two, in Ethiopian
  // o'clock AND European time, so owner edits show everywhere.
  private normTime(t: unknown, fallback: string): string {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ''));
    if (!m) return fallback;
    const h = Number(m[1]); const min = Number(m[2]);
    if (h > 23 || min > 59) return fallback;
    return `${String(h).padStart(2, '0')}:${m[2]}`;
  }
  private parseClock(token: string): string | null {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(token.trim());
    if (!m) return null;
    let h = Number(m[1]); const min = Number(m[2]);
    const suffix = m[3]?.toUpperCase();
    if (suffix === 'PM' && h < 12) h += 12;
    if (suffix === 'AM' && h === 12) h = 0;
    if (h > 23 || min > 59) return null;
    return `${String(h).padStart(2, '0')}:${m[2]}`;
  }
  /** Parse "10:00–18:00" (also AM/PM text) into open/close, or null. */
  parseHoursRange(text: unknown): { open: string; close: string } | null {
    const found = String(text ?? '').match(/\d{1,2}:\d{2}\s*(?:AM|PM)?/gi) ?? [];
    if (found.length < 2) return null;
    const open = this.parseClock(found[0]!);
    const close = this.parseClock(found[1]!);
    return open && close && open < close ? { open, close } : null;
  }
  sundayHours(settings: SalonSettings = this.settings()): { open: string; close: string } {
    return this.parseHoursRange(mergeContent(settings.content).sundayHours)
      ?? { open: '10:00', close: '18:00' };
  }
  weekdayHours(settings: SalonSettings = this.settings()): { open: string; close: string } {
    return { open: this.normTime(settings.openTime, '09:00'),
             close: this.normTime(settings.closeTime, '20:00') };
  }
  hoursForDay(day: number, settings: SalonSettings = this.settings()):
      { open: string; close: string } {
    return day === 0 ? this.sundayHours(settings) : this.weekdayHours(settings);
  }
  /** e.g. "3:00 ጠዋት / 9:00 AM" */
  formatTimeBoth(t: string): string {
    const norm = this.normTime(t, '');
    return norm ? `${formatEthiopianTime(norm)} / ${formatEuropeanTime(norm)}` : t;
  }
  /** e.g. "3:00 ጠዋት / 9:00 AM – 2:00 ምሽት / 8:00 PM" */
  hoursRange(open: string, close: string): string {
    return `${this.formatTimeBoth(open)} – ${this.formatTimeBoth(close)}`;
  }
  weekdayHoursDisplay(): string {
    const h = this.weekdayHours(); return this.hoursRange(h.open, h.close);
  }
  sundayHoursDisplay(): string {
    const h = this.sundayHours(); return this.hoursRange(h.open, h.close);
  }
  /** Footer line with hours always derived from the saved settings. */
  footerLineDisplay(content: WebsiteContent = mergeContent(this.settings().content)): string {
    const prefix = this.footerPrefix(content.footerLine);
    const hours = `Mon–Sat ${this.weekdayHoursDisplay()} · Sun ${this.sundayHoursDisplay()}`;
    return prefix ? `${prefix} · ${hours}` : hours;
  }
  footerPrefix(footerLine: string): string {
    return String(footerLine ?? '')
      .replace(/\s*[·,]\s*(Mon|Monday)\b.*$/i, '')
      .replace(/\s*[·,]\s*\d{1,2}:\d{2}.*$/, '')
      .trim();
  }
  /** Branch card hours. Empty or the old default text follows the
   * salon settings (so owner hour edits update branch cards too);
   * genuinely different branch hours are kept, shown in both times. */
  branchHoursDisplay(branch: Branch): string {
    const text = (branch.hours ?? '').trim();
    const ranges = [...text.matchAll(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)\s*[–-]\s*(\d{1,2}:\d{2}\s*(?:AM|PM)?)/gi)]
      .map((m) => ({ open: this.parseClock(m[1]), close: this.parseClock(m[2]) }));
    const isDefault = !text || (ranges.length >= 2
      && ranges[0].open === '09:00' && ranges[0].close === '20:00'
      && ranges[1].open === '10:00' && ranges[1].close === '18:00')
      || (ranges.length === 1 && ranges[0].open === '09:00' && ranges[0].close === '20:00');
    if (isDefault) {
      return `Mon–Sat ${this.weekdayHoursDisplay()} · Sun ${this.sundayHoursDisplay()}`;
    }
    if (!ranges.length) return text;
    return text.replace(/\d{1,2}:\d{2}\s*(?:AM|PM)?/gi,
      (token) => { const c = this.parseClock(token); return c ? this.formatTimeBoth(c) : token; });
  }
  workerHoursDisplay(w: Worker): string {
    return this.hoursRange(w.startTime ?? this.settings().openTime,
                            w.endTime ?? this.settings().closeTime);
  }
  /** Canonical stored form: content hour strings + footer always
   * rewritten from openTime/closeTime + Sunday range. */
  private syncHours(settings: SalonSettings): SalonSettings {
    const openTime = this.normTime(settings.openTime, '09:00');
    const closeTime = this.normTime(settings.closeTime, '20:00');
    const content = mergeContent(settings.content);
    const sunday = this.parseHoursRange(content.sundayHours)
      ?? { open: '10:00', close: '18:00' };
    content.weekdayHours = `${openTime}–${closeTime}`;
    content.sundayHours = `${sunday.open}–${sunday.close}`;
    const prefix = this.footerPrefix(content.footerLine);
    const footerHours = `Mon–Sat ${openTime}–${closeTime}, Sun ${sunday.open}–${sunday.close}`;
    content.footerLine = prefix ? `${prefix} · ${footerHours}` : footerHours;
    return { ...settings, openTime, closeTime, content };
  }
  private normalizeSettings(v: any): SalonSettings {
    return this.syncHours({ ...EMPTY_SETTINGS, ...v,
      slotMinutes: bookingStepMinutes(v?.slotMinutes),
      openDays: Array.isArray(v?.openDays) ? v.openDays : EMPTY_SETTINGS.openDays,
      content: mergeContent(v?.content) });
  }
  private noCache() {
    return { params: { _: String(Date.now()) },
      headers: new HttpHeaders({ 'Cache-Control': 'no-cache', Pragma: 'no-cache' }) };
  }
  private settingsRefreshAt = 0;
  private settingsRefreshInFlight: Promise<boolean> | null = null;
  /** Re-read settings + branches from the database, bypassing any
   * phone/browser cache, so phone and PC show the same hours.
   * Throttled so focus/navigation cannot hammer the backend. */
  refreshSettings(force = false): Promise<boolean> {
    if (this.settingsRefreshInFlight) return this.settingsRefreshInFlight;
    if (!force && Date.now() - this.settingsRefreshAt < 3000) {
      return Promise.resolve(false);
    }
    this.settingsRefreshAt = Date.now();
    this.settingsRefreshInFlight = (async () => {
      const [settingsOk] = await Promise.all([
        (async () => {
          try {
            const v = await firstValueFrom(
              this.http.get<any>(`${this.api}/settings`, this.noCache()));
            if (!v || typeof v !== 'object') return false;
            this.settings.set(this.normalizeSettings(v));
            this.settingsLoaded.set(true);
            this.apiOnline.set(true);
            return true;
          } catch { return false; }
        })(),
        this.refreshBranches(force),
      ]);
      return settingsOk;
    })().finally(() => { this.settingsRefreshInFlight = null; });
    return this.settingsRefreshInFlight;
  }
  async refreshBranches(_force = false): Promise<boolean> {
    try {
      const v = await firstValueFrom(
        this.http.get<any[]>(`${this.api}/branches`, this.noCache()));
      if (!Array.isArray(v)) return false;
      const active = this.sortBranches(v.map((x) => this.normBranch(x)))
        .filter((b) => b.isActive);
      this.branches.set(active);
      this.apiOnline.set(true);
      return true;
    } catch { return false; }
  }
  /** Current day/time in the salon timezone (Africa/Addis_Ababa),
   * never the phone/PC device timezone. */
  private salonNowParts(now = new Date()): { day: number; time: string } {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Addis_Ababa', weekday: 'short',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(now);
      const get = (type: string) => parts.find((x) => x.type === type)?.value ?? '';
      const days: Record<string, number> = {
        Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const hour = get('hour') === '24' ? '00' : get('hour').padStart(2, '0');
      return { day: days[get('weekday')] ?? now.getDay(),
               time: `${hour}:${get('minute').padStart(2, '0')}` };
    } catch {
      return { day: now.getDay(),
        time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` };
    }
  }

  async init(): Promise<void> {
    this.restoreMyBookings();
    await this.loadPublic();
    // Owner/customer-private loads never block the public loading gate.
    void Promise.all([
      this.refreshMyBookings(),
      this.reloadOwnerBookings(),
      this.reloadOwnerBranches(),
    ]);
  }

  /** Retry after a public load failure/timeout (loading screen button). */
  async retryPublicLoad(): Promise<void> {
    if (this.publicState() === 'loading') return;
    await this.loadPublic();
  }

  private async loadPublic(): Promise<void> {
    this.publicState.set('loading');
    this.publicLoadError.set('');
    // Render's free backend can take about a minute to wake; allow for
    // that, then show a retry state instead of any fallback content.
    const get = async <T>(path: string): Promise<T> =>
      firstValueFrom(this.http.get<T>(this.api + path).pipe(timeout(90_000)));
    try {
      const [branches, services, workers, gallery, reviews, settings] =
        await Promise.all([
          get<any[]>('/branches'),
          get<any[]>('/services'),
          get<any[]>('/workers'),
          get<any[]>('/gallery'),
          get<any[]>('/reviews'),
          get<any>('/settings'),
        ]);
      if (![branches, services, workers, gallery, reviews].every(Array.isArray)
          || !settings || typeof settings !== 'object') {
        throw new Error('The salon website returned incomplete data.');
      }
      this.branches.set(this.sortBranches(
        branches.map((x) => this.normBranch(x))).filter((b) => b.isActive));
      this.services.set(services.map((x) => this.normService(x)));
      this.workers.set(workers.map((x) => this.normWorker(x)));
      this.gallery.set(gallery.map((x) => this.normGallery(x)));
      this.reviews.set(reviews.map((x: any) => ({
        id: String(x.id), name: x.name ?? x.customerName ?? '', area: x.area,
        service: x.service ?? x.serviceName ?? '', rating: Number(x.rating),
        text: x.text ?? x.comment ?? '',
      })));
      this.settings.set(this.normalizeSettings(settings));
      this.settingsLoaded.set(true);
      this.settingsRefreshAt = Date.now();
      this.apiOnline.set(true);
      this.publicState.set('ready');
    } catch {
      this.apiOnline.set(false);
      this.publicLoadError.set(
        'The salon website could not load. Please check your connection and try again.');
      this.publicState.set('error');
    }
  }

  private static readonly MY_BOOKINGS_KEY = 'ladies-corner-my-bookings-v1';
  private static readonly TERMINAL: BookingStatus[] = ['cancelled', 'no-show', 'released'];

  private normBooking(x: any, fallback?: Partial<Booking>): Booking {
    const b = { ...fallback, ...x };
    const services = Array.isArray(b.services) ? b.services.map((item: any) => ({
      ...item,
      id: String(item.id ?? item.serviceId ?? ''),
      serviceId: String(item.serviceId ?? item.id ?? ''),
      name: String(item.name ?? ''),
      price: Number(item.price || 0),
      durationMin: Number(item.durationMin || 0),
    })) : undefined;
    const serviceIds = Array.isArray(b.serviceIds) && b.serviceIds.length
      ? b.serviceIds.map((id: any) => String(id))
      : (services?.length ? services.map((item: any) => item.serviceId)
        : (b.serviceId ? [String(b.serviceId)] : []));
    const durationMin = b.durationMin == null
      ? (services?.reduce((sum: number, item: any) => sum + item.durationMin, 0) || undefined)
      : Number(b.durationMin);
    const startTime = String(b.time ?? '').slice(0, 5);
    const computed = startTime && durationMin
      ? bookingWindow({ time: startTime, durationMin, slotMinutes: 30 }) : null;
    const finishTime = String(b.finishTime ?? b.endTime ?? computed?.finishTime ?? '').slice(0, 5) || undefined;
    return {
      ...b,
      endTime: finishTime, finishTime,
      nextAvailableTime: String(b.nextAvailableTime ?? computed?.nextAvailableTime ?? '').slice(0, 5) || undefined,
      id: String(b.id ?? ''), code: String(b.code ?? ''),
      serviceId: String(b.serviceId ?? serviceIds[0] ?? ''),
      serviceIds, services,
      serviceNames: b.serviceNames || b.serviceName || services?.map((i: any) => i.name).join(' + '),
      durationMin,
      totalPrice: b.totalPrice == null ? b.totalPrice : Number(b.totalPrice),
      workerId: String(b.workerId ?? 'any'),
      branchId: b.branchId != null && b.branchId !== '' ? String(b.branchId) : undefined,
      branchName: b.branchName ? String(b.branchName) : undefined,
      date: String(b.date ?? '').slice(0, 10), time: String(b.time ?? '').slice(0, 5),
      customerName: String(b.customerName ?? ''), phone: String(b.phone ?? ''),
      status: (b.status ?? 'pending') as BookingStatus,
    };
  }

  private isUsableOwnBooking(b: Booking): boolean {
    return !!b.code && !!b.phone && /^\d{4}-\d{2}-\d{2}$/.test(b.date)
      && !StoreService.TERMINAL.includes(b.status);
  }

  private persistMyBookings(): void {
    try {
      const keep = this.myBookings().filter((b) => this.isUsableOwnBooking(b));
      if (keep.length) localStorage.setItem(StoreService.MY_BOOKINGS_KEY, JSON.stringify(keep));
      else localStorage.removeItem(StoreService.MY_BOOKINGS_KEY);
    } catch { /* private mode: booking still lives in the database */ }
  }

  private restoreMyBookings(): void {
    try {
      const raw = localStorage.getItem(StoreService.MY_BOOKINGS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const seen = new Set<string>();
      const restored = (Array.isArray(list) ? list : [])
        .map((x: any) => this.normBooking(x))
        .filter((b: Booking) => this.isUsableOwnBooking(b)
          && !seen.has(b.code.toUpperCase())
          && (seen.add(b.code.toUpperCase()), true));
      this.myBookings.set(restored);
      this.persistMyBookings();
    } catch { this.myBookings.set([]); }
  }

  private rememberMyBooking(booking: Booking): void {
    const own = this.normBooking(booking);
    if (!this.isUsableOwnBooking(own)) return;
    this.myBookings.update((list) => [
      ...list.filter((b) => b.code.toUpperCase() !== own.code.toUpperCase()), own,
    ]);
    this.persistMyBookings();
  }

  private forgetMyBooking(code: string, phone?: string): void {
    const digits = (v: string) => v.replace(/\D/g, '');
    this.myBookings.update((list) => list.filter((b) =>
      b.code.toUpperCase() !== code.trim().toUpperCase()
      || (!!phone && digits(b.phone) !== digits(phone))));
    this.persistMyBookings();
  }

  /**
   * Refresh this browser's own bookings from the database (source of
   * truth) using each saved code+phone. A booking the owner moved or
   * confirmed shows its new details; cancelled/no-show/released and
   * not-found (404) bookings are removed. If the backend is offline the
   * saved copy is kept, so a restart never makes the booking vanish.
   */
  async refreshMyBookings(): Promise<void> {
    const saved = this.myBookings();
    if (!saved.length) return;
    const results = await Promise.all(saved.map(async (own) => {
      try {
        const fresh = await firstValueFrom(this.http.post<any>(
          `${this.api}/bookings/lookup`, { code: own.code, phone: own.phone }));
        this.apiOnline.set(true);
        const booking = this.normBooking(fresh, own);
        return this.isUsableOwnBooking(booking) ? booking : null;
      } catch (e: any) {
        return e?.status === 404 ? null : own; // offline/5xx: keep saved copy
      }
    }));
    this.myBookings.set(results.filter((b): b is Booking => !!b));
    this.persistMyBookings();
  }

  /**
   * Reload owner bookings + blocked slots from the database. Called at
   * app start when already logged in, right after a successful login,
   * and whenever the owner bookings page opens.
   */
  private ownerBookingsSeq = 0;
  /** branchId filters server-side (?branchId=); omit for all branches. */
  async reloadOwnerBookings(branchId?: string): Promise<boolean> {
    let token: string | null = null;
    try { token = localStorage.getItem('lulit-token'); } catch { /* ignore */ }
    if (!token) return false;
    const seq = ++this.ownerBookingsSeq;
    const q = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    const [bookingsRes, blockedRes] = await Promise.allSettled([
      firstValueFrom(this.http.get<any[]>(`${this.api}/owner/bookings${q}`)),
      firstValueFrom(this.http.get<any[]>(`${this.api}/owner/blocked-slots`)),
    ]);
    if (seq !== this.ownerBookingsSeq) return false; // a newer filter won
    let ok = false;
    if (bookingsRes.status === 'fulfilled' && Array.isArray(bookingsRes.value)) {
      this.bookings.set(bookingsRes.value.map((x) => this.normBooking(x)));
      ok = true;
    }
    if (blockedRes.status === 'fulfilled' && Array.isArray(blockedRes.value)) {
      this.blocked.set(blockedRes.value.map((x: any) => ({
        ...x, id: String(x.id), workerId: String(x.workerId ?? 'any'),
        date: String(x.date ?? '').slice(0, 10), time: String(x.time ?? '').slice(0, 5),
        endTime: x.endTime ? String(x.endTime).slice(0, 5) : undefined,
        reason: String(x.reason ?? ''),
      })));
      ok = true;
    }
    const authFailed = [bookingsRes, blockedRes].some(
      (r) => r.status === 'rejected' && [401, 403].includes((r.reason as any)?.status));
    if (authFailed && !ok) { this.bookings.set([]); this.blocked.set([]); }
    if (ok) this.apiOnline.set(true);
    return ok;
  }


  private photo(url: unknown): string {
    return typeof url === 'string' ? url.trim() : '';
  }
  private normService(x:any):Service{
    return {...x,id:String(x.id),category:(x.category==='Bridal'?'Bridal & Packages':x.category),price:Number(x.price),durationMin:Number(x.durationMin),imageUrl:this.photo(x.imageUrl),popular:x.popular??false};
  }
  private normWorker(x:any):Worker{
    // Workers have no saved days/hours in the DB: keep them undefined
    // (meaning every salon open day / salon hours), never [] or a
    // hardcoded 09:00-20:00, which disabled real booking times.
    return {...x,id:String(x.id),branchId:x.branchId!=null&&x.branchId!==''?String(x.branchId):undefined,branchName:x.branchName?String(x.branchName):undefined,specialties:(x.specialties??[]).map((c:string)=>c==='Bridal'?'Bridal & Packages':c),serviceIds:(x.serviceIds??[]).map((id:any)=>String(id)),rating:Number(x.rating??0),ratingAverage:Number(x.ratingAverage??0),ratingCount:Number(x.ratingCount??0),imageUrl:this.photo(x.imageUrl),days:Array.isArray(x.days)&&x.days.length?x.days:undefined,startTime:x.startTime||undefined,endTime:x.endTime||undefined};
  }
  private normGallery(x:any):GalleryItem{
    return {...x,id:String(x.id),category:(x.category==='Bridal'?'Bridal & Packages':x.category),imageUrl:this.photo(x.imageUrl),caption:x.caption??x.title};
  }
  normBranch(x:any):Branch{
    return { id:String(x?.id??''), name:String(x?.name??'Branch'),
      location:String(x?.location??''), phone:String(x?.phone??''),
      hours:String(x?.hours??''), mapUrl:String(x?.mapUrl??''),
      mapQuery:String(x?.mapQuery??''),
      isActive:!(x?.isActive===false||x?.isActive===0||x?.active===false),
      sortOrder:Number(x?.sortOrder??0)||0 };
  }
  sortBranches(list:Branch[]):Branch[]{
    return [...list].sort((a,b)=>a.sortOrder-b.sortOrder||a.name.localeCompare(b.name));
  }
  /** Branches customers can choose / see (active, sorted). */
  activeBranches():Branch[]{ return this.sortBranches(this.branches().filter(b=>b.isActive)); }
  /** Branches for owner screens: all of them once loaded, else public list. */
  allBranches():Branch[]{ return this.sortBranches(this.ownerBranches() ?? this.branches()); }
  branchById(id?:string|null):Branch|undefined{
    if(!id) return undefined;
    return this.allBranches().find(b=>b.id===id) ?? this.branches().find(b=>b.id===id);
  }
  branchName(id?:string|null, fallback?:string):string{
    return this.branchById(id)?.name ?? fallback ?? '';
  }
  /** Only a real loaded branch id resolves; anything else is ''. */
  resolveBranchId(id?:string|null):string{
    return id && this.branchById(id) ? id : '';
  }
  /** Workers of one branch. A legacy worker with no branchId yet
   * (old backend) is treated as available at every branch rather
   * than disappearing; assigned workers only appear at their branch. */
  workersForBranch(branchId?:string|null):Worker[]{
    if(!branchId) return [];
    return this.workers().filter(w=>w.active&&(!w.branchId||w.branchId===branchId));
  }
  workerBranchLabel(w:Worker):string{
    return this.branchName(w.branchId,w.branchName);
  }
  bookingBranchLabel(b:Booking):string{
    return this.branchName(b.branchId,b.branchName);
  }
  /** Google Maps embed for a branch card (no API key needed). */
  branchMapEmbedUrl(b:Branch):string{
    const q=encodeURIComponent((b.mapQuery||b.location||b.name).trim());
    return `https://www.google.com/maps?q=${q}&output=embed`;
  }
  /** Owner-pasted Google Maps link if it is a real http(s) URL,
   * otherwise a Google Maps search for the branch. */
  branchMapOpenUrl(b:Branch):string{
    const url=(b.mapUrl||'').trim();
    if(/^https?:\/\//i.test(url)) return url;
    const q=encodeURIComponent((b.mapQuery||b.location||b.name).trim());
    return `https://www.google.com/maps/search/?api=1&query=${q}`;
  }
  /** Owner branches incl. inactive. Keeps placeholders/public list
   * when the endpoint fails or there is no login yet. */
  async reloadOwnerBranches():Promise<boolean>{
    let token:string|null=null;
    try{ token=localStorage.getItem('lulit-token'); }catch{ /* ignore */ }
    if(!token) return false;
    try{
      const v=await firstValueFrom(this.http.get<any[]>(`${this.api}/owner/branches`));
      if(!Array.isArray(v)) return false;
      const list=this.sortBranches(v.map(x=>this.normBranch(x)));
      this.ownerBranches.set(list);
      this.branches.set(list.filter(b=>b.isActive));
      this.apiOnline.set(true);
      return true;
    }catch{ return false; }
  }
  private applyBranchList(list:Branch[]):void{
    const sorted=this.sortBranches(list);
    this.ownerBranches.set(sorted);
    this.branches.set(sorted.filter(b=>b.isActive));
  }
  /** Create (no id) or edit a branch through the API only. */
  async saveBranch(input:Branch):Promise<Branch>{
    const payload={ name:input.name.trim(), location:input.location.trim(),
      phone:input.phone.trim(), hours:input.hours.trim(),
      mapUrl:input.mapUrl.trim(), mapQuery:input.mapQuery.trim(),
      isActive:!!input.isActive, sortOrder:Number(input.sortOrder)||0 };
    const saved=input.id
      ? await firstValueFrom(this.http.patch<any>(`${this.api}/owner/branches/${input.id}`,payload))
      : await firstValueFrom(this.http.post<any>(`${this.api}/owner/branches`,payload));
    if (!saved || typeof saved !== 'object' || !saved.id) {
      throw new Error('The backend did not confirm the branch save.');
    }
    const branch=this.normBranch(saved);
    const list=this.allBranches().filter(b=>b.id!==branch.id&&b.id!==input.id);
    this.applyBranchList([...list,branch]);
    this.apiOnline.set(true);
    return branch;
  }
  async deleteBranch(id:string):Promise<void>{
    await firstValueFrom(this.http.delete(`${this.api}/owner/branches/${id}`));
    this.apiOnline.set(true);
    this.applyBranchList(this.allBranches().filter(b=>b.id!==id));
  }
  openLabel(now=new Date()):string{
    const { day, time: cur } = this.salonNowParts(now);
    const openDays = this.settings().openDays ?? [];
    const { open, close } = this.hoursForDay(day);
    if (openDays.length && !openDays.includes(day)) return 'Closed today';
    if(cur<open) return `Opens today at ${this.formatTimeBoth(open)}`;
    if(cur<close) return `Open now · closes ${this.formatTimeBoth(close)}`;
    const tomorrow = (day + 1) % 7;
    if (!openDays.length || openDays.includes(tomorrow)) {
      return `Closed now · opens tomorrow at ${this.formatTimeBoth(this.hoursForDay(tomorrow).open)}`;
    }
    return 'Closed now';
  }
  serviceName(id: string): string { return this.services().find((s) => s.id === id)?.name ?? 'Service'; }
  /** All selected packages for a booking, e.g. "Bride + Weekend glow". */
  bookingServiceLabel(b: Booking): string {
    if (b.serviceNames) return b.serviceNames;
    if (b.services?.length) return b.services.map((s) => s.name).join(' + ');
    if (b.serviceIds?.length) return b.serviceIds.map((id) => this.serviceName(id)).join(' + ');
    return b.serviceName || this.serviceName(b.serviceId);
  }
  bookingTotalPrice(b: Booking): number {
    if (b.totalPrice != null) return Number(b.totalPrice);
    if (b.services?.length) return b.services.reduce((sum, s) => sum + Number(s.price || 0), 0);
    return (b.serviceIds?.length ? b.serviceIds : [b.serviceId])
      .reduce((sum, id) => sum + (this.services().find((s) => s.id === id)?.price || 0), 0);
  }
  workerName(id: string): string {
    return id === 'any' ? 'Any available' : this.workers().find((w) => w.id === id)?.name ?? 'Stylist';
  }

  /** Booking start step: every 30 minutes, or the owner's smaller step. */
  bookingStep(): number { return bookingStepMinutes(this.settings().slotMinutes); }

  /** Half-hour start times spanning the saved weekday/Sunday hours. */
  slots(): string[] {
    const weekday = this.weekdayHours(); const sunday = this.sundayHours();
    const toMins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const start = Math.min(toMins(weekday.open), toMins(sunday.open));
    const end = Math.max(toMins(weekday.close), toMins(sunday.close));
    const step = this.bookingStep();
    const out: string[] = [];
    for (let m = start; m < end; m += step) {
      out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    }
    return out.length ? out : ['09:00'];
  }

  /**
   * Real availability from the backend (held bookings + blocked slots +
   * package duration + salon-timezone past times). Returns null when the
   * API is unreachable or ids are not database ids, so the form can fall
   * back to local rules instead of disabling every time.
   */
  async getAvailability(date: string, workerId: string,
      serviceId: string | string[], branchId?: string):
      Promise<{ time: string; endTime?: string; finishTime?: string; nextAvailableTime?: string; available: boolean }[] | null> {
    const serviceIds = (Array.isArray(serviceId) ? serviceId : [serviceId])
      .filter((id) => /^\d+$/.test(String(id))).map(String);
    if (!serviceIds.length) return null;
    if (workerId !== 'any' && !/^\d+$/.test(workerId)) return null;
    try {
      const q = new URLSearchParams({ date, workerId, serviceIds: serviceIds.join(',') });
      // 'First available' must mean first available AT THIS BRANCH.
      if (branchId && /^\d+$/.test(branchId)) q.set('branchId', branchId);
      const res = await firstValueFrom(
        this.http.get<any>(`${this.api}/availability?${q.toString()}`));
      if (!res || !Array.isArray(res.slots)) return null;
      this.apiOnline.set(true);
      return res.slots.map((s: any) => ({
        time: String(s.time).slice(0, 5),
        endTime: s.endTime ? String(s.endTime).slice(0, 5) : undefined,
        finishTime: s.finishTime ? String(s.finishTime).slice(0, 5) : undefined,
        nextAvailableTime: s.nextAvailableTime
          ? String(s.nextAvailableTime).slice(0, 5) : undefined,
        available: s.available === true,
      }));
    } catch { return null; }
  }

  /**
   * Exact range conflict for local fallback/owner selects: a booking
   * 5:30-8:15 blocks overlapping starts, while 8:30 is free. Touching
   * edges do not overlap.
   */
  isSlotTaken(date: string, time: string, workerId: string, branchId?: string,
      durationMin = this.bookingStep(), excludeBookingId?: string): boolean {
    const live: BookingStatus[] = ['pending', 'confirmed', 'finished'];
    const end = bookingWindow({
      time, durationMin: Math.max(1, durationMin || this.bookingStep()),
      slotMinutes: this.bookingStep(),
    }).finishTime;
    const booked = this.bookings().some((b) => {
      if (b.date !== date || !live.includes(b.status) || b.id === excludeBookingId) return false;
      if (branchId && b.branchId && b.branchId !== branchId) return false;
      if (workerId !== 'any' && b.workerId !== workerId && b.workerId !== 'any') return false;
      if (workerId === 'any') return false; // backend decides if another worker is free
      const bEnd = b.finishTime || b.endTime || bookingWindow({
        time: b.time, durationMin: b.durationMin || this.bookingStep(),
        slotMinutes: this.bookingStep(),
      }).finishTime;
      return timeRangesOverlap(time, end, b.time, bEnd);
    });
    const blocked = this.blocked().some((b) => {
      if (b.date !== date) return false;
      if (!(b.workerId === 'any' || workerId === 'any' || b.workerId === workerId)) return false;
      const bEnd = b.endTime || bookingWindow({
        time: b.time, durationMin: this.bookingStep(), slotMinutes: this.bookingStep(),
      }).finishTime;
      return timeRangesOverlap(time, end, b.time, bEnd);
    });
    return booked || blocked;
  }

  isOpenNow(now = new Date()): boolean {
    const { day, time: cur } = this.salonNowParts(now);
    const openDays = this.settings().openDays ?? [];
    if (openDays.length && !openDays.includes(day)) return false;
    const { open, close } = this.hoursForDay(day);
    return cur >= open && cur < close;
  }

  async createBooking(input: Omit<Booking, 'id' | 'code' | 'status'>): Promise<Booking> {
    const branchName = input.branchName || this.branchName(input.branchId) || undefined;
    const { branchName: _localOnly, ...rest } = input;
    const payload = /^\d+$/.test(String(rest.branchId ?? '')) ? rest
      : { ...rest, branchId: undefined };
    const saved = await firstValueFrom(this.http.post<Booking>(`${this.api}/bookings`, payload));
    const booking = this.normBooking(saved, { ...input, branchName, status: 'pending' as BookingStatus });
    if (!booking.branchName && branchName) booking.branchName = branchName;
    this.bookings.update((b) => [...b.filter((x) => x.id !== booking.id), booking]);
    this.rememberMyBooking(booking);
    this.apiOnline.set(true);
    return booking;
  }

  /** Rate the worker from a finished booking. Worker is chosen by the
   * backend from the booking, never by the form. Throws the server's
   * clear error message (wrong code/phone, not finished yet). */
  async rateWorker(input: { code: string; phone: string; stars: number;
      comment?: string; displayName?: string }):
      Promise<{ message: string; rating: WorkerRating;
        worker: { id: string; name: string; ratingAverage: number; ratingCount: number } }> {
    const res = await firstValueFrom(
      this.http.post<any>(`${this.api}/worker-ratings`, input));
    this.apiOnline.set(true);
    if (res?.worker?.id) {
      this.workers.update((list) => list.map((w) => w.id === String(res.worker.id)
        ? { ...w, ratingAverage: Number(res.worker.ratingAverage),
            ratingCount: Number(res.worker.ratingCount) } : w));
    }
    return res;
  }

  async workerRatingsOverview(): Promise<WorkerRatingsOverview> {
    return firstValueFrom(
      this.http.get<WorkerRatingsOverview>(`${this.api}/owner/worker-ratings`));
  }
  async setWorkerRatingHidden(id: string, hidden: boolean): Promise<WorkerRating> {
    return firstValueFrom(this.http.patch<WorkerRating>(
      `${this.api}/owner/worker-ratings/${id}/hide`, { hidden }));
  }
  async deleteWorkerRating(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/owner/worker-ratings/${id}`));
  }

  async cancelBooking(code: string, phone: string): Promise<boolean> {
    try {
      await firstValueFrom(this.http.post(`${this.api}/bookings/cancel`, { code, phone }));
    } catch {
      this.apiOnline.set(false);
      return false;
    }
    this.apiOnline.set(true);
    this.bookings.update((list) => list.map((b) =>
      b.code.toUpperCase() === code.trim().toUpperCase()
      && b.phone.replace(/\s/g, '') === phone.replace(/\s/g, '')
        ? { ...b, status: 'cancelled' as BookingStatus } : b));
    this.forgetMyBooking(code, phone);
    return true;
  }

  // ---- Owner operations (optimistic local state, then API) ----
  private send(req: ReturnType<HttpClient['post']>): void { req.subscribe({ next: () => this.apiOnline.set(true), error: () => this.apiOnline.set(false) }); }

  updateBooking(id: string, patch: Partial<Booking>): void {
    this.bookings.update((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    // Keep this browser's own copy in step (owner testing on same PC):
    // moved/confirmed details update, terminal statuses disappear.
    const own = this.myBookings().find((b) => b.id === id);
    if (own) {
      const next = this.normBooking({ ...own, ...patch });
      if (this.isUsableOwnBooking(next)) this.rememberMyBooking(next);
      else this.forgetMyBooking(own.code, own.phone);
    }
    this.http.patch(`${this.api}/owner/bookings/${id}`, patch).subscribe({
      next: () => { this.apiOnline.set(true); void this.reloadOwnerBookings(); },
      error: () => { this.apiOnline.set(false); void this.reloadOwnerBookings(); },
    });
  }
  addWalkIn(input: Omit<Booking, 'id' | 'code' | 'status'>): void {
    const branchName = input.branchName || this.branchName(input.branchId) || undefined;
    const win = bookingWindow({ time: input.time, durationMin: input.durationMin || this.bookingStep(), slotMinutes: this.bookingStep() });
    const booking: Booking = { ...input, branchName, endTime: win.finishTime, finishTime: win.finishTime, nextAvailableTime: win.nextAvailableTime, id: `b${Date.now()}`, code: `WALK-${Math.floor(1000 + Math.random() * 9000)}`, status: 'confirmed', walkIn: true };
    this.bookings.update((b) => [...b, booking]);
    const { branchName: _localOnly, ...rest } = booking;
    const payload = /^\d+$/.test(String(rest.branchId ?? '')) ? rest
      : { ...rest, branchId: undefined };
    this.http.post(`${this.api}/owner/bookings/walk-in`, payload).subscribe({
      next: () => { this.apiOnline.set(true); void this.reloadOwnerBookings(); },
      error: () => { this.apiOnline.set(false); void this.reloadOwnerBookings(); },
    });
  }
  blockSlot(input: Omit<BlockedSlot, 'id'>): void {
    const endTime = input.endTime || bookingWindow({
      time: input.time, durationMin: this.bookingStep(),
      slotMinutes: this.bookingStep(),
    }).finishTime;
    const slot = { ...input, endTime, id: `x${Date.now()}` };
    this.blocked.update((b) => [...b, slot]);
    this.send(this.http.post(`${this.api}/owner/blocked-slots`, slot));
  }
  unblockSlot(id: string): void {
    this.blocked.update((b) => b.filter((x) => x.id !== id));
    this.send(this.http.delete(`${this.api}/owner/blocked-slots/${id}`));
  }


  // ---- Owner finance (income & expenses; owner JWT via interceptor) ----
  private financeQuery(filters: Record<string, string | undefined>): string {
    const q = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') q.set(key, value);
    }
    const text = q.toString();
    return text ? `?${text}` : '';
  }
  async financeOverview(filters: Record<string, string | undefined>): Promise<FinanceOverview> {
    return firstValueFrom(this.http.get<FinanceOverview>(
      `${this.api}/owner/finance${this.financeQuery(filters)}`));
  }
  async saveFinanceEntry(input: Record<string, unknown>, id?: string): Promise<FinanceEntry> {
    return firstValueFrom(id
      ? this.http.patch<FinanceEntry>(`${this.api}/owner/finance/entries/${id}`, input)
      : this.http.post<FinanceEntry>(`${this.api}/owner/finance/entries`, input));
  }
  async deleteFinanceEntry(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/owner/finance/entries/${id}`));
  }
  async recordFinancePayment(entryId: string, input: Record<string, unknown>):
      Promise<{ payment: FinancePayment; entry: FinanceEntry }> {
    return firstValueFrom(this.http.post<{ payment: FinancePayment; entry: FinanceEntry }>(
      `${this.api}/owner/finance/entries/${entryId}/payments`, input));
  }
  async recordBookingPayment(bookingId: string, input: Record<string, unknown>):
      Promise<{ payment: FinancePayment; entry: FinanceEntry }> {
    const result = await firstValueFrom(
      this.http.post<{ payment: FinancePayment; entry: FinanceEntry }>(
        `${this.api}/owner/finance/bookings/${bookingId}/payments`, input));
    await this.reloadOwnerBookings();
    return result;
  }
  async updateFinancePayment(id: string, input: Record<string, unknown>):
      Promise<{ payment: FinancePayment; entry: FinanceEntry }> {
    return firstValueFrom(this.http.patch<{ payment: FinancePayment; entry: FinanceEntry }>(
      `${this.api}/owner/finance/payments/${id}`, input));
  }
  async deleteFinancePayment(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/owner/finance/payments/${id}`));
  }
  async saveRecurringExpense(input: Record<string, unknown>, id?: string):
      Promise<FinanceRecurring> {
    return firstValueFrom(id
      ? this.http.patch<FinanceRecurring>(`${this.api}/owner/finance/recurring/${id}`, input)
      : this.http.post<FinanceRecurring>(`${this.api}/owner/finance/recurring`, input));
  }
  async deleteRecurringExpense(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/owner/finance/recurring/${id}`));
  }
  async markRecurringPaid(id: string, input: Record<string, unknown>):
      Promise<{ entry: FinanceEntry; recurring: FinanceRecurring }> {
    return firstValueFrom(this.http.post<{ entry: FinanceEntry; recurring: FinanceRecurring }>(
      `${this.api}/owner/finance/recurring/${id}/mark-paid`, input));
  }
  async saveFinanceBudget(input: Record<string, unknown>): Promise<FinanceBudget> {
    return firstValueFrom(this.http.post<FinanceBudget>(
      `${this.api}/owner/finance/budgets`, input));
  }
  async deleteFinanceBudget(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/owner/finance/budgets/${id}`));
  }
  async downloadFinanceCsv(filters: Record<string, string | undefined>): Promise<Blob> {
    return firstValueFrom(this.http.get(
      `${this.api}/owner/finance/export.csv${this.financeQuery(filters)}`,
      { responseType: 'blob' }));
  }

  /** Uploads an owner-chosen picture file; returns the saved /uploads/... path. */
  async uploadImage(file: File): Promise<string> {
    const data = new FormData();
    data.append('image', file);
    const res = await firstValueFrom(
      this.http.post<{ imageUrl?: string; path?: string; url?: string }>(`${this.api}/owner/uploads`, data));
    const saved = res.imageUrl || res.path || res.url;
    if (!saved) throw new Error('Upload finished but no picture path was returned.');
    return saved;
  }

  saveService(s: Service): void { this.upsert(this.services, s, '/owner/services'); }
  deleteService(id: string): void { this.remove(this.services, id, '/owner/services'); }
  saveWorker(w: Worker): void {
    const worker = { ...w, branchName: this.branchName(w.branchId, w.branchName) || undefined };
    const exists = this.workers().some((x) => x.id === worker.id);
    this.workers.update((list) => exists
      ? list.map((x) => (x.id === worker.id ? worker : x)) : [...list, worker]);
    const { branchName: _localOnly, ...rest } = worker;
    const payload = /^\d+$/.test(String(rest.branchId ?? '')) ? rest
      : { ...rest, branchId: undefined };
    this.send(exists ? this.http.put(`${this.api}/owner/workers/${worker.id}`, payload)
                     : this.http.post(`${this.api}/owner/workers`, payload));
  }
  deleteWorker(id: string): void { this.remove(this.workers, id, '/owner/workers'); }
  saveGallery(g: GalleryItem): void { this.upsert(this.gallery, g, '/owner/gallery'); }
  deleteGallery(id: string): void { this.remove(this.gallery, id, '/owner/gallery'); }

  /** Editable website wording/pictures, defaults merged in. Hour
   * strings are always derived from the saved opening/closing
   * times, so no stale duplicate text can disagree with them. */
  content(): WebsiteContent {
    const content = mergeContent(this.settings().content);
    content.weekdayHours = this.weekdayHoursDisplay();
    content.sundayHours = this.sundayHoursDisplay();
    content.footerLine = this.footerLineDisplay(content);
    return content;
  }

  saveSettings(s: SalonSettings): void {
    // Legacy fire-and-forget path: keep local state canonical. Owner
    // screens use saveSettingsAsync so failures are shown, not hidden.
    this.settings.set(this.syncHours(s));
    this.send(this.http.put(`${this.api}/owner/settings`, this.settings()));
  }

  /** Save and verify the backend really stored the content (an old
   * backend without the content column would silently drop it). */
  async saveSettingsAsync(s: SalonSettings): Promise<void> {
    const payload = this.syncHours(s);
    const weekday = this.weekdayHours(payload);
    const sunday = this.sundayHours(payload);
    if (weekday.open >= weekday.close) {
      throw new Error('Opening time must be before closing time.');
    }
    if (sunday.open >= sunday.close) {
      throw new Error('Sunday opening time must be before Sunday closing time.');
    }
    // Backend booking rules use openTime/closeTime every day, so
    // Sunday hours must sit inside the weekday hours to be bookable.
    if (sunday.open < weekday.open || sunday.close > weekday.close) {
      throw new Error('Sunday hours must be inside the Monday–Saturday '
        + 'opening and closing times, otherwise Sunday bookings are refused.');
    }
    const saved = await firstValueFrom(
      this.http.put<any>(`${this.api}/owner/settings`, payload));
    if (!saved || typeof saved !== 'object' || !('content' in saved)) {
      throw new Error('The backend did not save the website content. '
        + 'Update the backend files, run npm run migrate in the backend '
        + 'folder, restart the backend, then save again.');
    }
    const normalized = this.normalizeSettings(saved);
    const savedSunday = this.sundayHours(normalized);
    if (normalized.openTime !== payload.openTime
        || normalized.closeTime !== payload.closeTime
        || savedSunday.open !== sunday.open
        || savedSunday.close !== sunday.close) {
      throw new Error('The backend returned different opening hours than '
        + 'you saved, so the save was not confirmed. Refresh the page '
        + 'and save again.');
    }
    // Local signal comes from the verified backend response, never
    // from an optimistic guess.
    this.settings.set(normalized);
    this.apiOnline.set(true);
    this.settingsRefreshAt = Date.now();
  }

  private upsert<T extends { id: string }>(sig: ReturnType<typeof signal<T[]>>, item: T, path: string): void {
    const exists = sig().some((x) => x.id === item.id);
    sig.update((list) => exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);
    this.send(exists ? this.http.put(`${this.api}${path}/${item.id}`, item)
                     : this.http.post(`${this.api}${path}`, item));
  }
  private remove<T extends { id: string }>(sig: ReturnType<typeof signal<T[]>>, id: string, path: string): void {
    sig.update((list) => list.filter((x) => x.id !== id));
    this.send(this.http.delete(`${this.api}${path}/${id}`));
  }
}
