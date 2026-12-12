import { useState } from "react";
import { LaptopScroll } from "../src/index.js";
import "../src/styles.css";

const modes = ["Composition", "Palette"] as const;
type Mode = (typeof modes)[number];

export default function CssDemo() {
  const [mode, setMode] = useState<Mode>("Composition");

  const controls = (label: string) => (
    <div className="demo-controls" role="group" aria-label={label}>
      {modes.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={mode === option}
          onClick={() => setMode(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <header className="demo-header">Motion Mac</header>
      <LaptopScroll
        title={
          <>
            <span className="demo-title">A screen that opens as you scroll.</span>
            <span className="demo-hint">Scroll to open, then zoom ↓</span>
          </>
        }
        screen={
          <section className="demo-screen" aria-label="Example workspace">
            <div className="demo-screen-controls">{controls("Screen controls")}</div>
            {mode === "Composition" ? (
              <div className="demo-composition" aria-hidden="true">
                <i /><i /><i />
              </div>
            ) : (
              <ul className="demo-palette" aria-label="Composition palette">
                <li>Jade</li>
                <li>Mint</li>
                <li>Slate</li>
              </ul>
            )}
          </section>
        }
      />
      <footer className="demo-header">Motion Mac · React component demo</footer>
    </div>
  );
}
