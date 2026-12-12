const rows = [
  [["esc", 1.5], "☼", "☀", "▦", "⌕", "♩", "☾", "◀◀", "▶Ⅱ", "▶▶", "◖", "◖)", "◖))", ["Touch ID", 1.5]],
  ["`", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "−", "=", ["delete", 1.5]],
  [["tab", 1.5], "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]", "\\"],
  [["caps lock", 1.75], "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", ["return", 1.75]],
  [["shift", 2.25], "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", ["shift", 2.25]],
  ["fn", "⌃", "⌥", ["⌘", 1.25], ["", 5], ["⌘", 1.25], "⌥", ["Arrows", 3]],
] as const;

export function Keyboard() {
  return (
    <div className="mm-keyboard">
      {rows.map((row, rowIndex) => (
        <div className="mm-key-row" key={rowIndex}>
          {row.map((key, keyIndex) => {
            const [label, width] = typeof key === "string" ? [key, 1] : key;
            if (label === "Arrows") {
              return (
                <span className="mm-arrow-keys" key={keyIndex} style={{ flex: width }}>
                  <span className="mm-key">←</span>
                  <span className="mm-arrow-stack">
                    <span className="mm-key">↑</span>
                    <span className="mm-key">↓</span>
                  </span>
                  <span className="mm-key">→</span>
                </span>
              );
            }
            return (
              <span
                className={label === "Touch ID" ? "mm-key mm-touch-id" : "mm-key"}
                key={keyIndex}
                style={{ flex: width }}
              >
                {label === "Touch ID" ? null : label}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
