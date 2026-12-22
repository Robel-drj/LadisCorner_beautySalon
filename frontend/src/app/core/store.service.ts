import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  BlockedSlot, Booking, BookingStatus, GalleryItem, Review, SalonSettings, Service, Worker,
  WorkerRating, WorkerRatingsOverview,
} from './models';
import { DEMO_BOOKINGS, DEMO_GALLERY, DEMO_REVIEWS, DEMO_SERVICES, DEMO_SETTINGS, DEMO_WORKERS } from './demo-data';
import { mergeContent } from './website-content';
import { WebsiteContent } from './models';

/**
 * Single source of truth (signals). Tries the API first; falls back to demo
 * data so the demo site works before the backend is running. Every owner
 * mutation updates local state immediately and also sends it to the API.
 *
 * Expected API (base = environment.apiBaseUrl):
 *   GET    /services /workers /gallery /reviews /settings
 *   POST   /bookings                      {serviceId,workerId,date,time,customerName,phone}
 *   POST   /bookings/cancel               {code,phone}
 *   GET    /owner/bookings   PATCH /owner/bookings/:id {status?,date?,time?}
 *   POST   /owner/bookings/walk-in        POST /owner/blocked-slots
 *   POST|PUT|DELETE /owner/services|workers|gallery[/:id]
 *   PUT    /owner/settings   PUT /owner/theme   POST /auth/login
 */
@Injectable({ providedIn: 'root' })
export class StoreService {
  private api = environment.apiBaseUrl;
  readonly services = signal<Service[]>(DEMO_SERVICES);
  readonly workers = signal<Worker[]>(DEMO_WORKERS);
  readonly gallery = signal<GalleryItem[]>(DEMO_GALLERY);
  readonly reviews = signal<Review[]>(DEMO_REVIEWS);
  readonly bookings = signal<Booking[]>(DEMO_BOOKINGS);
  readonly blocked = signal<BlockedSlot[]>([]);
  readonly settings = signal<SalonSettings>(DEMO_SETTINGS);
  readonly apiOnline = signal(false);

  constructor(private http: HttpClient) {}

  async init(): Promise<void> {
    const get = async <T>(path: string, apply: (v: T) => void) => {
      try { apply(await firstValueFrom(this.http.get<T>(this.api + path))); this.apiOnline.set(true); }
      catch { /* keep demo data */ }
    };
    await Promise.all([
      get<Service[]>('/services', (v) => Array.isArray(v) && v.length && this.services.set(v.map(x=>this.normService(x)))),
      get<Worker[]>('/workers', (v) => Array.isArray(v) && v.length && this.workers.set(v.map(x=>this.normWorker(x)))),
      get<GalleryItem[]>('/gallery', (v) => Array.isArray(v) && v.length && this.gallery.set(v.map(x=>this.normGallery(x)))),
      get<any[]>('/reviews', (v) => Array.isArray(v) && v.length && this.reviews.set(v.map((x:any)=>({id:String(x.id),name:x.name??x.customerName,area:x.area,service:x.service??x.serviceName,rating:Number(x.rating),text:x.text??x.comment})))),
      get<SalonSettings>('/settings', (v) => v?.name && this.settings.set({ ...DEMO_SETTINGS, ...v, content: mergeContent((v as any).content) })),
      get<Booking[]>('/owner/bookings', (v) => Array.isArray(v) && this.bookings.set(v)),
      get<BlockedSlot[]>('/owner/blocked-slots', (v) => Array.isArray(v) && this.blocked.set(v)),
    ]);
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
    return {...x,id:String(x.id),specialties:(x.specialties??demo?.specialties??[]).map((c:string)=>c==='Bridal'?'Bridal & Packages':c),rating:Number(x.rating??5),ratingAverage:Number(x.ratingAverage??0),ratingCount:Number(x.ratingCount??0),imageUrl:this.photo(x.imageUrl,demo?.imageUrl??'assets/photos/worker-meron.jpg'),days:x.days??demo?.days,startTime:x.startTime??'09:00',endTime:x.endTime??'20:00'};
  }
  private normGallery(x:any):GalleryItem{
    const demo=DEMO_GALLERY.find(d=>d.title===x.title);
    return {...x,id:String(x.id),category:(x.category==='Bridal'?'Bridal & Packages':x.category),imageUrl:this.photo(x.imageUrl,demo?.imageUrl??'assets/photos/albaso.jpg'),caption:x.caption??x.title};
  }
  openLabel(now=new Date()):string{
    const day=now.getDay(); const open=day===0?'10:00':'09:00'; const close=day===0?'18:00':'20:00';
    const cur=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    if(cur<open) return `Opens today at ${open}`;
    if(cur<close) return `Open now · closes ${close}`;
    return 'Closed now · opens tomorrow';
  }
  serviceName(id: string): string { return this.services().find((s) => s.id === id)?.name ?? 'Service'; }
  workerName(id: string): string {
    return id === 'any' ? 'Any available' : this.workers().find((w) => w.id === id)?.name ?? 'Stylist';
  }

  /** Time slots for a date from opening hours. */
  slots(): string[] { return ['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00']; }

  /**
   * Real availability from the backend (held bookings + blocked slots +
   * package duration + salon-timezone past times). Returns null when the
   * API is unreachable or ids are still demo ids, so the form can fall
   * back to local rules instead of disabling every time.
   */
  async getAvailability(date: string, workerId: string, serviceId: string):
      Promise<{ time: string; available: boolean }[] | null> {
    if (!/^\d+$/.test(serviceId)) return null;
    if (workerId !== 'any' && !/^\d+$/.test(workerId)) return null;
    try {
      const q = new URLSearchParams({ date, workerId, serviceId });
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
  isSlotTaken(date: string, time: string, workerId: string): boolean {
    const live: BookingStatus[] = ['pending', 'confirmed', 'finished'];
    const booked = this.bookings().some((b) =>
      b.date === date && b.time === time && live.includes(b.status) &&
      (workerId === 'any' ? false : b.workerId === workerId || b.workerId === 'any'));
    const blocked = this.blocked().some((b) =>
      b.date === date && b.time === time && (b.workerId === 'any' || workerId === 'any' || b.workerId === workerId));
    return booked || blocked;
  }

  isOpenNow(now = new Date()): boolean {
    const cur = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    return now.getDay()===0 ? (cur>='10:00' && cur<'18:00') : (cur>='09:00' && cur<'20:00');
  }

  async createBooking(input: Omit<Booking, 'id' | 'code' | 'status'>): Promise<Booking> {
    try {
      const saved = await firstValueFrom(this.http.post<Booking>(`${this.api}/bookings`, input));
      const booking = { ...input, ...saved, status: saved.status ?? 'pending' as BookingStatus };
      this.bookings.update((b) => [...b, booking]);
      return booking;
    } catch (e) {
      if (this.apiOnline()) throw e; // real server error (e.g. slot just taken)
      const booking: Booking = {
        ...input, id: `b${Date.now()}`,
        code: `LUL-${Math.floor(1000 + Math.random() * 9000)}`, status: 'pending',
      };
      this.bookings.update((b) => [...b, booking]);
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
      apiOk = true;
    } catch { /* fall through to local check */ }
    let found = false;
    this.bookings.update((list) => list.map((b) => {
      if (b.code.toUpperCase() === code.trim().toUpperCase() &&
          b.phone.replace(/\s/g, '') === phone.replace(/\s/g, '') &&
          b.status !== 'cancelled') { found = true; return { ...b, status: 'cancelled' as BookingStatus }; }
      return b;
    }));
    return found || apiOk;
  }

  // ---- Owner operations (local-first, then API) ----
  private send(req: ReturnType<HttpClient['post']>): void { req.subscribe({ error: () => undefined }); }

  updateBooking(id: string, patch: Partial<Booking>): void {
    this.bookings.update((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    this.send(this.http.patch(`${this.api}/owner/bookings/${id}`, patch));
  }
  addWalkIn(input: Omit<Booking, 'id' | 'code' | 'status'>): void {
    const booking: Booking = { ...input, id: `b${Date.now()}`, code: `WALK-${Math.floor(1000 + Math.random() * 9000)}`, status: 'confirmed', walkIn: true };
    this.bookings.update((b) => [...b, booking]);
    this.send(this.http.post(`${this.api}/owner/bookings/walk-in`, booking));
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
  saveWorker(w: Worker): void { this.upsert(this.workers, w, '/owner/workers'); }
  deleteWorker(id: string): void { this.remove(this.workers, id, '/owner/workers'); }
  saveGallery(g: GalleryItem): void { this.upsert(this.gallery, g, '/owner/gallery'); }
  deleteGallery(id: string): void { this.remove(this.gallery, id, '/owner/gallery'); }

  /** Editable website wording/pictures, defaults merged in. */
  content(): WebsiteContent { return mergeContent(this.settings().content); }

  saveSettings(s: SalonSettings): void {
    this.settings.set(s);
    this.send(this.http.put(`${this.api}/owner/settings`, s));
  }

  /** Save and verify the backend really stored the content (an old
   * backend without the content column would silently drop it). */
  async saveSettingsAsync(s: SalonSettings): Promise<void> {
    const saved = await firstValueFrom(
      this.http.put<any>(`${this.api}/owner/settings`, s));
    if (!saved || typeof saved !== 'object' || !('content' in saved)) {
      throw new Error('The backend did not save the website content. '
        + 'Update the backend files, run npm run migrate in the backend '
        + 'folder, restart the backend, then save again.');
    }
    this.settings.set({ ...DEMO_SETTINGS, ...saved, content: mergeContent(saved.content) });
    this.apiOnline.set(true);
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
