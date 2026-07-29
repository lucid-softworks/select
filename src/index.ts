import {
  SelectContent,
  SelectLabel,
  SelectOption,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from "./select.js";

export {
  SelectContent,
  SelectLabel,
  SelectOption,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from "./select.js";
export type {
  SelectContentProps,
  SelectLabelProps,
  SelectOpenChangeReason,
  SelectOptionProps,
  SelectRootProps,
  SelectTriggerProps,
  SelectValueProps,
} from "./select.js";

export interface SelectComponents {
  readonly Content: typeof SelectContent;
  readonly Label: typeof SelectLabel;
  readonly Option: typeof SelectOption;
  readonly Root: typeof SelectRoot;
  readonly Trigger: typeof SelectTrigger;
  readonly Value: typeof SelectValue;
}

export const Select: SelectComponents = {
  Content: SelectContent,
  Label: SelectLabel,
  Option: SelectOption,
  Root: SelectRoot,
  Trigger: SelectTrigger,
  Value: SelectValue,
};
