import { Component, Input, OnChanges } from '@angular/core';

export type PictureFocus = 'person' | 'nails' | 'interior' | 'center';

/**
 * Person-focused picture display at a balanced size for its section.
 *
 * Robel wants the person — head and shoulders — to be the focus, not the
 * whole body. Frames keep their capped heights (pictures stay a managed
 * size, two columns stay neat) and the photo fills the frame with
 * `object-fit: cover`, positioned toward the head/shoulders for people.
 * Some of the body/background may be cropped when the frame is smaller
 * than the photo; the picture is never stretched and there are no
 * blurred sides. Nails/pedicure and interior photos use a centred
 * subject focus so hands/nails and the room are not cut badly.
 *
 * Owner framing travels with the picture as a `#focus=x,y,zoom`
 * fragment on its stored URL (x/y fractions 0–1, zoom 1–3). Older
 * `#focus=x,y` values still work (zoom defaults to 1). The fragment is
 * stripped before the image loads, so no database/backend change is
 * needed for framing to persist for every visitor.
 */
@Component({
  selector: 'app-picture',
  standalone: true,
  template: `
    <div class="frame" [class]="size">
      @if (resolvedSrc && !imageFailed) {
        <img class="focused" [src]="resolvedSrc" [alt]="alt"
             (error)="imageFailed = true"
             [style.object-position]="objectPosition"
             [style.--owner-zoom]="zoomValue" [style.transform-origin]="objectPosition">
      } @else {
        <div class="empty-picture" role="img" [attr.aria-label]="alt || 'No picture yet'">
          <span aria-hidden="true">✿</span><small>No picture yet</small>
        </div>
      }
    </div>`,
  styles: [`
    :host { display: block; }
    .frame {
      overflow: hidden; border-radius: 16px; width: 100%;
      background: transparent; /* clean card/page background, no side bars */
      height: 240px; /* default card size */
    }
    .empty-picture {
      width: 100%; height: 100%; display: grid; place-content: center;
      justify-items: center; gap: 4px; text-align: center;
      background: var(--surface-alt); color: var(--muted);
    }
    .empty-picture span { font-size: 34px; line-height: 1; color: var(--accent); }
    .empty-picture small { font-size: 13px; font-weight: 600; }
    .focused {
      width: 100%; height: 100%; display: block;
      object-fit: cover; /* fill frame, focus subject, never stretch */
      transform: scale(var(--owner-zoom, 1));
      transition: transform .45s ease;
    }
    /* A gentle zoom on the compact service/gallery cards only. The
       owner's saved zoom stays underneath it. */
    .frame.card:hover .focused,
    .frame.service:hover .focused,
    .frame.gallery:hover .focused {
      transform: scale(calc(var(--owner-zoom, 1) * 1.045));
    }
    @media (prefers-reduced-motion: reduce) {
      .empty-picture {
      width: 100%; height: 100%; display: grid; place-content: center;
      justify-items: center; gap: 4px; text-align: center;
      background: var(--surface-alt); color: var(--muted);
    }
    .empty-picture span { font-size: 34px; line-height: 1; color: var(--accent); }
    .empty-picture small { font-size: 13px; font-weight: 600; }
    .focused { transition: none; }
      .frame.card:hover .focused,
    .frame.service:hover .focused,
      .frame.gallery:hover .focused { transform: scale(var(--owner-zoom, 1)); }
    }
    /* Balanced heights by section (desktop) */
    .frame.hero    { height: min(64vh, 580px); }
    .frame.door    { height: 240px; }
    .frame.card    { height: 240px; }
    .frame.service { height: 420px; } /* Our services: tall portrait-friendly */
    /* Owner Services & prices list: same 470×420 customer crop, centred
       in the owner card and scaled down without changing aspect. */
    .frame.owner-service {
      width: min(470px, 100%); height: auto; aspect-ratio: 470 / 420;
      margin: 0 auto;
    }
    .frame.gallery { height: 420px; } /* Recent work: same tall portrait as Our services */
    /* Owner Gallery list: same 470×420 customer crop, centred
       in the owner card and scaled down without changing aspect. */
    .frame.owner-gallery {
      width: min(470px, 100%); height: auto; aspect-ratio: 470 / 420;
      margin: 0 auto;
    }
    .frame.team    { height: 190px; } /* Meet the girls: compact */
    .frame.wide    { height: 360px; }
    .frame.preview { height: 220px; }
    .frame.thumb   { height: 180px; }
    /* Smaller on phones so two columns stay neat, not oversized */
    @media (max-width: 767px) {
      .frame.hero    { height: 440px; }
      .frame.door    { height: 160px; }
      .frame.card    { height: 158px; }
      .frame.service { height: 260px; } /* Our services portrait */
      .frame.gallery { height: 260px; } /* Recent work portrait, same as services */
      .frame.team    { height: 132px; }
      .frame.wide    { height: 230px; }
      .frame.preview { height: 200px; }
      .frame.thumb   { height: 150px; }
    }
  `],
})
export class PictureComponent implements OnChanges {
  imageFailed = false;
  ngOnChanges(): void { this.imageFailed = false; }
  @Input({ required: true }) src = '';
  @Input() alt = '';
  /** Section size: hero | door | card | service | owner-service | gallery | owner-gallery | team | wide | preview | thumb */
  @Input() size = 'card';
  /** Subject focus: person (head/shoulders) | nails | interior | center.
   *  When omitted it is inferred from the file name, defaulting to person. */
  @Input() focus?: PictureFocus;
  /** Optional detected focal point, fractions 0–1. Overrides `focus`. */
  @Input() focalX?: number | null;
  @Input() focalY?: number | null;
  /** Optional zoom override (1 = normal, up to 3). */
  @Input() zoom?: number | null;
  /** Kept for compatibility with existing usages; sizing is by `size`. */
  @Input() ratio = '';

  private get cleanSrc(): string {
    return (this.src || '').split('#')[0];
  }

  /** Framing saved on a picture URL as #focus=x,y[,zoom]. */
  private get savedFrame(): PictureFrame | null { return parsePictureFrame(this.src); }

  get zoomValue(): number {
    return clampZoom(this.zoom ?? this.savedFrame?.zoom ?? 1);
  }

  get objectPosition(): string {
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    if (this.focalX != null && this.focalY != null) {
      return `${clamp(this.focalX) * 100}% ${clamp(this.focalY) * 100}%`;
    }
    const saved = this.savedFrame;
    if (saved) return `${clamp(saved.x) * 100}% ${clamp(saved.y) * 100}%`;
    switch (this.effectiveFocus) {
      case 'nails': return '50% 50%';    // hands/nails stay centred
      case 'interior': return '50% 45%'; // room, slightly above centre
      case 'center': return '50% 50%';
      default: return '50% 18%';         // person: head and shoulders
    }
  }

  private get effectiveFocus(): PictureFocus {
    if (this.focus) return this.focus;
    const name = this.cleanSrc.toLowerCase();
    if (name.includes('nails') || name.includes('pedicure')) return 'nails';
    if (name.includes('interior')) return 'interior';
    return 'person';
  }

  get resolvedSrc(): string { return resolvePictureSrc(this.src); }
}

export interface PictureFrame { x: number; y: number; zoom: number; }

export const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0.5));
export const clampZoom = (v: number) => Math.min(3, Math.max(1, Number.isFinite(v) ? v : 1));

export function defaultPictureFrame(focus: PictureFocus = 'person'): PictureFrame {
  if (focus === 'nails' || focus === 'center') return { x: 0.5, y: 0.5, zoom: 1 };
  if (focus === 'interior') return { x: 0.5, y: 0.45, zoom: 1 };
  return { x: 0.5, y: 0.18, zoom: 1 }; // head and shoulders
}

/** Parse #focus=x,y or #focus=x,y,zoom from a stored picture URL. */
export function parsePictureFrame(src?: string | null): PictureFrame | null {
  const match = /#focus=([\d.]+),([\d.]+)(?:,([\d.]+))?/.exec(src || '');
  if (!match) return null;
  const x = Number(match[1]); const y = Number(match[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x: clamp01(x), y: clamp01(y), zoom: clampZoom(Number(match[3] ?? 1)) };
}

export function stripPictureFrame(src?: string | null): string {
  return (src || '').split('#')[0];
}

/** Return the same picture URL with owner framing saved in its fragment. */
export function withPictureFrame(src: string, frame: PictureFrame): string {
  const clean = stripPictureFrame(src).trim();
  if (!clean) return clean;
  return `${clean}#focus=${clamp01(frame.x).toFixed(3)},${clamp01(frame.y).toFixed(3)},${clampZoom(frame.zoom).toFixed(2)}`;
}

/**
 * Uploaded pictures keep their relative /uploads/... path. The Angular
 * dev-server proxy forwards /uploads to the backend, so the same path
 * works on localhost and through the single frontend ngrok tunnel.
 */
export function resolvePictureSrc(src?: string | null): string {
  return stripPictureFrame(src);
}

/**
 * Try to find the person's face in a chosen photo using the browser's
 * built-in FaceDetector API (available in Chrome/Edge on some devices).
 * Returns a focal point biased so the head sits in the upper part of
 * the frame with shoulders below, or null when detection is not
 * available / no face is found — callers then use the head/shoulders
 * top-focus fallback. This is real on-device detection when the API
 * exists; it is never faked.
 */
export async function detectFaceFocus(
  file: File,
): Promise<{ x: number; y: number } | null> {
  const FaceDetectorCtor = (globalThis as any).FaceDetector;
  if (!FaceDetectorCtor || typeof createImageBitmap !== 'function') return null;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const detector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 5 });
    const faces = await detector.detect(bitmap);
    if (!faces?.length || !bitmap.width || !bitmap.height) return null;
    // Focus the largest face (the main person).
    const face = faces.reduce((a: any, b: any) =>
      (b.boundingBox.width * b.boundingBox.height >
       a.boundingBox.width * a.boundingBox.height ? b : a));
    const box = face.boundingBox;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const x = clamp((box.x + box.width / 2) / bitmap.width, 0.2, 0.8);
    // Face centre, pulled up a little so head + shoulders fill the frame.
    const y = clamp(((box.y + box.height / 2) / bitmap.height) * 0.8, 0.1, 0.45);
    return { x, y };
  } catch {
    return null;
  } finally {
    bitmap?.close?.();
  }
}
