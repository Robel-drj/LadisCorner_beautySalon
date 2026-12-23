import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  BlockedSlot, Booking, BookingStatus, Branch, GalleryItem, Review, SalonSettings, Service, Worker,
  WorkerRating, WorkerRatingsOverview,
} from './models';
import { DEMO_BOOKINGS, DEMO_BRANCHES, DEMO_GALLERY, DEMO_REVIEWS, DEMO_SERVICES, DEMO_SETTINGS, DEMO_WORKERS } from './demo-data';
import { mergeContent } from './website-content';
import { formatEthiopianTime, formatEuropeanTime } from './ethiopian-calendar';
import { WebsiteContent } from './models';

/**
 * Single source of truth (signals). Tries the API first; falls back to demo
 * data so the demo site works before the backend is running. Every owner
 * mutation updates local state immediately and also sends it to the API.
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
 * Workers carry branchId/branchName; bookings carry branchId/branchName.
 * If GET /branches fails or is empty (old backend) two placeholder
 * branches are shown so the customer flow still works.
 */
@Injectable({ providedIn: 'root' })
export class StoreService {
  private api = environment.apiBaseUrl;
  /** Public branches (active only from GET /branches), sorted.
   * Starts as the two placeholders; replaced when the API answers. */
  readonly branches = signal<Branch[]>(DEMO_BRANCHES);
  /** Owner branch list incl. inactive (GET /owner/branches);
   * null until that load succeeds — then it is the source of truth. */
  readonly ownerBranches = signal<Branch[] | null>(null);
  readonly services = signal<Service[]>(DEMO_SERVICES);
  readonly workers = signal<Worker[]>(DEMO_WORKERS);
  readonly gallery = signal<GalleryItem[]>(DEMO_GALLERY);
  readonly reviews = signal<Review[]>(DEMO_REVIEWS);
  /** Owner-only list from GET /owner/bookings. Never shown to customers. */
  readonly bookings = signal<Booking[]>(DEMO_BOOKINGS);
  /** This browser customer's own bookings, restored from localStorage
   * after a close/restart and refreshed from the database by code+phone. */
  readonly myBookings = signal<Booking[]>([]);
  readonly blocked = signal<BlockedSlot[]>([]);
  readonly settings = signal<SalonSettings>(DEMO_SETTINGS);
  readonly apiOnline = signal(false);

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
    return this.syncHours({ ...DEMO_SETTINGS, ...v,
      openDays: Array.isArray(v?.openDays) ? v.openDays : DEMO_SETTINGS.openDays,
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
            if (!v?.name) return false;
            this.settings.set(this.normalizeSettings(v));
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
      if (!Array.isArray(v) || !v.length) return false;
      const active = this.sortBranches(v.map((x) => this.normBranch(x)))
        .filter((b) => b.isActive);
      if (active.length) this.branches.set(active);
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
    const get = async <T>(path: string, apply: (v: T) => void) => {
      try { apply(await firstValueFrom(this.http.get<T>(this.api + path))); this.apiOnline.set(true); }
      catch { /* keep demo data */ }
    };
    await Promise.all([
      this.refreshBranches(true),
      get<Service[]>('/services', (v) => Array.isArray(v) && v.length && this.services.set(v.map(x=>this.normService(x)))),
      get<Worker[]>('/workers', (v) => Array.isArray(v) && v.length && this.workers.set(v.map(x=>this.normWorker(x)))),
      get<GalleryItem[]>('/gallery', (v) => Array.isArray(v) && v.length && this.gallery.set(v.map(x=>this.normGallery(x)))),
      get<any[]>('/reviews', (v) => Array.isArray(v) && v.length && this.reviews.set(v.map((x:any)=>({id:String(x.id),name:x.name??x.customerName,area:x.area,service:x.service??x.serviceName,rating:Number(x.rating),text:x.text??x.comment})))),
      this.refreshSettings(true),
      // Own bookings: refresh each saved code+phone against the DB.
      this.refreshMyBookings(),
      // Owner list only when a login token already exists (page reload
      // while logged in). After a fresh login, LoginComponent and the
      // bookings page call reloadOwnerBookings() again, because at app
      // start there was no token yet and this load could not succeed.
      this.reloadOwnerBookings(),
      this.reloadOwnerBranches(),
    ]);
  }

  private static readonly MY_BOOKINGS_KEY = 'ladies-corner-my-bookings-v1';
  private static readonly TERMINAL: BookingStatus[] = ['cancelled', 'no-show', 'released'];

  private normBooking(x: any, fallback?: Partial<Booking>): Booking {
    const b = { ...fallback, ...x };
    return {
      ...b,
      id: String(b.id ?? ''), code: String(b.code ?? ''),
      serviceId: String(b.serviceId ?? ''), workerId: String(b.workerId ?? 'any'),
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


  private photo(url:string, fallback:string):string{
    if(!url || url.includes('.svg') || url.includes('images.unsplash.com')) return fallback;
    return url;
  }
  private normService(x:any):Service{
    const demo=DEMO_SERVICES.find(d=>d.name===x.name);
    return {...x,id:String(x.id),category:(x.category==='Bridal'?'Bridal & Packages':x.category),price:Number(x.price),durationMin:Number(x.durationMin),imageUrl:this.photo(x.imageUrl,demo?.imageUrl??'assets/photos/albaso.jpg'),popular:x.popular??demo?.popular};
  }
  private normWorker(x:any):Worker{
    const demo=DEMO_WORKERS.find(d=>d.name===x.name);
    return {...x,id:String(x.id),branchId:x.branchId!=null&&x.branchId!==''?String(x.branchId):undefined,branchName:x.branchName?String(x.branchName):undefined,specialties:(x.specialties??demo?.specialties??[]).map((c:string)=>c==='Bridal'?'Bridal & Packages':c),rating:Number(x.rating??5),ratingAverage:Number(x.ratingAverage??0),ratingCount:Number(x.ratingCount??0),imageUrl:this.photo(x.imageUrl,demo?.imageUrl??'assets/photos/worker-meron.jpg'),days:x.days??demo?.days,startTime:x.startTime??'09:00',endTime:x.endTime??'20:00'};
  }
  private normGallery(x:any):GalleryItem{
    const demo=DEMO_GALLERY.find(d=>d.title===x.title);
    return {...x,id:String(x.id),category:(x.category==='Bridal'?'Bridal & Packages':x.category),imageUrl:this.photo(x.imageUrl,demo?.imageUrl??'assets/photos/albaso.jpg'),caption:x.caption??x.title};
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
  /** A placeholder id (branch-1/branch-2) chosen before the real list
   * loaded maps to the same position in the real list; an unknown id
   * resolves to '' so callers can ask again instead of booking wrong. */
  resolveBranchId(id?:string|null):string{
    if(!id) return '';
    if(this.branchById(id)) return id;
    const m=/^branch-(\d+)$/.exec(id);
    if(m){ const list=this.activeBranches(); return list[Number(m[1])-1]?.id ?? list[0]?.id ?? ''; }
    return '';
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
   * when the endpoint is missing (old backend) or no login yet. */
  async reloadOwnerBranches():Promise<boolean>{
    let token:string|null=null;
    try{ token=localStorage.getItem('lulit-token'); }catch{ /* ignore */ }
    if(!token) return false;
    try{
      const v=await firstValueFrom(this.http.get<any[]>(`${this.api}/owner/branches`));
      if(!Array.isArray(v)) return false;
      const list=this.sortBranches(v.map(x=>this.normBranch(x)));
      this.ownerBranches.set(list);
      const active=list.filter(b=>b.isActive);
      if(active.length) this.branches.set(active);
      this.apiOnline.set(true);
      return true;
    }catch{ return false; }
  }
  private applyBranchList(list:Branch[]):void{
    const sorted=this.sortBranches(list);
    this.ownerBranches.set(sorted);
    const active=sorted.filter(b=>b.isActive);
    if(active.length) this.branches.set(active);
  }
  /** Create (no id) or edit a branch. Awaits the API so the owner
   * sees a real error instead of a save that silently vanished;
   * only a fully offline/demo session saves locally. */
  async saveBranch(input:Branch):Promise<Branch>{
    const payload={ name:input.name.trim(), location:input.location.trim(),
      phone:input.phone.trim(), hours:input.hours.trim(),
      mapUrl:input.mapUrl.trim(), mapQuery:input.mapQuery.trim(),
      isActive:!!input.isActive, sortOrder:Number(input.sortOrder)||0 };
    try{
      const saved=input.id
        ? await firstValueFrom(this.http.patch<any>(`${this.api}/owner/branches/${input.id}`,payload))
        : await firstValueFrom(this.http.post<any>(`${this.api}/owner/branches`,payload));
      const branch=this.normBranch(saved&&typeof saved==='object'&&saved.id?saved:{...payload,id:input.id||`branch-${Date.now()}`});
      const list=this.allBranches().filter(b=>b.id!==branch.id&&b.id!==input.id);
      this.applyBranchList([...list,branch]);
      this.apiOnline.set(true);
      return branch;
    }catch(e:any){
      if(this.apiOnline()) throw e;
      const branch:Branch={...payload,id:input.id||`branch-${Date.now()}`};
      this.applyBranchList([...this.allBranches().filter(b=>b.id!==branch.id),branch]);
      return branch;
    }
  }
  async deleteBranch(id:string):Promise<void>{
    try{
      await firstValueFrom(this.http.delete(`${this.api}/owner/branches/${id}`));
      this.apiOnline.set(true);
    }catch(e:any){ if(this.apiOnline()) throw e; }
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
  workerName(id: string): string {
    return id === 'any' ? 'Any available' : this.workers().find((w) => w.id === id)?.name ?? 'Stylist';
  }

  /** Hourly start times spanning the saved weekday/Sunday hours. */
  slots(): string[] {
    const weekday = this.weekdayHours(); const sunday = this.sundayHours();
    const toMins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const start = Math.min(toMins(weekday.open), toMins(sunday.open));
    const end = Math.max(toMins(weekday.close), toMins(sunday.close));
    const out: string[] = [];
    for (let m = start; m < end; m += 60) {
      out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    }
    return out.length ? out : ['09:00'];
  }

  /**
   * Real availability from the backend (held bookings + blocked slots +
   * package duration + salon-timezone past times). Returns null when the
   * API is unreachable or ids are still demo ids, so the form can fall
   * back to local rules instead of disabling every time.
   */
  async getAvailability(date: string, workerId: string, serviceId: string, branchId?: string):
      Promise<{ time: string; available: boolean }[] | null> {
    if (!/^\d+$/.test(serviceId)) return null;
    if (workerId !== 'any' && !/^\d+$/.test(workerId)) return null;
    try {
      const q = new URLSearchParams({ date, workerId, serviceId });
      // 'First available' must mean first available AT THIS BRANCH.
      if (branchId && /^\d+$/.test(branchId)) q.set('branchId', branchId);
      const res = await firstValueFrom(
        this.http.get<any>(`${this.api}/availability?${q.toString()}`));
      if (!res || !Array.isArray(res.slots)) return null;
      this.apiOnline.set(true);
      return res.slots.map((s: any) => ({
        time: String(s.time).slice(0, 5), available: s.available === true,
      }));
    } catch { return null; }
  }

  /** A slot is taken if a live booking or a blocked slot covers it (for that worker, or any). */
  isSlotTaken(date: string, time: string, workerId: string, branchId?: string): boolean {
    const live: BookingStatus[] = ['pending', 'confirmed', 'finished'];
    const booked = this.bookings().some((b) =>
      b.date === date && b.time === time && live.includes(b.status) &&
      (!branchId || !b.branchId || b.branchId === branchId) &&
      (workerId === 'any' ? false : b.workerId === workerId || b.workerId === 'any'));
    const blocked = this.blocked().some((b) =>
      b.date === date && b.time === time && (b.workerId === 'any' || workerId === 'any' || b.workerId === workerId));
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
    try {
      const { branchName: _localOnly, ...rest } = input;
      const payload = /^\d+$/.test(String(rest.branchId ?? '')) ? rest
        : { ...rest, branchId: undefined };
      const saved = await firstValueFrom(this.http.post<Booking>(`${this.api}/bookings`, payload));
      const booking = this.normBooking(saved, { ...input, branchName, status: 'pending' as BookingStatus });
      if (!booking.branchName && branchName) booking.branchName = branchName;
      this.bookings.update((b) => [...b.filter((x) => x.id !== booking.id), booking]);
      this.rememberMyBooking(booking);
      return booking;
    } catch (e) {
      if (this.apiOnline()) throw e; // real server error (e.g. slot just taken)
      const booking: Booking = {
        ...input, branchName, id: `b${Date.now()}`,
        code: `LUL-${Math.floor(1000 + Math.random() * 9000)}`, status: 'pending',
      };
      this.bookings.update((b) => [...b, booking]);
      this.rememberMyBooking(booking);
      return booking;
    }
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
    let apiOk = false;
    try {
      await firstValueFrom(this.http.post(`${this.api}/bookings/cancel`, { code, phone }));
      apiOk = true; this.apiOnline.set(true);
    } catch { /* fall through to local check */ }
    let found = false;
    this.bookings.update((list) => list.map((b) => {
      if (b.code.toUpperCase() === code.trim().toUpperCase() &&
          b.phone.replace(/\s/g, '') === phone.replace(/\s/g, '') &&
          b.status !== 'cancelled') { found = true; return { ...b, status: 'cancelled' as BookingStatus }; }
      return b;
    }));
    if (found || apiOk) this.forgetMyBooking(code, phone);
    return found || apiOk;
  }

  // ---- Owner operations (local-first, then API) ----
  private send(req: ReturnType<HttpClient['post']>): void { req.subscribe({ error: () => undefined }); }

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
    this.send(this.http.patch(`${this.api}/owner/bookings/${id}`, patch));
  }
  addWalkIn(input: Omit<Booking, 'id' | 'code' | 'status'>): void {
    const branchName = input.branchName || this.branchName(input.branchId) || undefined;
    const booking: Booking = { ...input, branchName, id: `b${Date.now()}`, code: `WALK-${Math.floor(1000 + Math.random() * 9000)}`, status: 'confirmed', walkIn: true };
    this.bookings.update((b) => [...b, booking]);
    const { branchName: _localOnly, ...rest } = booking;
    const payload = /^\d+$/.test(String(rest.branchId ?? '')) ? rest
      : { ...rest, branchId: undefined };
    this.send(this.http.post(`${this.api}/owner/bookings/walk-in`, payload));
  }
  blockSlot(input: Omit<BlockedSlot, 'id'>): void {
    const slot = { ...input, id: `x${Date.now()}` };
    this.blocked.update((b) => [...b, slot]);
    this.send(this.http.post(`${this.api}/owner/blocked-slots`, slot));
  }
  unblockSlot(id: string): void {
    this.blocked.update((b) => b.filter((x) => x.id !== id));
    this.send(this.http.delete(`${this.api}/owner/blocked-slots/${id}`));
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
