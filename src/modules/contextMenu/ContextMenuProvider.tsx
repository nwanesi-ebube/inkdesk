import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ContextMenu } from './ContextMenu';
import type {
  ContextMenuAreaResolver,
  ContextMenuInputSource,
  ContextMenuRequest,
} from './types';

interface ContextMenuContextValue {
  activeMenu: ContextMenuRequest | null;
  openMenu: (req: ContextMenuRequest) => void;
  closeMenu: () => void;
  registerArea: (areaId: string, resolver: ContextMenuAreaResolver) => () => void;
  openRegisteredArea: (
    areaId: string,
    x: number,
    y: number,
    source?: ContextMenuInputSource,
  ) => boolean;
}

const ContextMenuContext = createContext<ContextMenuContextValue | null>(null);

export const KEYBOARD_CONTEXT_MENU_EVENT = 'inkdesk:keyboard-context-menu';

export interface KeyboardContextMenuDetail {
  handled: boolean;
}

/**
 * Returns true if the target is a standard single-line/plain text field or rename input
 * where Inkdesk must preserve the normal native browser context menu.
 */
export function isNativeEditableContextTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.closest?.('[data-allow-native-contextmenu="true"]')) return true;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    const inputType = tag === 'INPUT' ? (el as HTMLInputElement).type : '';
    if (
      tag === 'INPUT' &&
      (inputType === 'button' ||
        inputType === 'checkbox' ||
        inputType === 'radio' ||
        inputType === 'range' ||
        inputType === 'color')
    ) {
      return false;
    }
    return true;
  }
  return false;
}

export function isSecondaryOrBarrelPointerDown(
  e: Pick<PointerEvent | React.PointerEvent, 'button' | 'buttons' | 'pointerType'>,
): boolean {
  return e.button === 2 || (e.buttons & 2) !== 0;
}

export const ContextMenuProvider: React.FC<{
  children: React.ReactNode;
  toolKey?: string;
  defaultAreaId?: string;
}> = ({ children, toolKey, defaultAreaId = 'writing-panel' }) => {
  const [activeMenu, setActiveMenu] = useState<ContextMenuRequest | null>(null);
  const registryRef = useRef<Map<string, ContextMenuAreaResolver>>(new Map());
  const restoreFocusElRef = useRef<HTMLElement | null>(null);

  const closeMenu = useCallback(() => {
    setActiveMenu((prev) => {
      if (!prev) return null;
      const toFocus = restoreFocusElRef.current;
      restoreFocusElRef.current = null;
      if (toFocus && typeof toFocus.focus === 'function' && document.contains(toFocus)) {
        window.requestAnimationFrame(() => {
          try {
            toFocus.focus({ preventScroll: true });
          } catch {
            // ignore
          }
        });
      }
      return null;
    });
  }, []);

  const openMenu = useCallback((req: ContextMenuRequest) => {
    if (!req.items || req.items.length === 0) return;
    if (!restoreFocusElRef.current && document.activeElement instanceof HTMLElement) {
      restoreFocusElRef.current = document.activeElement;
    }
    setActiveMenu(req);
  }, []);

  const registerArea = useCallback(
    (areaId: string, resolver: ContextMenuAreaResolver) => {
      registryRef.current.set(areaId, resolver);
      return () => {
        if (registryRef.current.get(areaId) === resolver) {
          registryRef.current.delete(areaId);
        }
      };
    },
    [],
  );

  const openRegisteredArea = useCallback(
    (
      areaId: string,
      x: number,
      y: number,
      source: ContextMenuInputSource = 'keyboard',
    ): boolean => {
      const resolver = registryRef.current.get(areaId);
      if (!resolver) return false;
      const req = resolver(x, y, source);
      if (!req) return false;
      openMenu(req);
      return true;
    },
    [openMenu],
  );

  // Rule: Close on tool change
  const prevToolKeyRef = useRef(toolKey);
  useEffect(() => {
    if (prevToolKeyRef.current !== toolKey) {
      prevToolKeyRef.current = toolKey;
      closeMenu();
    }
  }, [closeMenu, toolKey]);

  // Close on window resize / scroll outside the menu
  useEffect(() => {
    if (!activeMenu) return;

    const handleResize = () => closeMenu();
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === 'function' && target.closest('[data-ink-context-menu]')) {
        return;
      }
      closeMenu();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [activeMenu, closeMenu]);

  // Global Shift+F10 and Menu/ContextMenu key support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isShiftF10 = e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'F10';
      const isMenuKey = e.key === 'ContextMenu';
      if (!isShiftF10 && !isMenuKey) return;

      if (isNativeEditableContextTarget(e.target)) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const targetEl =
        (document.activeElement instanceof HTMLElement ? document.activeElement : null) ??
        (e.target instanceof HTMLElement ? e.target : null) ??
        document.body;

      // Let focused component intercept first via bubbling custom event
      const detail: KeyboardContextMenuDetail = { handled: false };
      const customEv = new CustomEvent<KeyboardContextMenuDetail>(KEYBOARD_CONTEXT_MENU_EVENT, {
        bubbles: true,
        cancelable: true,
        detail,
      });
      targetEl.dispatchEvent(customEv);
      if (detail.handled || customEv.defaultPrevented) {
        return;
      }

      // Check data-context-area ancestor or compute coordinates around focused element
      const areaEl = targetEl.closest?.('[data-context-area]') as HTMLElement | null;
      const areaId = areaEl?.dataset.contextArea ?? defaultAreaId;
      let x = Math.round(window.innerWidth / 2);
      let y = Math.round(window.innerHeight / 2);

      if (targetEl && targetEl !== document.body && targetEl !== document.documentElement) {
        const r = targetEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          x = Math.round(r.left + Math.min(r.width * 0.5, 48));
          y = Math.round(r.top + Math.min(r.height * 0.5, 48));
        }
      }

      if (!openRegisteredArea(areaId, x, y, 'keyboard') && areaId !== defaultAreaId) {
        openRegisteredArea(defaultAreaId, x, y, 'keyboard');
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [defaultAreaId, openRegisteredArea]);

  const value = useMemo<ContextMenuContextValue>(
    () => ({
      activeMenu,
      openMenu,
      closeMenu,
      registerArea,
      openRegisteredArea,
    }),
    [activeMenu, closeMenu, openMenu, openRegisteredArea, registerArea],
  );

  return (
    <ContextMenuContext.Provider value={value}>
      {children}
      {activeMenu && <ContextMenu request={activeMenu} onClose={closeMenu} />}
    </ContextMenuContext.Provider>
  );
};

export function useContextMenu(): ContextMenuContextValue {
  const ctx = useContext(ContextMenuContext);
  if (!ctx) {
    return {
      activeMenu: null,
      openMenu: () => undefined,
      closeMenu: () => undefined,
      registerArea: () => () => undefined,
      openRegisteredArea: () => false,
    };
  }
  return ctx;
}
