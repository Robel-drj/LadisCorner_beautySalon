import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreService } from '../core/store.service';
import {
  PictureFocus, PictureFrame, clamp01, clampZoom, defaultPictureFrame,
  detectFaceFocus, parsePictureFrame, resolvePictureSrc, stripPictureFrame,
  withPictureFrame,
} from './picture.component';

/**
 * Owner picture framing editor used for workers, services, gallery and
 * the salon main photo. The owner can choose a photo from a file, drag
 * the picture to choose the focus area, zoom in/out, use the
 * head-and-shoulders preset, or reset. Framing is saved in the picture
 * URL fragment (#focus=x,y,zoom), so no backend/database change is
 * needed and the customer website shows exactly this framing.
 */
@Component({
  selector: 'app-picture-editor',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="editor">
      <div class="row" style="margin:0 0 8px">
        <label class="btn ghost small" [for]="fileId" style="margin:0">
          {{ uploading() ? 'Uploading photo…' : 'Choose photo from file' }}
        </label>
        <input [id]="fileId" type="file" accept="image/jpeg,image/png,image/webp,image/gif"
               hidden [disabled]="uploading()" (change)="onPhotoChosen($event)">
        @if (chosenName()) { <span class="muted">{{ chosenName() }}</span> }
      </div>
      <p class="muted hint">JPEG, PNG, WebP or GIF, up to 5 MB. Drag the picture to
        choose which part shows on the website, then zoom in or out.</p>
      @if (error()) { <p class="err">{{ error() }}</p> }
      @if (message()) { <p class="ok">{{ message() }}</p> }

      <div class="frame" [class]="size" (pointerdown)="startDrag($event)"
           (pointermove)="drag($event)" (pointerup)="endDrag($event)"
           (pointercancel)="endDrag($event)" title="Drag to move the focus area">
        @if (displaySrc) {
          <img [src]="displaySrc" [alt]="alt" draggable="false"
               [style.object-position]="objectPosition"
               [style.transform]="transform" [style.transform-origin]="objectPosition">
        }
        <span class="draghint">↔ Drag picture to move focus</span>
      </div>

      <div class="controls">
        <button type="button" class="btn ghost small" (click)="zoomBy(-0.15)"
                [disabled]="frame.zoom <= 1">− Zoom out</button>
        <input type="range" min="1" max="3" step="0.01" aria-label="Zoom"
               [ngModel]="frame.zoom" (ngModelChange)="setZoom($event)">
        <button type="button" class="btn ghost small" (click)="zoomBy(0.15)"
                [disabled]="frame.zoom >= 3">+ Zoom in</button>
        <span class="muted">{{ zoomPercent }}%</span>
      </div>
      <div class="controls sliders">
        <label>Left ↔ right
          <input type="range" min="0" max="1" step="0.01" aria-label="Focus left or right"
                 [ngModel]="frame.x" (ngModelChange)="setFrame({ x: $event })">
        </label>
        <label>Up ↔ down
          <input type="range" min="0" max="1" step="0.01" aria-label="Focus up or down"
                 [ngModel]="frame.y" (ngModelChange)="setFrame({ y: $event })">
        </label>
      </div>
      <div class="row">
        <button type="button" class="btn ghost small" (click)="headShoulders()">
          Head &amp; shoulders</button>
        <button type="button" class="btn ghost small" (click)="center()">Centre</button>
        <button type="button" class="btn ghost small" (click)="reset()">Reset focus</button>
      </div>
      <p class="muted hint">This preview is how the picture will show on the website.
        Press the form's Save button to keep the photo and its framing.</p>
    </div>`,
  styles: [`
    .editor { margin: 4px 0 10px; }
    .hint { margin: 0 0 8px; font-size: .92em; }
    .frame { position: relative; overflow: hidden; border-radius: 16px; width: 100%;
      height: 220px; cursor: grab; touch-action: none; user-select: none;
      background: var(--surface-alt, #f1e3d0); outline: 2px dashed var(--border, #d8c3a5);
      outline-offset: -2px; }
    .frame:active { cursor: grabbing; }
    .frame img { width: 100%; height: 100%; display: block; object-fit: cover;
      pointer-events: none; }
    /* Exact customer-site aspect ratios: same crop in owner preview.
       Width is capped at the customer frame width; aspect-ratio keeps
       the crop identical even when the owner form is narrower. */
    .frame.hero { max-width: 500px; height: auto; aspect-ratio: 500 / 580; }
    .frame.wide { max-width: 720px; height: auto; aspect-ratio: 720 / 360; }
    .frame.gallery { max-width: 470px; height: auto; aspect-ratio: 470 / 420; }
    .frame.card { max-width: 470px; height: auto; aspect-ratio: 470 / 240; }
    .frame.service { max-width: 470px; height: auto; aspect-ratio: 470 / 420; }
    .frame.team { max-width: 350px; height: auto; aspect-ratio: 350 / 190; }
    .frame.door { max-width: 470px; height: auto; aspect-ratio: 470 / 240; }
    .frame.preview { height: 220px; }
    .draghint { position: absolute; left: 10px; bottom: 10px; padding: 4px 10px;
      border-radius: 999px; background: rgba(0,0,0,.55); color: #fff; font-size: .85em; }
    .controls { display: flex; align-items: center; gap: 10px; margin: 10px 0; }
    .controls input[type=range] { flex: 1; width: auto; }
    .sliders label { flex: 1; margin: 0; font-size: .92em; }
    .sliders input { width: 100%; }
    .ok { color: #176b2c; font-weight: 600; } .err { color: #b3261e; font-weight: 600; }
    @media (max-width: 767px) {
      /* Keep customer aspect ratio on phones too (no wider crop). */
      .frame.preview { height: 200px; }
      .controls { flex-wrap: wrap; } .controls .btn { min-height:44px; } .sliders { flex-direction:column; gap:12px; } input[type=range]{min-height:44px} .frame{max-width:100%}
    }`],
})
export class PictureEditorComponent {
  @Input() alt = 'Picture preview';
  @Input() size = 'preview';
  @Input() focus: PictureFocus = 'person';
  @Output() imageUrlChange = new EventEmitter<string>();
  @Output() uploadingChange = new EventEmitter<boolean>();

  frame: PictureFrame = defaultPictureFrame('person');
  chosenName = signal(''); error = signal(''); message = signal('');
  uploading = signal(false);
  readonly fileId = `picture-file-${Math.random().toString(36).slice(2, 9)}`;

  private url = '';
  private lastEmitted = '';
  private previewUrl = '';
  private dragging: { id: number; x: number; y: number; w: number; h: number } | null = null;

  constructor(private store: StoreService) {}

  @Input() set imageUrl(value: string | undefined) {
    const next = value || '';
    if (next === this.url || next === this.lastEmitted) { this.url = next; return; }
    // External change (Edit clicked, URL pasted, form reset): load its framing.
    this.url = next;
    this.clearPreview();
    this.frame = parsePictureFrame(next) ?? defaultPictureFrame(this.focus);
  }
  get imageUrl(): string { return this.url; }

  get displaySrc(): string {
    return this.previewUrl || resolvePictureSrc(this.url);
  }
  get objectPosition(): string {
    return `${clamp01(this.frame.x) * 100}% ${clamp01(this.frame.y) * 100}%`;
  }
  get transform(): string {
    const zoom = clampZoom(this.frame.zoom);
    return zoom > 1 ? `scale(${zoom})` : 'none';
  }
  get zoomPercent(): number { return Math.round(clampZoom(this.frame.zoom) * 100); }

  setFrame(patch: Partial<PictureFrame>): void {
    this.frame = {
      x: clamp01(patch.x ?? this.frame.x),
      y: clamp01(patch.y ?? this.frame.y),
      zoom: clampZoom(patch.zoom ?? this.frame.zoom),
    };
    this.emit();
  }
  setZoom(zoom: number): void { this.setFrame({ zoom: Number(zoom) }); }
  zoomBy(delta: number): void { this.setFrame({ zoom: this.frame.zoom + delta }); }
  headShoulders(): void { this.setFrame({ x: 0.5, y: 0.18, zoom: Math.max(1.2, this.frame.zoom) }); }
  center(): void { this.setFrame({ x: 0.5, y: 0.5 }); }
  reset(): void { this.frame = defaultPictureFrame(this.focus); this.emit(); }

  startDrag(event: PointerEvent): void {
    const el = event.currentTarget as HTMLElement;
    el.setPointerCapture?.(event.pointerId);
    this.dragging = { id: event.pointerId, x: event.clientX, y: event.clientY,
      w: el.clientWidth || 1, h: el.clientHeight || 1 };
  }
  drag(event: PointerEvent): void {
    if (!this.dragging || event.pointerId !== this.dragging.id) return;
    const dx = event.clientX - this.dragging.x;
    const dy = event.clientY - this.dragging.y;
    this.dragging.x = event.clientX; this.dragging.y = event.clientY;
    // Dragging the picture right/down reveals its left/top part.
    const scale = 1 / clampZoom(this.frame.zoom);
    this.setFrame({
      x: this.frame.x - (dx / this.dragging.w) * scale,
      y: this.frame.y - (dy / this.dragging.h) * scale,
    });
  }
  endDrag(event: PointerEvent): void {
    if (this.dragging?.id === event.pointerId) this.dragging = null;
  }

  async onPhotoChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set(''); this.message.set('');
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      this.error.set('That file is not a photo we can use. Please choose a JPEG, PNG, WebP or GIF picture.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.error.set('That photo is too big (over 5 MB). Please choose a smaller photo.');
      return;
    }
    this.clearPreview();
    this.chosenName.set(file.name);
    this.previewUrl = URL.createObjectURL(file);
    this.frame = defaultPictureFrame(this.focus);
    this.setUploading(true);
    try {
      let detected: { x: number; y: number } | null = null;
      if (this.focus === 'person') {
        detected = await detectFaceFocus(file);
        if (detected) this.frame = { ...detected, zoom: 1.2 };
      }
      const saved = await this.store.uploadImage(file);
      this.url = withPictureFrame(saved, this.frame);
      this.lastEmitted = this.url;
      this.imageUrlChange.emit(this.url);
      this.message.set(detected
        ? 'Photo uploaded and focused on the face. Drag or zoom to adjust, then press Save.'
        : 'Photo uploaded. Drag or zoom to choose the focus area, then press Save.');
    } catch (e: any) {
      this.clearPreview(); this.chosenName.set('');
      this.error.set(e?.error?.error?.message
        || 'The photo could not be uploaded. Check the backend is running and you are logged in as owner, then try again.');
    } finally {
      this.setUploading(false);
    }
  }

  private emit(): void {
    const clean = stripPictureFrame(this.url).trim();
    if (!clean) return; // nothing saved yet; framing applies after upload/paste
    this.url = withPictureFrame(clean, this.frame);
    this.lastEmitted = this.url;
    this.imageUrlChange.emit(this.url);
  }
  private setUploading(v: boolean): void {
    this.uploading.set(v); this.uploadingChange.emit(v);
  }
  private clearPreview(): void {
    if (this.previewUrl.startsWith('blob:')) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = '';
  }
}
