import { useState } from "react";
import {
  AlertDialog,
  Button,
  Label,
  Modal,
  NumberField,
  Separator,
  Switch,
} from "@heroui/react";
import { useDocumentStore } from "../store/document";
import { useLayersStore } from "../store/layers";
import { PLOTTER_PRESETS } from "../types/document";


export default function DocumentModal() {
  const config = useDocumentStore((s) => s.config);
  const setPreset = useDocumentStore((s) => s.setPreset);
  const setCustomSize = useDocumentStore((s) => s.setCustomSize);
  const setOrientation = useDocumentStore((s) => s.setOrientation);
  const setPenTipWidth = useDocumentStore((s) => s.setPenTipWidth);
  const layers = useLayersStore((s) => s.layers);

  const [linked, setLinked] = useState(false);
  const [ratio, setRatio] = useState(config.width / config.height);

  const handleWidth = (v: number) => {
    if (linked && ratio > 0) {
      setCustomSize(v, Math.round(v / ratio));
    } else {
      setCustomSize(v, config.height);
    }
  };

  const handleHeight = (v: number) => {
    if (linked && ratio > 0) {
      setCustomSize(Math.round(v * ratio), v);
    } else {
      setCustomSize(config.width, v);
    }
  };

  const toggleLink = () => {
    const next = !linked;
    if (next) setRatio(config.width / config.height);
    setLinked(next);
  };

  const handleClear = () => {
    useDocumentStore.getState().reset();
    useLayersStore.getState().removeAllLayers();
  };

  return (
    <Modal>
      <Button size="sm" variant="ghost">
        <svg
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          className="mr-1"
        >
          <rect
            x="1.5"
            y="2.5"
            width="13"
            height="11"
            rx="1.5"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path d="M6 8h4M8 6v4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        Document
      </Button>

      <Modal.Backdrop variant="blur">
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-[400px]">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>Document Setup</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4">
              {/* Size */}
              <div className="flex flex-col gap-2">
                <Label className="text-xs font-semibold text-foreground-500 uppercase tracking-wide">
                  Size
                </Label>
                <div className="flex gap-1.5 items-end">
                  <NumberField
                    className="flex-1"
                    minValue={10}
                    maxValue={2000}
                    step={1}
                    variant="secondary"
                    value={config.width}
                    onChange={handleWidth}
                  >
                    <Label className="text-[11px]">Width</Label>
                    <NumberField.Group>
                      <NumberField.DecrementButton />
                      <NumberField.Input className="text-sm" />
                      <NumberField.IncrementButton />
                    </NumberField.Group>
                  </NumberField>
                  <span className="text-xs text-foreground-500 pb-1.5 shrink-0">mm</span>

                  <button
                    type="button"
                    onClick={toggleLink}
                    className={`shrink-0 p-1.5 rounded-md transition-colors mb-0.5 ${
                      linked
                        ? "bg-secondary text-secondary-foreground"
                        : "text-foreground-400 hover:text-foreground hover:bg-default"
                    }`}
                    title={linked ? "Unlink dimensions" : "Link dimensions"}
                  >
                    {linked ? (
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path d="M5.5 5.5L3 8a3.5 3.5 0 005 5l1-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M10.5 10.5L13 8a3.5 3.5 0 00-5-5l-1 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M9.5 6.5l-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    ) : (
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path d="M5.5 5.5L3 8a3.5 3.5 0 005 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M10.5 10.5L13 8a3.5 3.5 0 00-5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    )}
                  </button>

                  <NumberField
                    className="flex-1"
                    minValue={10}
                    maxValue={2000}
                    step={1}
                    variant="secondary"
                    value={config.height}
                    onChange={handleHeight}
                  >
                    <Label className="text-[11px]">Height</Label>
                    <NumberField.Group>
                      <NumberField.DecrementButton />
                      <NumberField.Input className="text-sm" />
                      <NumberField.IncrementButton />
                    </NumberField.Group>
                  </NumberField>
                  <span className="text-xs text-foreground-500 pb-1.5 shrink-0">mm</span>
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {PLOTTER_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      onClick={() => setPreset(p.name)}
                      className={`text-[11px] px-2.5 py-1 rounded-md transition-colors ${
                        config.preset === p.name
                          ? "bg-secondary text-secondary-foreground font-medium"
                          : "text-foreground-500 hover:bg-default"
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Orientation */}
              <div className="flex flex-col gap-3">
                <Switch
                  size="sm"
                  isSelected={config.orientation === "landscape"}
                  onChange={(v) =>
                    setOrientation(v ? "landscape" : "portrait")
                  }
                >
                  <Switch.Content>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                    <span className="text-sm">Landscape</span>
                  </Switch.Content>
                </Switch>
              </div>

              <Separator />

              {/* Pen */}
              <div className="flex flex-col gap-3">
                <Label className="text-xs font-semibold text-foreground-500 uppercase tracking-wide">
                  Pen
                </Label>
                <NumberField
                  minValue={0.1}
                  maxValue={5.0}
                  step={0.1}
                  value={config.penTipWidth}
                  onChange={(v) => setPenTipWidth(v)}
                >
                  <Label>Pen Tip</Label>
                  <NumberField.Group>
                    <NumberField.DecrementButton />
                    <NumberField.Input className="flex-1" />
                    <NumberField.IncrementButton />
                  </NumberField.Group>
                </NumberField>
              </div>
            </Modal.Body>
            <Modal.Footer className="flex-col gap-2">
              <Button className="w-full" slot="close">
                Done
              </Button>
              <AlertDialog>
                <Button
                  variant="danger"
                  size="sm"
                  className="w-full"
                  isDisabled={layers.length === 0}
                >
                  Clear Document
                </Button>
                <AlertDialog.Backdrop>
                  <AlertDialog.Container>
                    <AlertDialog.Dialog className="sm:max-w-[400px]">
                      <AlertDialog.CloseTrigger />
                      <AlertDialog.Header>
                        <AlertDialog.Icon status="danger" />
                        <AlertDialog.Heading>Clear the document?</AlertDialog.Heading>
                      </AlertDialog.Header>
                      <AlertDialog.Body>
                        <p>
                          This will reset document settings to defaults and remove{" "}
                          <strong>all {layers.length} layer{layers.length !== 1 ? "s" : ""}</strong>.
                          This action cannot be undone.
                        </p>
                      </AlertDialog.Body>
                      <AlertDialog.Footer>
                        <Button slot="close" variant="tertiary">
                          Cancel
                        </Button>
                        <Button slot="close" variant="danger" onPress={handleClear}>
                          Clear Everything
                        </Button>
                      </AlertDialog.Footer>
                    </AlertDialog.Dialog>
                  </AlertDialog.Container>
                </AlertDialog.Backdrop>
              </AlertDialog>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
