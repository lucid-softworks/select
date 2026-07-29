import { Select } from "@lucid-softworks/select";
import { useState, type ReactElement } from "react";

const destinations = [
  {
    code: "LIS",
    detail: "2h 45m · direct",
    label: "Lisbon",
    value: "lisbon",
  },
  {
    code: "CPH",
    detail: "1h 50m · direct",
    label: "Copenhagen",
    value: "copenhagen",
  },
  {
    code: "JFK",
    detail: "8h 10m · direct",
    label: "New York",
    value: "new-york",
  },
  {
    code: "NRT",
    detail: "Unavailable today",
    disabled: true,
    label: "Tokyo",
    value: "tokyo",
  },
] as const;

const cabins = [
  { detail: "1 cabin bag", label: "Essential", value: "essential" },
  { detail: "Checked bag + lounge", label: "Studio", value: "studio" },
  { detail: "Flexible + priority", label: "Gallery", value: "gallery" },
] as const;

export function App(): ReactElement {
  const [destination, setDestination] = useState("lisbon");
  const [cabin, setCabin] = useState("studio");
  const selectedDestination = destinations.find(
    (item) => item.value === destination,
  )!;
  const selectedCabin = cabins.find((item) => item.value === cabin)!;

  return (
    <main className="demo-shell">
      <header className="demo-header">
        <span className="eyebrow">Field notes · departure 024</span>
        <h1>Go somewhere worth remembering.</h1>
        <p>
          A composable select built on native popovers and accessible listbox
          navigation.
        </p>
      </header>

      <section className="booking-card">
        <div className="poster">
          <div className="sun" />
          <div className="poster-copy">
            <span>Selected route</span>
            <strong>{selectedDestination.code}</strong>
            <small>London → {selectedDestination.label}</small>
          </div>
          <div className="poster-index">24 / LS</div>
        </div>

        <div className="booking-form">
          <div className="route">
            <span>LHR</span>
            <i aria-hidden="true">→</i>
            <strong>{selectedDestination.code}</strong>
          </div>

          <Select.Root
            className="field"
            onValueChange={setDestination}
            value={destination}
          >
            <Select.Label className="field-label">Destination</Select.Label>
            <Select.Trigger className="select-trigger destination-trigger">
              <Select.Value className="trigger-value" />
              <span aria-hidden="true" className="trigger-icon">
                ↓
              </span>
            </Select.Trigger>
            <Select.Content className="select-content destination-content">
              {destinations.map((item) => (
                <Select.Option
                  className="select-option destination-option"
                  disabled={"disabled" in item && item.disabled}
                  key={item.value}
                  textValue={item.label}
                  value={item.value}
                >
                  <span className="airport-code">{item.code}</span>
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.detail}</small>
                  </span>
                  <span aria-hidden="true" className="option-mark">
                    ✓
                  </span>
                </Select.Option>
              ))}
            </Select.Content>
          </Select.Root>

          <Select.Root className="field" onValueChange={setCabin} value={cabin}>
            <Select.Label className="field-label">Travel class</Select.Label>
            <Select.Trigger className="select-trigger cabin-trigger">
              <Select.Value className="trigger-value" />
              <span aria-hidden="true" className="trigger-meta">
                {selectedCabin.detail}
              </span>
              <span aria-hidden="true" className="trigger-icon">
                ↓
              </span>
            </Select.Trigger>
            <Select.Content className="select-content cabin-content">
              {cabins.map((item, index) => (
                <Select.Option
                  className="select-option cabin-option"
                  key={item.value}
                  textValue={item.label}
                  value={item.value}
                >
                  <span className="option-number">0{index + 1}</span>
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.detail}</small>
                  </span>
                  <span aria-hidden="true" className="option-mark">
                    ✓
                  </span>
                </Select.Option>
              ))}
            </Select.Content>
          </Select.Root>

          <div className="flight-detail">
            <div>
              <span>Departure</span>
              <strong>08:40</strong>
              <small>Friday, 14 August</small>
            </div>
            <div>
              <span>From</span>
              <strong>London</strong>
              <small>Heathrow · T2</small>
            </div>
          </div>

          <button className="continue-button" type="button">
            Continue with {selectedCabin.label}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </section>
    </main>
  );
}
