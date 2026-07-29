import { useCallback, useMemo, useState } from "react";
import { Button, Disclosure, DisclosureGroup, Label, NumberField } from "@heroui/react";
import { generateWave, defaultWaveParams, type WaveParams } from "../../engine/convert/wave";
import { ImageRasterSource } from "../../engine/raster/source";
import { useLayersStore, getLayerItems, makePathItem } from "../../store/layers";
import { useSelectionStore } from "../../store/selection";
import { useDocumentStore } from "../../store/document";
import type { CanvasItem, RasterItem, PathItem } from "../../types/canvas";

const PX_PER_MM = 3.78;


function findRaster(items: CanvasItem[]): RasterItem | null {
  // Find any raster, visible or hidden (hidden ones are kept for regeneration)
  for (const it of items) {
    if (it.type === "raster") return it as RasterItem;
  }
  return null;
}

function NF({ value, onChange, min, max, step, label }: {
  value: number; onChange: (v: number) => void;
  min: number; max: number; step: number; label: string;
}) {
  return (
    <NumberField minValue={min} maxValue={max} step={step} value={value} onChange={onChange}>
      <Label>{label}</Label>
      <NumberField.Group>
        <NumberField.DecrementButton />
        <NumberField.Input />
        <NumberField.IncrementButton />
      </NumberField.Group>
    </NumberField>
  );
}


export default function ConvertPanel() {
  const layers = useLayersStore((s) => s.layers);
  const addLayer = useLayersStore((s) => s.addLayer);
  const removeLayer = useLayersStore((s) => s.removeLayer);
  const replaceLayerItems = useLayersStore((s) => s.replaceLayerItems);
  const updateLayerMeta = useLayersStore((s) => s.updateLayerMeta);
  const toggleVisible = useLayersStore((s) => s.toggleVisible);
  const select = useSelectionStore((s) => s.select);
  const selectedId = useSelectionStore((s) => s.selectedLayerId);
  const penMm = useDocumentStore((s) => s.config.penTipWidth);
  const [waveParams, setWaveParams] = useState<WaveParams>(defaultWaveParams());
  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedId) ?? null,
    [layers, selectedId],
  );
  const isConvertLayer = selectedLayer?.tool === "wave";
  const convertParams = (isConvertLayer ? selectedLayer?.params : null) as (WaveParams & { _imageData?: string; _type?: string; _importLayerId?: string }) | null;


  // When a conversion layer becomes selected, load its params
  const [paramsLoaded, setParamsLoaded] = useState(false);
  if (isConvertLayer && convertParams && !paramsLoaded) {
    if (convertParams.lines !== undefined) {
      setWaveParams({
        lines: convertParams.lines,
        xstep: convertParams.xstep,
        amplitude: convertParams.amplitude,
        frequency: convertParams.frequency,
        contrast: convertParams.contrast ?? 1,
        blackPoint: convertParams.blackPoint ?? 0,
        whitePoint: convertParams.whitePoint ?? 255,
        blur: convertParams.blur ?? 0,
        simplifyMm: convertParams.simplifyMm ?? 0,
      });
    }
    setParamsLoaded(true);
  }
  if (!isConvertLayer && paramsLoaded) {
    setParamsLoaded(false);
  }
  /** Build wave overlay paths with correct position/scale. Pure — no side effects. */
  const buildWavePaths = useCallback((raster: RasterItem): PathItem[] => {
    const img = raster.image;
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const pixelData = ctx.getImageData(0, 0, img.width, img.height);
    const source = ImageRasterSource.fromImageData(pixelData);
    const pathData = generateWave(source, waveParams);
    const sw = PX_PER_MM * penMm;
    const hw = img.width / 2;
    const hh = img.height / 2;
    return pathData.map((data) => {
      const out = new Float64Array(data.segments.length);
      for (let i = 0; i < data.segments.length; i += 2) {
        out[i] = data.segments[i] - hw;
        out[i + 1] = data.segments[i + 1] - hh;
      }
      return makePathItem("", out, data.closed, "#000000", sw, {
        x: raster.x,
        y: raster.y,
        scaleX: raster.scaleX,
        scaleY: raster.scaleY,
      });
    });
  }, [penMm, waveParams]);

  const handleGenerate = useCallback(() => {
    for (const l of layers) {
      if (l.tool !== "import" || !l.visible) continue;
      const items = getLayerItems(l.id);
      const raster = findRaster(items);
      if (!raster || !raster.image || !raster.image.complete) continue;
      const paths = buildWavePaths(raster);
      const imageData = (l.params?.imageData ?? l.params?._imageData) as string | undefined;
      const newId = addLayer(
        `Wave ${waveParams.lines} lines`,
        "wave",
        paths,
        { ...waveParams, _type: "wave", _imageData: imageData, _importLayerId: l.id },
      );
      if (l.visible) toggleVisible(l.id);
      select(newId);
      return;
    }
  }, [layers, waveParams, buildWavePaths, addLayer, toggleVisible, select]);

  const handleRegenerate = useCallback(() => {
    if (!selectedLayer) return;
    const importLayerId = selectedLayer.params?._importLayerId as string | undefined;
    if (!importLayerId) return;
    const items = getLayerItems(importLayerId);
    const raster = findRaster(items);
    if (!raster || !raster.image || !raster.image.complete) return;
    const paths = buildWavePaths(raster);
    replaceLayerItems(selectedLayer.id, paths);
    updateLayerMeta(selectedLayer.id, {
      params: { ...waveParams, _type: "wave", _imageData: selectedLayer.params?._imageData, _importLayerId: importLayerId },
    });
  }, [selectedLayer, waveParams, buildWavePaths, replaceLayerItems, updateLayerMeta]);

  const handleUnapply = useCallback(() => {
    if (!selectedLayer || !convertParams) return;
    const importLayerId = convertParams._importLayerId as string | undefined;
    if (importLayerId) {
      const importLayer = layers.find(l => l.id === importLayerId);
      if (importLayer && !importLayer.visible) toggleVisible(importLayerId);
      select(importLayerId);
    } else {
      select(null);
    }
    removeLayer(selectedLayer.id);
  }, [selectedLayer, convertParams, layers, toggleVisible, removeLayer, select]);

  const hasImportLayer = layers.some((l) => l.tool === "import" && l.visible);
  if (!isConvertLayer && !hasImportLayer) return null;

  return (
    <div className="flex flex-col">
      <h3 className="text-[11px] font-semibold text-foreground-500 uppercase tracking-wider px-3 py-3">Waves</h3>
      {isConvertLayer ? (
        <div className="flex flex-col gap-3 px-3 pb-3">
          <NF value={waveParams.lines} onChange={(v) => setWaveParams((x) => ({ ...x, lines: v }))}
            min={10} max={400} step={10} label="Lines" />
          <NF value={waveParams.xstep} onChange={(v) => setWaveParams((x) => ({ ...x, xstep: v }))}
            min={1} max={10} step={1} label="X Step" />
          <NF value={waveParams.amplitude} onChange={(v) => setWaveParams((x) => ({ ...x, amplitude: v }))}
            min={1} max={40} step={1} label="Amplitude" />
          <NF value={waveParams.frequency} onChange={(v) => setWaveParams((x) => ({ ...x, frequency: v }))}
            min={0.01} max={0.5} step={0.01} label="Frequency" />
          <NF value={waveParams.simplifyMm} onChange={(v) => setWaveParams((x) => ({ ...x, simplifyMm: v }))}
            min={0} max={5} step={0.1} label="Simplify (mm)" />
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onPress={handleRegenerate}>
              Regenerate
            </Button>
            <Button size="sm" variant="ghost" onPress={handleUnapply}>
              Unapply
            </Button>
          </div>
        </div>
      ) : (
        <DisclosureGroup>
          <Disclosure>
            <Disclosure.Heading>
              <Disclosure.Trigger className="flex items-center gap-2.5 w-full px-3 py-2 text-sm text-foreground-500 rounded-md">
                Wave
              </Disclosure.Trigger>
            </Disclosure.Heading>
            <Disclosure.Content className="flex flex-col gap-3 px-3 pb-3">
              <NF value={waveParams.lines} onChange={(v) => setWaveParams((x) => ({ ...x, lines: v }))}
                min={10} max={400} step={10} label="Lines" />
              <NF value={waveParams.xstep} onChange={(v) => setWaveParams((x) => ({ ...x, xstep: v }))}
                min={1} max={10} step={1} label="X Step" />
              <NF value={waveParams.amplitude} onChange={(v) => setWaveParams((x) => ({ ...x, amplitude: v }))}
                min={1} max={40} step={1} label="Amplitude" />
              <NF value={waveParams.frequency} onChange={(v) => setWaveParams((x) => ({ ...x, frequency: v }))}
                min={0.01} max={0.5} step={0.01} label="Frequency" />
              <NF value={waveParams.simplifyMm} onChange={(v) => setWaveParams((x) => ({ ...x, simplifyMm: v }))}
                min={0} max={5} step={0.1} label="Simplify (mm)" />
              <Button size="sm" variant="primary" onPress={handleGenerate}>
                Generate
              </Button>
            </Disclosure.Content>
          </Disclosure>
        </DisclosureGroup>
      )}
    </div>
  );
}
