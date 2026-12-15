import type React from 'react';

export type ContextMenuInputSource = 'mouse' | 'touch' | 'pen' | 'keyboard';

export interface ContextMenuSwatchOption {
  id: string;
  label: string;
  colour: string;
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface ContextMenuChoiceOption {
  id: string;
  label: string;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export type ContextMenuEntry =
  | {
      type: 'action';
      id: string;
      label: string;
      icon?: React.ReactNode;
      shortcut?: string;
      disabled?: boolean;
      danger?: boolean;
      checked?: boolean;
      role?: 'menuitem' | 'menuitemcheckbox' | 'menuitemradio';
      keepOpen?: boolean;
      onSelect: () => void;
    }
  | {
      type: 'submenu';
      id: string;
      label: string;
      icon?: React.ReactNode;
      disabled?: boolean;
      items: ContextMenuEntry[];
    }
  | {
      type: 'swatch-row';
      id: string;
      label: string;
      options: ContextMenuSwatchOption[];
      keepOpen?: boolean;
    }
  | {
      type: 'choice-row';
      id: string;
      label: string;
      options: ContextMenuChoiceOption[];
      keepOpen?: boolean;
    }
  | {
      type: 'separator';
      id: string;
    };

export interface ContextMenuRequest {
  areaId: string;
  areaTitle: string;
  subtitle?: string;
  x: number;
  y: number;
  source?: ContextMenuInputSource;
  items: ContextMenuEntry[];
}

export type ContextMenuAreaResolver = (
  x: number,
  y: number,
  source: ContextMenuInputSource,
) => ContextMenuRequest | null;
