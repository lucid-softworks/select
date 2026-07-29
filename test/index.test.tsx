import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createRef, useState, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  Select,
  SelectContent,
  SelectLabel,
  SelectOption,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  type SelectOpenChangeReason,
} from "../src/index.js";

function createToggleEvent(
  newState: "closed" | "open",
  oldState: "closed" | "open",
): Event {
  const event = new Event("toggle");
  Object.defineProperties(event, {
    newState: { value: newState },
    oldState: { value: oldState },
  });
  return event;
}

function installPopoverMock(): void {
  HTMLElement.prototype.showPopover = vi.fn<(this: HTMLElement) => void>(
    function (this: HTMLElement) {
      this.removeAttribute("popover");
      this.dispatchEvent(createToggleEvent("open", "closed"));
    },
  );
  HTMLElement.prototype.hidePopover = vi.fn<(this: HTMLElement) => void>(
    function (this: HTMLElement) {
      this.setAttribute("popover", "auto");
      this.dispatchEvent(createToggleEvent("closed", "open"));
    },
  );
}

function Example({
  onOpenChange,
  onValueChange,
}: {
  readonly onOpenChange?: (
    open: boolean,
    reason: SelectOpenChangeReason,
  ) => void;
  readonly onValueChange?: (value: string) => void;
}): ReactElement {
  return (
    <Select.Root
      defaultValue="review"
      {...(onOpenChange ? { onOpenChange } : {})}
      {...(onValueChange ? { onValueChange } : {})}
    >
      <Select.Label>Status</Select.Label>
      <Select.Trigger>
        <Select.Value placeholder="Choose a status" />
      </Select.Trigger>
      <Select.Content>
        <Select.Option value="draft">Draft</Select.Option>
        <Select.Option value="review">In review</Select.Option>
        <Select.Option disabled value="blocked">
          Blocked
        </Select.Option>
        <Select.Option value="published">Published</Select.Option>
      </Select.Content>
    </Select.Root>
  );
}

function ControlledExample(): ReactElement {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("review");
  return (
    <SelectRoot
      onOpenChange={setOpen}
      onValueChange={setValue}
      open={open}
      value={value}
    >
      <SelectLabel>Controlled status</SelectLabel>
      <SelectTrigger>Open controlled select</SelectTrigger>
      <SelectContent>
        <SelectOption
          onClick={(event) => {
            event.preventDefault();
          }}
          value="draft"
        >
          Keep open
        </SelectOption>
        <SelectOption value="published">Publish</SelectOption>
      </SelectContent>
    </SelectRoot>
  );
}

async function flushValidation(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Select", () => {
  beforeEach(installPopoverMock);

  it("opens, displays the value, selects, closes, and restores focus", async () => {
    const onValueChange = vi.fn<(value: string) => void>();
    const onOpenChange =
      vi.fn<(open: boolean, reason: SelectOpenChangeReason) => void>();
    render(
      <Example onOpenChange={onOpenChange} onValueChange={onValueChange} />,
    );
    await flushValidation();

    const trigger = screen.getByRole("button", {
      name: "Status In review",
    });
    expect(trigger.textContent).toBe("In review");
    fireEvent.click(trigger);

    const listbox = await screen.findByRole("listbox", { name: "Status" });
    const published = screen.getByRole("option", { name: "Published" });
    expect(document.activeElement).toBe(
      screen.getByRole("option", { name: "In review" }),
    );
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(document.activeElement).toBe(published);
    fireEvent.keyDown(published, { key: " " });

    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onValueChange).toHaveBeenLastCalledWith("published");
    expect(onOpenChange).toHaveBeenLastCalledWith(false, "option-select");
    expect(trigger.textContent).toBe("Published");
    expect(listbox.hidden).toBe(true);
  });

  it("supports trigger keys and explicit close reasons", async () => {
    const onOpenChange =
      vi.fn<(open: boolean, reason: SelectOpenChangeReason) => void>();
    render(<Example onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole("button");

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(document.activeElement).toBe(
      await screen.findByRole("option", { name: "Draft" }),
    );
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    expect(document.activeElement).toBe(
      screen.getByRole("option", { name: "Published" }),
    );
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(onOpenChange).toHaveBeenLastCalledWith(false, "escape");
    fireEvent.keyDown(trigger, { key: "Escape" });

    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(document.activeElement).toBe(
      await screen.findByRole("option", { name: "In review" }),
    );
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    expect(onOpenChange).toHaveBeenLastCalledWith(false, "dismiss");

    fireEvent.keyDown(trigger, { key: " " });
    await screen.findByRole("listbox");
    fireEvent.click(trigger);
    expect(onOpenChange).toHaveBeenLastCalledWith(false, "trigger");
  });

  it("synchronizes native light dismissal and consumer toggle events", async () => {
    const onOpenChange =
      vi.fn<(open: boolean, reason: SelectOpenChangeReason) => void>();
    const onToggle =
      vi.fn<(event: React.ToggleEvent<HTMLDivElement>) => void>();
    render(
      <SelectRoot defaultOpen defaultValue="one" onOpenChange={onOpenChange}>
        <SelectLabel>Choice</SelectLabel>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent onToggle={onToggle}>
          <SelectOption value="one">One</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    const listbox = await screen.findByRole("listbox");
    fireEvent(listbox, createToggleEvent("closed", "open"));
    expect(onToggle).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenLastCalledWith(false, "dismiss");
  });

  it("supports controlled state and prevented option selection", async () => {
    render(<ControlledExample />);
    const trigger = screen.getByRole("button", {
      name: "Controlled status",
    });
    fireEvent.click(trigger);
    const keepOpen = await screen.findByRole("option", { name: "Keep open" });
    fireEvent.click(keepOpen);
    expect(screen.getByRole("listbox")).toBeDefined();

    fireEvent.click(screen.getByRole("option", { name: "Publish" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(
      screen.getByRole("button", { name: "Controlled status" }),
    ).toBeDefined();
  });

  it("honors prevented trigger, content, and option keyboard events", async () => {
    const triggerClick = vi.fn<(event: React.MouseEvent) => void>((event) =>
      event.preventDefault(),
    );
    const triggerKeyDown = vi.fn<(event: React.KeyboardEvent) => void>(
      (event) => event.preventDefault(),
    );
    const contentKeyDown = vi.fn<(event: React.KeyboardEvent) => void>(
      (event) => event.preventDefault(),
    );
    render(
      <SelectRoot defaultValue="one">
        <SelectLabel>Overrides</SelectLabel>
        <SelectTrigger onClick={triggerClick} onKeyDown={triggerKeyDown}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent onKeyDown={contentKeyDown}>
          <SelectOption
            onKeyDown={(event) => event.preventDefault()}
            value="one"
          >
            One
          </SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    const trigger = screen.getByRole("button");
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(triggerClick).toHaveBeenCalledOnce();
    expect(triggerKeyDown).toHaveBeenCalledOnce();

    render(
      <SelectRoot defaultOpen defaultValue="one">
        <SelectLabel>Content override</SelectLabel>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent onKeyDown={contentKeyDown}>
          <SelectOption value="one">One</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    const option = await screen.findByRole("option", { name: "One" });
    fireEvent.keyDown(option, { key: "Escape" });
    expect(screen.getByRole("listbox")).toBeDefined();
  });

  it("renders a placeholder and ignores disabled options", async () => {
    const onValueChange = vi.fn<(value: string) => void>();
    render(
      <SelectRoot onValueChange={onValueChange}>
        <SelectLabel>Destination</SelectLabel>
        <SelectTrigger>
          <SelectValue placeholder="Choose one" />
        </SelectTrigger>
        <SelectContent>
          <SelectOption disabled value="unavailable">
            Unavailable
          </SelectOption>
          <SelectOption value="ready">Ready</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    const trigger = screen.getByRole("button", {
      name: "Destination Choose one",
    });
    expect(trigger.textContent).toBe("Choose one");
    fireEvent.click(trigger);
    const disabled = await screen.findByRole("option", {
      name: "Unavailable",
    });
    fireEvent.click(disabled);
    fireEvent.keyDown(disabled, { key: "x" });
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeDefined();

    fireEvent.click(screen.getByRole("option", { name: "Ready" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(onValueChange).toHaveBeenCalledWith("ready");
    expect(trigger.textContent).toBe("Ready");
  });

  it("ignores a repeated controlled close request", async () => {
    const onOpenChange =
      vi.fn<(open: boolean, reason: SelectOpenChangeReason) => void>();
    render(
      <SelectRoot
        onOpenChange={onOpenChange}
        onValueChange={() => undefined}
        open={false}
        value="one"
      >
        <SelectLabel>Closed choice</SelectLabel>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectOption value="one">One</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    fireEvent.keyDown(screen.getByRole("option", { hidden: true }), {
      key: "Enter",
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("forwards refs, standard props, and supports explicit names", async () => {
    const rootReference = createRef<HTMLDivElement>();
    const labelReference = createRef<HTMLSpanElement>();
    const triggerReference = createRef<HTMLButtonElement>();
    const valueReference = createRef<HTMLSpanElement>();
    const contentReference = createRef<HTMLDivElement>();
    const optionReference = createRef<HTMLDivElement>();
    render(
      <SelectRoot className="root" defaultValue="one" ref={rootReference}>
        <SelectLabel className="label" ref={labelReference}>
          Explicit
        </SelectLabel>
        <SelectTrigger
          aria-label="Explicit trigger"
          className="trigger"
          ref={triggerReference}
        >
          <SelectValue className="value" ref={valueReference} />
        </SelectTrigger>
        <SelectContent
          aria-label="Explicit content"
          className="content"
          ref={contentReference}
        >
          <SelectOption
            className="option"
            ref={optionReference}
            textValue="First"
            value="one"
          >
            <strong>One</strong>
          </SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    expect(rootReference.current?.className).toBe("root");
    expect(labelReference.current?.className).toBe("label");
    expect(triggerReference.current?.className).toBe("trigger");
    expect(valueReference.current?.className).toBe("value");
    expect(contentReference.current?.className).toBe("content");
    expect(optionReference.current?.className).toBe("option");
    expect(valueReference.current?.textContent).toBe("First");

    fireEvent.click(triggerReference.current!);
    expect(
      await screen.findByRole("listbox", { name: "Explicit content" }),
    ).toBeDefined();
  });

  it("exposes compound and individual components", () => {
    expect(Select.Root).toBe(SelectRoot);
    expect(Select.Label).toBe(SelectLabel);
    expect(Select.Trigger).toBe(SelectTrigger);
    expect(Select.Value).toBe(SelectValue);
    expect(Select.Content).toBe(SelectContent);
    expect(Select.Option).toBe(SelectOption);
  });

  it("reports invalid composition and recovers when corrected", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const view = render(
      <SelectRoot defaultOpen defaultValue="missing">
        <SelectTrigger>
          <SelectValue />
          <SelectValue />
        </SelectTrigger>
      </SelectRoot>,
    );
    fireEvent.keyDown(screen.getByRole("button"), { key: "ArrowDown" });
    await flushValidation();
    expect(error).toHaveBeenCalledWith(
      "Invalid Select composition: Select.Content is required. Add Select.Label or give Select.Trigger an accessible name. Select.Value must only be used once.",
    );

    view.rerender(
      <SelectRoot defaultValue="one">
        <SelectLabel>Valid</SelectLabel>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectOption value="one">One</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    await flushValidation();

    view.rerender(
      <SelectRoot defaultValue="one">
        <SelectLabel>First</SelectLabel>
        <SelectLabel>Second</SelectLabel>
        <SelectTrigger aria-label="First trigger">First trigger</SelectTrigger>
        <SelectTrigger aria-label="Second trigger">
          Second trigger
        </SelectTrigger>
        <SelectContent aria-label="First content">
          <SelectOption value="one">One</SelectOption>
        </SelectContent>
        <SelectContent aria-label="Second content">
          <SelectOption value="two">Two</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    await flushValidation();
    expect(error).toHaveBeenCalledWith(
      "Invalid Select composition: Select.Trigger must only be used once. Select.Content must only be used once. Select.Label must only be used once.",
    );

    view.rerender(
      <SelectRoot defaultValue="one">
        <SelectLabel>Missing trigger</SelectLabel>
        <SelectContent>
          <SelectOption value="one">One</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    await flushValidation();
    expect(error).toHaveBeenCalledWith(
      "Invalid Select composition: Select.Trigger is required.",
    );
  });

  it("reports missing accessible names", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <SelectRoot defaultValue="one">
        <SelectTrigger>Open</SelectTrigger>
        <SelectContent>
          <SelectOption value="one">One</SelectOption>
        </SelectContent>
      </SelectRoot>,
    );
    await flushValidation();
    expect(error).toHaveBeenCalledWith(
      "Invalid Select composition: Add Select.Label or give Select.Trigger an accessible name. Add Select.Label or give Select.Content an accessible name.",
    );
  });

  it("requires parts to be used in their intended context", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<SelectLabel>Outside</SelectLabel>)).toThrow(
      "Select.Label must be used within Select.Root.",
    );
    expect(() =>
      render(
        <SelectRoot>
          <SelectValue />
        </SelectRoot>,
      ),
    ).toThrow("Select.Value must be used within Select.Trigger.");
    expect(() => render(<SelectOption value="one">One</SelectOption>)).toThrow(
      "Select.Option must be used within Select.Root.",
    );
  });
});
