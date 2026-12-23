import { Injectable } from '@angular/core';

/**
 * Elegant scroll-reveal motion for the public website.
 *
 * Sections, headings, cards and pictures fade in while flowing slowly
 * upward as they enter the screen, and replay gently when they leave
 * and re-enter (scrolling down or back up). Cards inside a grid are
 * staggered. The owner dashboard/login and the entry page are left
 * alone (the entry page has its own load-in animation in styles.css).
 *
 * Safety: elements are only hidden after this service marks them, so
 * if JavaScript or IntersectionObserver is unavailable nothing stays
 * hidden. `prefers-reduced-motion` disables the effect completely.
 */
@Injectable({ providedIn: 'root' })
export class ScrollRevealService {
  private observer: IntersectionObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private scanQueued = false;
  private started = false;
  private readonly seen = new WeakSet<Element>();
  private readonly settleTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

  /** Public-page blocks that flow upward. Booking inputs are never targeted. */
  private static readonly SELECTOR = [
    'main section > h1',
    'main section > h2',
    'main section > .eyebrow',
    'main section > p.muted',
    'main section > h3',
    'main .hero > div > *',
    'main .herofig',
    'main .stats > div',
    'main .door',
    'main article.card',
    'main figure.gfig',
    'main .bridalpic',
    'main .bridaltext',
    'main .pricelist > h2',
    'main .pricelist > p',
    'main .pricegrid > div',
    'main .smallplace > *',
    'main .card.review',
    'main .bookcard',
    'main .upcoming',
    'main .cancelbox',
    'main .branch-card',
    'main section#visit .visit-grid > div:first-child',
    'main section#visit .visit-grid > div:last-child > h2',
    'main details.faq',
    'footer .foot > div',
  ].join(',');

  /** Form containers animate once only, so filling them in is never disturbed. */
  private static readonly ONCE_SELECTOR = '.bookcard,.cancelbox';

  init(): void {
    if (this.started || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.started = true;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !('IntersectionObserver' in window)) return; // content simply stays visible

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.classList.add('is-visible');
            const delay = Number(el.dataset['revealDelay'] || 0);
            const timer = setTimeout(() => el.classList.add('reveal-settled'), 950 + delay);
            this.settleTimers.set(el, timer);
            if (el.dataset['revealOnce'] === 'true') this.observer?.unobserve(el);
          } else if (entry.intersectionRatio === 0 && el.dataset['revealOnce'] !== 'true') {
            // Fully off screen: reset so the slow upward flow replays on re-entry.
            const timer = this.settleTimers.get(el);
            if (timer) clearTimeout(timer);
            el.classList.remove('is-visible', 'reveal-settled');
          }
        }
      },
      // Start a little before the block is fully on screen; threshold 0
      // also works for blocks taller than the phone screen.
      { threshold: [0, 0.08], rootMargin: '0px 0px -6% 0px' },
    );

    this.scan();
    // Angular renders/filters content dynamically; pick up new blocks too.
    this.mutationObserver = new MutationObserver(() => this.queueScan());
    this.mutationObserver.observe(document.body, { childList: true, subtree: true });
  }

  private queueScan(): void {
    if (this.scanQueued) return;
    this.scanQueued = true;
    requestAnimationFrame(() => {
      this.scanQueued = false;
      this.scan();
    });
  }

  private scan(): void {
    if (!this.observer) return;
    const path = window.location.pathname;
    if (path.startsWith('/owner')) return; // dashboard/login: no motion

    const elements = document.querySelectorAll<HTMLElement>(ScrollRevealService.SELECTOR);
    const perParent = new Map<Element, number>();
    elements.forEach((el) => {
      if (this.seen.has(el)) return;
      if (el.closest('app-entry, app-dashboard, .lightbox')) return;
      // Never nest one reveal inside another (avoids double motion).
      if (el.parentElement?.closest('.reveal-init')) return;
      this.seen.add(el);

      // Stagger siblings inside the same grid/row, capped so it stays calm.
      const parent = el.parentElement ?? document.body;
      const index = perParent.get(parent) ?? 0;
      perParent.set(parent, index + 1);
      const delay = Math.min(index, 5) * 90;
      el.dataset['revealDelay'] = String(delay);
      el.style.setProperty('--reveal-delay', `${delay}ms`);
      if (el.matches(ScrollRevealService.ONCE_SELECTOR)) el.dataset['revealOnce'] = 'true';

      el.classList.add('reveal-init');
      this.observer!.observe(el);
    });
  }
}
