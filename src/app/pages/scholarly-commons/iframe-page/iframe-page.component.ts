import {ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, NgZone, afterNextRender, computed, effect, inject, signal, viewChild} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {DomSanitizer} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';
import {map} from 'rxjs/operators';
import {PageMetaService} from '../../../services/page-meta.service';
import {appRouteSegments, isAppPath, isArticlePath, routeForJoomlaPath} from './iframe-pages.config';
import {JOOMLA_SITE_ORIGIN, joomlaFrameSrc, joomlaSiteUrl, toJoomlaFragment, toJoomlaPath, withItemId, withoutTmpl} from './joomla-path';

/** Downloads rather than pages: always opened in a new tab. */
const FILE_LINK = /\.(pdf|zip|docx?|xlsx?|pptx?|csv|png|jpe?g|gif|svg|webp)$/i;

/**
 * Pins the framed page's full-height sections (UIkit's uk-height-viewport) to the visible part of the window.
 * The iframe grows to the height of its page, so inside it `100vh` is that height: a section sized from it would
 * grow with the iframe, and the iframe with the section, without end.
 */
const FRAME_STYLE = `
  /* UIkit override attempted: uk-height-viewport in the framed page measures the iframe, which is as tall as its
     page, so its min-height takes the window's visible height from a custom property the app keeps up to date. */
  [uk-height-viewport] { min-height: var(--sc-visible-height) !important; }
`;

/** What a link of the framed page leads to. */
type LinkTarget =
  | {kind: 'app'; url: string}
  | {kind: 'joomla'; path: string; fragment?: string}
  | {kind: 'outside'}
  | {kind: 'blocked'};

/**
 * Embeds a Joomla page (route data `joomlaPath`) in a same-origin iframe served through the
 * `/pages` proxy. Because the iframe is same-origin, its links are handled here, with nothing to
 * install on the Joomla side. What a link does depends on what it points at:
 *  - one of the menu pages, or one of the app's own routes: the app navigates there;
 *  - any other page of the Joomla site: a new tab, except for articles on pages with `openJoomlaPagesInPlace`
 *    (News), which load in the iframe and its path goes into a shareable `?path=` of the current route (with the
 *    current page's `Itemid` when it has none, so it keeps the same theme);
 *  - other websites and files: a new tab.
 *
 * Link convention for Joomla content: link to a page of the app with the app's own root-relative path,
 * without a host, `.html` alias or `?option=` query: `/discover`, `/join`, `/how-to-start#esc-researcher`.
 * Such a link is the app's address, so the status bar shows nothing that looks like another site, and it
 * keeps working if the Joomla host changes. The older forms (SEF aliases, article ids, the Joomla host in
 * the link) still work and are rewritten to the app's path when the page loads.
 *
 * A `?path=` query parameter is still accepted as a deep link into the iframe, and the anchor of a
 * menu page goes into the route fragment, so deep links and the browser back button keep working.
 */
@Component({
  selector: 'app-sc-iframe-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'(window:resize)': 'onWindowResize()'},
  template: `
    @if (initialSrc) {
      <iframe
        #frame
        class="uk-display-block uk-width-1-1"
        uk-height-viewport="offset-top: true"
        [style.height.px]="frameHeight()"
        [title]="frameTitle()"
        [src]="initialSrc"
        (load)="onFrameLoad()"
      ></iframe>
    }
  `,
})
export class IframePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly zone = inject(NgZone);
  private readonly pageMeta = inject(PageMetaService);
  private readonly injector = inject(Injector);
  private readonly origin = window.location.origin;
  private readonly appSegments = appRouteSegments(this.router.config);

  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  private readonly routeData = toSignal(this.route.data, {requireSync: true});
  private readonly requestedPath = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('path'))),
    {requireSync: true}
  );
  private readonly requestedFragment = toSignal(this.route.fragment, {requireSync: true});

  /** Proxied iframe URL: a valid `?path=` wins over the route's configured default. */
  private readonly target = computed(() => {
    const path = toJoomlaPath(this.requestedPath(), this.origin)
      ?? toJoomlaPath(this.routeData()['joomlaPath'], this.origin);
    return path ? joomlaFrameSrc(path, this.origin, toJoomlaFragment(this.requestedFragment())) : null;
  });

  private readonly routeTitle: string = this.routeData()['title'] ?? 'Embedded page';

  /** Title of the iframe for assistive technology: the route's, or the title of a `?path=` page once it has loaded. */
  protected readonly frameTitle = signal(this.routeTitle);

  // The `src` attribute is bound once. Changing it later would push an entry onto the joint session
  // history (back would then step through the iframe before the Angular URL), so later changes go
  // through location.replace() below instead.
  protected readonly initialSrc = this.target()
    ? this.sanitizer.bypassSecurityTrustResourceUrl(this.target() as string)
    : null;

  /**
   * Height of the framed page, so the iframe never scrolls and the window is the only scroll bar; null until the
   * first page has loaded (uk-height-viewport's min-height keeps the iframe a screen tall meanwhile).
   */
  protected readonly frameHeight = signal<number | null>(null);

  private loaded = this.target();
  private firstLoad = true;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    effect(() => {
      const target = this.target();
      const frameWindow = this.frame()?.nativeElement.contentWindow;
      if (!target || !frameWindow || target === this.loaded) {
        return;
      }
      const sameDocument = withoutHash(target) === withoutHash(this.loaded);
      this.loaded = target;
      if (sameDocument) {
        // Only the anchor changed: the page does not reload, and the iframe does not scroll, so move the window.
        const frameDocument = this.frame()?.nativeElement.contentDocument;
        const anchor = toJoomlaFragment(this.requestedFragment());
        if (frameDocument && anchor) {
          this.scrollToAnchor(frameDocument, anchor);
        }
        return;
      }
      frameWindow.location.replace(target);
    });
    // The header settles after the first page may have loaded (fonts, the menu wrapping), and it changes height
    // at the drawer breakpoint, so the visible height is worked out again whenever it does.
    const header = document.querySelector('.sc-top-menu');
    const headerObserver = header && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => this.onWindowResize())
      : null;
    if (header) {
      headerObserver?.observe(header);
    }
    inject(DestroyRef).onDestroy(() => {
      this.resizeObserver?.disconnect();
      headerObserver?.disconnect();
    });
  }

  protected onWindowResize(): void {
    const frameDocument = this.frame()?.nativeElement.contentDocument;
    if (frameDocument) {
      this.setVisibleHeight(frameDocument);
    }
  }

  /** Every page loaded in the iframe is a new document, so this runs once per page. */
  protected onFrameLoad(): void {
    const frameDocument = this.frame()?.nativeElement.contentDocument;
    if (!frameDocument) {
      return;
    }
    this.syncTitle(frameDocument);
    this.rewriteAppLinks(frameDocument);
    this.fitToPage(frameDocument);
    // Capture phase: runs before the page's own handlers and before the browser follows the link.
    frameDocument.addEventListener('click', this.onLinkClick, true);
    // Bubble phase, after the page's own handlers (UIkit toggles, switchers and accordions use anchors too).
    frameDocument.addEventListener('click', this.onAnchorClick);

    // Once the iframe has its new height, the window can reach the anchor; a page swapped in later
    // (a News article opened in place) starts at its top, as a new page would.
    const anchor = toJoomlaFragment(this.requestedFragment());
    const firstLoad = this.firstLoad;
    this.firstLoad = false;
    afterNextRender(() => {
      if (anchor) {
        this.scrollToAnchor(frameDocument, anchor);
      } else if (!firstLoad) {
        window.scrollTo({top: 0});
      }
    }, {injector: this.injector});
  }

  /**
   * Makes the iframe as tall as its page, now and whenever the page changes height (late images and fonts,
   * accordions), so the page scrolls with the window instead of inside the iframe.
   */
  private fitToPage(frameDocument: Document): void {
    const root = frameDocument.documentElement;
    const frameWindow = frameDocument.defaultView;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    const style = frameDocument.createElement('style');
    style.textContent = FRAME_STYLE;
    frameDocument.head.append(style);
    this.setVisibleHeight(frameDocument);
    // No scroll bar inside the iframe while its height catches up with the page.
    root.style.overflow = 'hidden';

    const measure = () => this.frameHeight.set(Math.ceil(root.getBoundingClientRect().height));
    measure();
    // The observer of the iframe's own window: the page is another realm.
    const Observer = (frameWindow as (Window & typeof globalThis) | null)?.ResizeObserver;
    if (Observer) {
      this.resizeObserver = new Observer(measure);
      this.resizeObserver.observe(root);
    }
  }

  /** The window's height below the sticky header: what a full-height section of the framed page should fill. */
  private setVisibleHeight(frameDocument: Document): void {
    const visible = Math.max(window.innerHeight - headerHeight(), 0);
    frameDocument.documentElement.style.setProperty('--sc-visible-height', `${visible}px`);
  }

  /**
   * Scrolls the window, not the iframe, so the anchor's element sits just below the sticky header; false when the
   * page has no element for the anchor.
   */
  private scrollToAnchor(frameDocument: Document, anchor: string): boolean {
    const frame = this.frame()?.nativeElement;
    const element = frameDocument.getElementById(anchor) ?? frameDocument.getElementsByName(anchor)[0];
    if (!frame || !element) {
      return false;
    }
    const top = frame.getBoundingClientRect().top + element.getBoundingClientRect().top + window.scrollY - headerHeight();
    window.scrollTo({top: Math.max(top, 0)});
    return true;
  }

  /**
   * A `?path=` page (e.g. a News article opened in place) is not the page the route's title names, so the
   * iframe and the browser tab take the title of the loaded page instead. The route's own page keeps the
   * route's title, which PageTitleStrategy has already applied, and the next navigation resets the tab title.
   */
  private syncTitle(frameDocument: Document): void {
    const pageTitle = frameDocument.title.trim();
    const showsOtherPage = toJoomlaPath(this.requestedPath(), this.origin) !== null;
    if (showsOtherPage && pageTitle) {
      this.frameTitle.set(pageTitle);
      this.pageMeta.set(pageTitle);
    } else {
      this.frameTitle.set(this.routeTitle);
    }
  }

  /**
   * Gives every link that leads back into the app the app's own address, e.g. `/how-to-start.html#a` or
   * `https://<joomla host>//?option=com_content&view=article&id=25#a` become `/how-to-start#a`. Hovering such a
   * link (status bar), copying its address or opening it in a new tab then never shows a Joomla address.
   */
  private rewriteAppLinks(frameDocument: Document): void {
    for (const link of Array.from(frameDocument.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
      if (link.target && link.target !== '_self') {
        continue;
      }
      const target = this.resolveLink(link);
      if (target?.kind === 'app' && link.getAttribute('href') !== target.url) {
        link.setAttribute('href', target.url);
      }
    }
  }

  private readonly onLinkClick = (event: MouseEvent): void => {
    // Modified and middle clicks are the browser's own business (new tab, download, ...).
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    // The iframe is another realm, so `instanceof Element` would be false: use the members directly.
    const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link || (link.target && link.target !== '_self')) {
      return;
    }

    const target = this.resolveLink(link);
    switch (target?.kind) {
      case 'outside':
        this.openOutside(link);
        break;
      case 'blocked':
        event.preventDefault();
        break;
      case 'app': {
        const url = target.url;
        event.preventDefault();
        // Handlers of the iframe run outside Angular's zone.
        this.zone.run(() => this.router.navigateByUrl(url));
        break;
      }
      case 'joomla':
        // Any other page of the Joomla site: the real, full site in a new tab.
        link.href = joomlaSiteUrl(target.path, target.fragment);
        this.openOutside(link);
        break;
    }
  };

  /**
   * An anchor of the same page that nothing else has handled: the iframe does not scroll, so the window moves.
   * uk-scroll links (smooth scrolling) count too, since UIkit can only scroll inside the iframe.
   */
  private readonly onAnchorClick = (event: MouseEvent): void => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const link = (event.target as Element | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
    const anchor = link ? toJoomlaFragment(link.getAttribute('href')) : null;
    if (!link || !anchor || (event.defaultPrevented && !link.hasAttribute('uk-scroll'))) {
      return;
    }
    // An anchor with no element (a tab's name, say) is left to the page and the browser.
    if (this.scrollToAnchor(link.ownerDocument, anchor)) {
      event.preventDefault();
    }
  };

  /** Where a link leads, or `null` for links the browser should handle on its own (anchors, mailto, ...). */
  private resolveLink(link: HTMLAnchorElement): LinkTarget | null {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) {
      return null;
    }

    let url: URL;
    try {
      url = new URL(link.href);
    } catch {
      return null;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    const ownSite = url.origin === this.origin || url.origin === JOOMLA_SITE_ORIGIN;
    if (!ownSite || FILE_LINK.test(url.pathname)) {
      return {kind: 'outside'};
    }

    // Joomla emits links like https://innovation.openaire.eu//?option=... (note the double slash).
    const path = toJoomlaPath(url.pathname.replace(/\/{2,}/g, '/') + url.search, this.origin);
    if (!path) {
      return {kind: 'blocked'};
    }

    // An unusable anchor only loses the scroll position, not the navigation.
    const fragment = toJoomlaFragment(url.hash) ?? undefined;
    const suffix = fragment ? `#${fragment}` : '';
    const menuRoute = routeForJoomlaPath(path);

    if (menuRoute) {
      return {kind: 'app', url: `/${menuRoute}${suffix}`};
    }
    if (isAppPath(path, this.appSegments)) {
      return {kind: 'app', url: path + suffix};
    }
    if (this.routeData()['openJoomlaPagesInPlace'] && isArticlePath(path)) {
      // A deep link into this route: the link gets the app's address (status bar, copy, new tab) and a
      // click changes `?path=`, which the `target` effect loads into the iframe with location.replace().
      // Without a menu item of its own the page would get Joomla's default theme, so it takes this page's.
      const inPlacePath = withItemId(withoutTmpl(path), this.routeData()['itemId']);
      const tree = this.router.createUrlTree([], {relativeTo: this.route, queryParams: {path: inPlacePath}, fragment});
      return {kind: 'app', url: this.router.serializeUrl(tree)};
    }
    return {kind: 'joomla', path, fragment};
  }

  /**
   * Lets the browser follow the link in a new tab. Done on the link itself rather than with
   * window.open(), so there is no popup blocker to run into, and middle-click, "copy link" and the
   * status bar keep working on the same link afterwards.
   */
  private openOutside(link: HTMLAnchorElement): void {
    link.target = '_blank';
    link.rel = 'noopener';
  }
}

/** The URL without its anchor, to tell an anchor change from a new page. */
function withoutHash(url: string | null): string | null {
  return url === null ? null : url.split('#')[0];
}

/**
 * Height of the app's sticky header (ScTopMenuComponent), which covers the top of the window. Read from the page
 * rather than fixed, so it follows the header wherever its size changes.
 */
function headerHeight(): number {
  return document.querySelector('.sc-top-menu')?.getBoundingClientRect().height ?? 0;
}
