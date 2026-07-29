import {
  ListboxOption,
  ListboxOptions,
  ListboxRoot,
  type ListboxOptionProps,
  type ListboxOptionsProps,
} from "@lucid-softworks/listbox";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
  type ForwardRefExoticComponent,
  type KeyboardEvent,
  type MouseEvent,
  type PropsWithoutRef,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
} from "react";

export type SelectOpenChangeReason =
  | "dismiss"
  | "escape"
  | "option-select"
  | "trigger";

type SelectFocusTarget = "first" | "last" | "selected";

interface OptionRegistration {
  readonly element: HTMLDivElement;
  readonly textValue: string | undefined;
  readonly value: string;
}

interface OptionStore {
  readonly listeners: Set<() => void>;
  readonly records: Map<string, OptionRegistration>;
  version: number;
}

interface SelectRegistry {
  active: boolean;
  readonly contents: Map<string, boolean>;
  labelCount: number;
  lastError: string | undefined;
  readonly triggers: Map<string, boolean>;
  valueCount: number;
  version: number;
}

interface SelectContextValue {
  readonly contentId: string;
  readonly contentReference: React.RefObject<HTMLDivElement | null>;
  readonly focusTargetReference: React.RefObject<SelectFocusTarget | undefined>;
  readonly labelId: string;
  readonly open: boolean;
  readonly selectedValue: string | undefined;
  readonly triggerReference: React.RefObject<HTMLButtonElement | null>;
  readonly valueId: string;
  close(reason: SelectOpenChangeReason, restoreFocus: boolean): void;
  openAndFocus(target: SelectFocusTarget): void;
  optionVersion(): number;
  registerContent(id: string, externallyLabelled: boolean): () => void;
  registerLabel(): () => void;
  registerOption(id: string, option: OptionRegistration): () => void;
  registerTrigger(id: string, externallyLabelled: boolean): () => void;
  registerValue(): () => void;
  selectedLabel(value: string): string;
  subscribeOptions(listener: () => void): () => void;
  toggle(): void;
}

const selectContext = createContext<SelectContextValue | undefined>(undefined);
const selectTriggerContext = createContext(false);

function createRegistry(): SelectRegistry {
  return {
    active: false,
    contents: new Map(),
    labelCount: 0,
    lastError: undefined,
    triggers: new Map(),
    valueCount: 0,
    version: 0,
  };
}

function createOptionStore(): OptionStore {
  return {
    listeners: new Set(),
    records: new Map(),
    version: 0,
  };
}

function validateRegistry(registry: SelectRegistry): void {
  if (!registry.active) {
    return;
  }

  const errors: string[] = [];
  if (registry.triggers.size === 0) {
    errors.push("Select.Trigger is required.");
  } else if (registry.triggers.size > 1) {
    errors.push("Select.Trigger must only be used once.");
  }
  if (registry.contents.size === 0) {
    errors.push("Select.Content is required.");
  } else if (registry.contents.size > 1) {
    errors.push("Select.Content must only be used once.");
  }
  if (registry.labelCount > 1) {
    errors.push("Select.Label must only be used once.");
  }
  if (
    registry.labelCount === 0 &&
    [...registry.triggers.values()].some((labelled) => !labelled)
  ) {
    errors.push("Add Select.Label or give Select.Trigger an accessible name.");
  }
  if (
    registry.labelCount === 0 &&
    [...registry.contents.values()].some((labelled) => !labelled)
  ) {
    errors.push("Add Select.Label or give Select.Content an accessible name.");
  }
  if (registry.valueCount > 1) {
    errors.push("Select.Value must only be used once.");
  }

  const error =
    errors.length === 0
      ? undefined
      : `Invalid Select composition: ${errors.join(" ")}`;
  if (error === registry.lastError) {
    return;
  }

  registry.lastError = error;
  if (error !== undefined) {
    // eslint-disable-next-line no-console -- Invalid composition is a developer-facing error.
    console.error(error);
  }
}

function scheduleValidation(registry: SelectRegistry): void {
  registry.version += 1;
  const version = registry.version;

  queueMicrotask(() => {
    if (registry.version === version) {
      validateRegistry(registry);
    }
  });
}

function notifyOptions(store: OptionStore): void {
  store.version += 1;
  for (const listener of store.listeners) {
    listener();
  }
}

function useSelectContext(name: string): SelectContextValue {
  const context = useContext(selectContext);
  if (!context) {
    throw new Error(`${name} must be used within Select.Root.`);
  }
  return context;
}

function enabledOptions(content: HTMLDivElement): HTMLElement[] {
  return [
    ...content.querySelectorAll<HTMLElement>(
      '[role="option"]:not([aria-disabled="true"])',
    ),
  ];
}

function focusTarget(content: HTMLDivElement, target: SelectFocusTarget): void {
  if (target === "selected") {
    content.focus();
    return;
  }
  const options = enabledOptions(content);
  const option = target === "first" ? options[0] : options.at(-1);
  option?.focus();
}

interface SelectRootBaseProps extends Omit<
  ComponentPropsWithoutRef<"div">,
  "children" | "defaultValue" | "onChange"
> {
  readonly children: ReactNode;
  readonly onOpenChange?: (
    open: boolean,
    reason: SelectOpenChangeReason,
  ) => void;
  readonly onValueChange?: (value: string) => void;
}

type ControlledSelectValueProps = {
  readonly defaultValue?: never;
  readonly value: string;
};

type UncontrolledSelectValueProps = {
  readonly defaultValue?: string;
  readonly value?: never;
};

type ControlledSelectOpenProps = {
  readonly defaultOpen?: never;
  readonly open: boolean;
};

type UncontrolledSelectOpenProps = {
  readonly defaultOpen?: boolean;
  readonly open?: never;
};

export type SelectRootProps = SelectRootBaseProps &
  (ControlledSelectOpenProps | UncontrolledSelectOpenProps) &
  (ControlledSelectValueProps | UncontrolledSelectValueProps);

export const SelectRoot: ForwardRefExoticComponent<
  PropsWithoutRef<SelectRootProps> & RefAttributes<HTMLDivElement>
> = forwardRef<HTMLDivElement, SelectRootProps>(function SelectRoot(
  {
    children,
    defaultOpen = false,
    defaultValue,
    onOpenChange,
    onValueChange,
    open: controlledOpen,
    value: controlledValue,
    ...props
  },
  ref,
): ReactElement {
  const openControlled = controlledOpen !== undefined;
  const valueControlled = controlledValue !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const open = openControlled ? controlledOpen : uncontrolledOpen;
  const selectedValue = valueControlled ? controlledValue : uncontrolledValue;
  const contentId = useId();
  const labelId = useId();
  const valueId = useId();
  const contentReference = useRef<HTMLDivElement>(null);
  const triggerReference = useRef<HTMLButtonElement>(null);
  const focusTargetReference = useRef<SelectFocusTarget | undefined>(undefined);
  const registryReference = useRef<SelectRegistry | undefined>(undefined);
  const optionStoreReference = useRef<OptionStore | undefined>(undefined);
  registryReference.current ??= createRegistry();
  optionStoreReference.current ??= createOptionStore();
  const registry = registryReference.current;
  const optionStore = optionStoreReference.current;

  const requestOpen = useCallback(
    (nextOpen: boolean, reason: SelectOpenChangeReason) => {
      if (nextOpen === open) {
        return;
      }
      if (!openControlled) {
        setUncontrolledOpen(nextOpen);
      }
      onOpenChange?.(nextOpen, reason);
    },
    [onOpenChange, open, openControlled],
  );

  const close = useCallback(
    (reason: SelectOpenChangeReason, restoreFocus: boolean) => {
      requestOpen(false, reason);
      if (restoreFocus) {
        queueMicrotask(() => triggerReference.current?.focus());
      }
    },
    [requestOpen],
  );

  const openAndFocus = useCallback(
    (target: SelectFocusTarget) => {
      focusTargetReference.current = target;
      if (open) {
        const content = contentReference.current;
        if (content) {
          focusTarget(content, target);
        }
      } else {
        requestOpen(true, "trigger");
      }
    },
    [open, requestOpen],
  );

  const toggle = useCallback(() => {
    if (open) {
      close("trigger", false);
    } else {
      openAndFocus("selected");
    }
  }, [close, open, openAndFocus]);

  const handleValueChange = useCallback(
    (nextValue: string) => {
      if (!valueControlled) {
        setUncontrolledValue(nextValue);
      }
      onValueChange?.(nextValue);
    },
    [onValueChange, valueControlled],
  );

  const registerContent = useCallback(
    (id: string, externallyLabelled: boolean) => {
      registry.contents.set(id, externallyLabelled);
      scheduleValidation(registry);
      return () => {
        registry.contents.delete(id);
        scheduleValidation(registry);
      };
    },
    [registry],
  );

  const registerLabel = useCallback(() => {
    registry.labelCount += 1;
    scheduleValidation(registry);
    return () => {
      registry.labelCount -= 1;
      scheduleValidation(registry);
    };
  }, [registry]);

  const registerTrigger = useCallback(
    (id: string, externallyLabelled: boolean) => {
      registry.triggers.set(id, externallyLabelled);
      scheduleValidation(registry);
      return () => {
        registry.triggers.delete(id);
        scheduleValidation(registry);
      };
    },
    [registry],
  );

  const registerValue = useCallback(() => {
    registry.valueCount += 1;
    scheduleValidation(registry);
    return () => {
      registry.valueCount -= 1;
      scheduleValidation(registry);
    };
  }, [registry]);

  const registerOption = useCallback(
    (id: string, option: OptionRegistration) => {
      optionStore.records.set(id, option);
      notifyOptions(optionStore);
      return () => {
        optionStore.records.delete(id);
        notifyOptions(optionStore);
      };
    },
    [optionStore],
  );

  const subscribeOptions = useCallback(
    (listener: () => void) => {
      optionStore.listeners.add(listener);
      return () => {
        optionStore.listeners.delete(listener);
      };
    },
    [optionStore],
  );

  const context = useMemo<SelectContextValue>(
    () => ({
      close,
      contentId,
      contentReference,
      focusTargetReference,
      labelId,
      open,
      openAndFocus,
      optionVersion: () => optionStore.version,
      registerContent,
      registerLabel,
      registerOption,
      registerTrigger,
      registerValue,
      selectedLabel: (value) => {
        const registration = [...optionStore.records.values()].find(
          (option) => option.value === value,
        );
        return (
          registration?.textValue ??
          registration?.element.textContent?.trim() ??
          value
        );
      },
      selectedValue,
      subscribeOptions,
      toggle,
      triggerReference,
      valueId,
    }),
    [
      close,
      contentId,
      labelId,
      open,
      openAndFocus,
      optionStore,
      registerContent,
      registerLabel,
      registerOption,
      registerTrigger,
      registerValue,
      selectedValue,
      subscribeOptions,
      toggle,
      valueId,
    ],
  );

  useEffect(() => {
    registry.active = true;
    scheduleValidation(registry);
    return () => {
      registry.active = false;
      registry.version += 1;
    };
  }, [registry]);

  return (
    <selectContext.Provider value={context}>
      {valueControlled ? (
        <ListboxRoot
          {...props}
          onValueChange={handleValueChange}
          ref={ref}
          value={controlledValue}
        >
          {children}
        </ListboxRoot>
      ) : (
        <ListboxRoot
          {...props}
          {...(defaultValue === undefined ? {} : { defaultValue })}
          onValueChange={handleValueChange}
          ref={ref}
        >
          {children}
        </ListboxRoot>
      )}
    </selectContext.Provider>
  );
});

export interface SelectLabelProps extends Omit<
  ComponentPropsWithoutRef<"span">,
  "id"
> {}

export const SelectLabel: ForwardRefExoticComponent<
  PropsWithoutRef<SelectLabelProps> & RefAttributes<HTMLSpanElement>
> = forwardRef<HTMLSpanElement, SelectLabelProps>(
  function SelectLabel(props, ref): ReactElement {
    const context = useSelectContext("Select.Label");
    const { registerLabel } = context;
    useEffect(() => registerLabel(), [registerLabel]);
    return <span {...props} id={context.labelId} ref={ref} />;
  },
);

export interface SelectTriggerProps extends Omit<
  ComponentPropsWithoutRef<"button">,
  | "aria-controls"
  | "aria-expanded"
  | "aria-haspopup"
  | "id"
  | "popoverTarget"
  | "popoverTargetAction"
  | "type"
> {}

export const SelectTrigger: ForwardRefExoticComponent<
  PropsWithoutRef<SelectTriggerProps> & RefAttributes<HTMLButtonElement>
> = forwardRef<HTMLButtonElement, SelectTriggerProps>(function SelectTrigger(
  {
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    onClick,
    onKeyDown,
    ...props
  },
  ref,
): ReactElement {
  const context = useSelectContext("Select.Trigger");
  const id = useId();
  const externallyLabelled = Boolean(ariaLabel || ariaLabelledBy);
  const { registerTrigger } = context;

  useImperativeHandle(ref, () => context.triggerReference.current!);
  useEffect(
    () => registerTrigger(id, externallyLabelled),
    [externallyLabelled, id, registerTrigger],
  );

  function handleClick(event: MouseEvent<HTMLButtonElement>): void {
    onClick?.(event);
    if (!event.defaultPrevented) {
      context.toggle();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    onKeyDown?.(event);
    if (event.defaultPrevented) {
      return;
    }
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      context.openAndFocus(
        event.key === "ArrowDown"
          ? "first"
          : event.key === "ArrowUp"
            ? "last"
            : "selected",
      );
    }
  }

  return (
    <selectTriggerContext.Provider value>
      <button
        {...props}
        aria-controls={context.contentId}
        aria-expanded={context.open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-labelledby={
          ariaLabel === undefined
            ? (ariaLabelledBy ?? `${context.labelId} ${context.valueId}`)
            : ariaLabelledBy
        }
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        ref={context.triggerReference}
        type="button"
      />
    </selectTriggerContext.Provider>
  );
});

export interface SelectValueProps extends Omit<
  ComponentPropsWithoutRef<"span">,
  "children" | "id"
> {
  readonly placeholder?: ReactNode;
}

export const SelectValue: ForwardRefExoticComponent<
  PropsWithoutRef<SelectValueProps> & RefAttributes<HTMLSpanElement>
> = forwardRef<HTMLSpanElement, SelectValueProps>(function SelectValue(
  { placeholder, ...props },
  ref,
): ReactElement {
  const context = useSelectContext("Select.Value");
  if (!useContext(selectTriggerContext)) {
    throw new Error("Select.Value must be used within Select.Trigger.");
  }
  const { optionVersion, registerValue, subscribeOptions } = context;
  useSyncExternalStore(subscribeOptions, optionVersion, optionVersion);
  useEffect(() => registerValue(), [registerValue]);

  return (
    <span {...props} id={context.valueId} ref={ref}>
      {context.selectedValue === undefined
        ? placeholder
        : context.selectedLabel(context.selectedValue)}
    </span>
  );
});

export interface SelectContentProps extends Omit<
  ListboxOptionsProps,
  "hidden" | "id" | "popover"
> {}

export const SelectContent: ForwardRefExoticComponent<
  PropsWithoutRef<SelectContentProps> & RefAttributes<HTMLDivElement>
> = forwardRef<HTMLDivElement, SelectContentProps>(function SelectContent(
  {
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    onKeyDown,
    onToggle,
    ...props
  },
  ref,
): ReactElement {
  const context = useSelectContext("Select.Content");
  const id = useId();
  const nativeOpenReference = useRef(false);
  const externallyLabelled = Boolean(ariaLabel || ariaLabelledBy);
  const { registerContent } = context;

  useImperativeHandle(ref, () => context.contentReference.current!);
  useEffect(
    () => registerContent(id, externallyLabelled),
    [externallyLabelled, id, registerContent],
  );

  useEffect(() => {
    const content = context.contentReference.current!;
    if (context.open && !nativeOpenReference.current) {
      content.showPopover();
      nativeOpenReference.current = true;
    } else if (!context.open && nativeOpenReference.current) {
      nativeOpenReference.current = false;
      content.hidePopover();
    }

    if (context.open && context.focusTargetReference.current) {
      focusTarget(content, context.focusTargetReference.current);
      context.focusTargetReference.current = undefined;
    }
  }, [context]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    onKeyDown?.(event);
    if (event.defaultPrevented) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      context.close("escape", true);
    } else if (event.key === "Tab") {
      context.close("dismiss", false);
    }
  }

  return (
    <ListboxOptions
      {...props}
      aria-label={ariaLabel}
      aria-labelledby={
        ariaLabel === undefined
          ? (ariaLabelledBy ?? context.labelId)
          : ariaLabelledBy
      }
      hidden={!context.open}
      id={context.contentId}
      onKeyDown={handleKeyDown}
      onToggle={(event) => {
        onToggle?.(event);
        const toggleEvent = event.nativeEvent as ToggleEvent;
        if (toggleEvent.newState === "closed" && nativeOpenReference.current) {
          nativeOpenReference.current = false;
          context.close("dismiss", false);
        }
      }}
      popover="auto"
      ref={context.contentReference}
    />
  );
});

export interface SelectOptionProps extends ListboxOptionProps {}

export const SelectOption: ForwardRefExoticComponent<
  PropsWithoutRef<SelectOptionProps> & RefAttributes<HTMLDivElement>
> = forwardRef<HTMLDivElement, SelectOptionProps>(function SelectOption(
  { disabled = false, onClick, onKeyDown, textValue, value, ...props },
  ref,
): ReactElement {
  const context = useSelectContext("Select.Option");
  const id = useId();
  const optionReference = useRef<HTMLDivElement>(null);
  const { close, registerOption } = context;

  useImperativeHandle(ref, () => optionReference.current!);
  useEffect(() => {
    const element = optionReference.current!;
    return registerOption(id, { element, textValue, value });
  }, [id, registerOption, textValue, value]);

  function closeAfterSelection(): void {
    queueMicrotask(() => close("option-select", true));
  }

  function handleClick(event: MouseEvent<HTMLDivElement>): void {
    onClick?.(event);
    if (!event.defaultPrevented && !disabled) {
      closeAfterSelection();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    onKeyDown?.(event);
    if (
      !event.defaultPrevented &&
      !disabled &&
      (event.key === " " || event.key === "Enter")
    ) {
      closeAfterSelection();
    }
  }

  return (
    <ListboxOption
      {...props}
      disabled={disabled}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      ref={optionReference}
      {...(textValue === undefined ? {} : { textValue })}
      value={value}
    />
  );
});
