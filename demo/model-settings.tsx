import type { ModelPoint } from "../src/model-laptop.js";

export const zoomViews = {
  display: { label: "Display", target: undefined, offset: undefined },
  keyboard: { label: "Keyboard", target: [0, 0.011, -0.059], offset: [0.025, 0.22, 0.17] },
  front: { label: "Front groove", target: [0, 0.01, 0.123], offset: [0.02, 0.072, 0.185] },
} satisfies Record<string, { label: string; target?: ModelPoint; offset?: ModelPoint }>;

export type ZoomView = keyof typeof zoomViews;

const lightAxes = [
  { index: 0, label: "Left / right", min: -4, max: 4 },
  { index: 1, label: "Height", min: 0.2, max: 5 },
  { index: 2, label: "Back / front", min: -4, max: 4 },
] as const;

interface ModelSettingsProps {
  zoomView: ZoomView;
  lightPosition: ModelPoint;
  lightEnabled: boolean;
  interactiveScreen: boolean;
  onInteractiveScreenChange: (enabled: boolean) => void;
  onZoomViewChange: (view: ZoomView) => void;
  onLightPositionChange: (point: ModelPoint) => void;
  onReset: () => void;
}

export function ModelSettings({
  zoomView, lightPosition, lightEnabled, interactiveScreen, onInteractiveScreenChange,
  onZoomViewChange, onLightPositionChange, onReset,
}: ModelSettingsProps) {
  return (
    <details className="demo-settings">
      <summary>Settings</summary>
      <div className="demo-settings-panel">
        <label className="demo-settings-focus">
          Zoom target
          <select value={zoomView} onChange={(event) => onZoomViewChange(event.target.value as ZoomView)}>
            {Object.entries(zoomViews).map(([value, view]) => (
              <option key={value} value={value}>{view.label}</option>
            ))}
          </select>
        </label>
        <label className="demo-settings-focus">
          Interactive display
          <input
            type="checkbox"
            checked={interactiveScreen}
            onChange={(event) => onInteractiveScreenChange(event.currentTarget.checked)}
          />
        </label>
        {lightEnabled && (
          <fieldset>
            <legend>Light position</legend>
            {lightAxes.map(({ index, label, min, max }) => (
              <label className="demo-settings-axis" key={index}>
                <span>{label}</span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={0.1}
                  value={lightPosition[index]}
                  onChange={(event) => {
                    const position: [number, number, number] = [...lightPosition];
                    position[index] = event.currentTarget.valueAsNumber;
                    onLightPositionChange(position);
                  }}
                />
                <span aria-hidden="true">{lightPosition[index].toFixed(1)}</span>
              </label>
            ))}
          </fieldset>
        )}
        <button type="button" onClick={onReset}>Reset</button>
      </div>
    </details>
  );
}
