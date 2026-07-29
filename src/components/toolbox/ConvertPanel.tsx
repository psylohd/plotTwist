import { useCallback, useMemo, useRef, useState } from "react";
import { Button, Label, NumberField } from "@heroui/react";
import { defaultWaveParams, type WaveParams } from "../../engine/convert/wave";
import { defaultSketchyParams, type SketchyParams } from "../../engine/convert/sketchy";
import { defaultCrossedParams, type CrossedParams } from "../../engine/convert/crossed";
import { defaultSpiralParams, type SpiralParams } from "../../engine/convert/spiral";
import { defaultWaveSpiralParams, type WaveSpiralParams } from "../../engine/convert/wave_spiral";
import { useLayersStore, getLayerItems, makePathItem } from "../../store/layers";
import { useSelectionStore } from "../../store/selection";
import { useDocumentStore } from "../../store/document";
import { useConverterWorker, type PathResult } from "../../hooks/useConverterWorker";
import type { CanvasItem, RasterItem, PathItem } from "../../types/canvas";

const PX_PER_MM = 3.78;

type ConvertType = "wave" | "sketchy" | "crossed" | "spiral" | "wave_spiral";

const CONVERT_TYPES: { key: ConvertType; label: string }[] = [
  { key: "wave", label: "Wave" },
  { key: "sketchy", label: "Sketchy" },
  { key: "crossed", label: "Crossed" },
  { key: "spiral", label: "Spiral" },
  { key: "wave_spiral", label: "Wave Spiral" },
];

function findRaster(items: CanvasItem[]): RasterItem | null {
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

/** Build centered, positioned PathItem array from converter output. */
function buildPaths(
  pathData: { segments: Float64Array; closed: boolean }[],
  raster: RasterItem,
  penMm: number,
): PathItem[] {
  const sw = PX_PER_MM * penMm;
  const hw = raster.image.width / 2;
  const hh = raster.image.height / 2;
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
}

export default function ConvertPanel() {
  const layers = useLayersStore((s) => s.layers);
  const addLayer = useLayersStore((s) => s.addLayer);
  const removeLayer = useLayersStore((s) => s.removeLayer);
  const replaceLayerItems = useLayersStore((s) => s.replaceLayerItems);
  const updateLayerMeta = useLayersStore((s) => s.updateLayerMeta);
  const toggleVisible = useLayersStore((s) => s.toggleVisible);
  const setParentId = useLayersStore((s) => s.setParentId);
  const select = useSelectionStore((s) => s.select);
  const selectedId = useSelectionStore((s) => s.selectedLayerId);
  const penMm = useDocumentStore((s) => s.config.penTipWidth);

  // Filter picker (when an import layer is selected but not yet converted)
  const [selectedFilter, setSelectedFilter] = useState<ConvertType | null>(null);
  // Track which import layer the current filter selection belongs to.
  const lastFilterImportId = useRef<string | null>(null);

  // Param state for each type
  const [waveParams, setWaveParams] = useState<WaveParams>(defaultWaveParams());
  const [sketchyParams, setSketchyParams] = useState<SketchyParams>(defaultSketchyParams());
  const [crossedParams, setCrossedParams] = useState<CrossedParams>(defaultCrossedParams());
  const [spiralParams, setSpiralParams] = useState<SpiralParams>(defaultSpiralParams());
  const [waveSpiralParams, setWaveSpiralParams] = useState<WaveSpiralParams>(defaultWaveSpiralParams());

  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedId) ?? null,
    [layers, selectedId],
  );
  const convertTool = selectedLayer?.tool as ConvertType | undefined;
  const isConvertLayer = convertTool != null && CONVERT_TYPES.some((t) => t.key === convertTool);
  const isImportSelected = selectedLayer?.tool === "import";
  const convertParams = isConvertLayer
    ? (selectedLayer!.params as Record<string, unknown> & { _imageData?: string; _importLayerId?: string })
    : null;

  // ---- Param loading (when a conversion layer is selected) ----

  const [paramsLoaded, setParamsLoaded] = useState(false);
  if (isConvertLayer && convertParams && !paramsLoaded) {
    const tool = convertTool!;
    if (tool === "wave" && convertParams.lines !== undefined) {
      setWaveParams({
        lines: convertParams.lines as number,
        xstep: convertParams.xstep as number,
        amplitude: convertParams.amplitude as number,
        frequency: convertParams.frequency as number,
        contrast: (convertParams.contrast as number) ?? 0.8,
        blackPoint: (convertParams.blackPoint as number) ?? 30,
        whitePoint: (convertParams.whitePoint as number) ?? 220,
        blur: (convertParams.blur as number) ?? 10,
        simplifyMm: (convertParams.simplifyMm as number) ?? 0,
        angle: (convertParams.angle as number) ?? 0,
      });
      setSelectedFilter("wave");
    } else if (tool === "sketchy" && convertParams.maxSegmentLength !== undefined) {
      setSketchyParams({
        maxSegmentLength: convertParams.maxSegmentLength as number,
        minSegmentLength: convertParams.minSegmentLength as number,
        nibSize: convertParams.nibSize as number,
        angleStep: convertParams.angleStep as number,
        maxIterations: convertParams.maxIterations as number,
      });
      setSelectedFilter("sketchy");
    } else if (tool === "crossed" && convertParams.levels !== undefined) {
      setCrossedParams({
        levels: convertParams.levels as CrossedParams["levels"],
        angles: convertParams.angles as CrossedParams["angles"],
        spacing: convertParams.spacing as number,
        nibSize: convertParams.nibSize as number,
      });
      setSelectedFilter("crossed");
    } else if (tool === "spiral" && convertParams.levels !== undefined) {
      setSpiralParams({
        levels: convertParams.levels as SpiralParams["levels"],
        spacing: convertParams.spacing as number,
        nibSize: convertParams.nibSize as number,
        roundShape: convertParams.roundShape as boolean,
        resolution: convertParams.resolution as number,
      });
      setSelectedFilter("spiral");
    } else if (tool === "wave_spiral" && convertParams.spacing !== undefined) {
      setWaveSpiralParams({
        spacing: convertParams.spacing as number,
        xstep: convertParams.xstep as number,
        amplitude: convertParams.amplitude as number,
        frequency: convertParams.frequency as number,
        contrast: (convertParams.contrast as number) ?? 0.8,
        blackPoint: (convertParams.blackPoint as number) ?? 30,
        whitePoint: (convertParams.whitePoint as number) ?? 220,
        blur: (convertParams.blur as number) ?? 10,
        simplifyMm: (convertParams.simplifyMm as number) ?? 0,
      });
      setSelectedFilter("wave_spiral");
    }
    setParamsLoaded(true);
  }
  if (!isConvertLayer && paramsLoaded) {
    setParamsLoaded(false);
  }

  // Reset filter selection when switching to a different import layer.
  if (isImportSelected && selectedFilter && selectedLayer!.id !== lastFilterImportId.current) {
    setSelectedFilter(null);
  }
  if (!isImportSelected && selectedFilter && !isConvertLayer) {
    setSelectedFilter(null);
  }
  // Bind filter selection to current import layer.
  if (isImportSelected && selectedFilter) {
    lastFilterImportId.current = selectedLayer!.id;
  }
  // ---- Worker-based converter ----

  const { convert } = useConverterWorker();

  function getParams(tool: ConvertType): Record<string, unknown> {
    if (tool === "wave") return { ...waveParams };
    if (tool === "sketchy") return { ...sketchyParams };
    if (tool === "crossed") return { ...crossedParams };
    if (tool === "spiral") return { ...spiralParams };
    return { ...waveSpiralParams };
  }

  // ---- Actions ----

  const handleGenerate = useCallback(async (tool: ConvertType) => {
    if (!selectedLayer || selectedLayer.tool !== "import") return;
    const items = getLayerItems(selectedLayer.id);
    const raster = findRaster(items);
    if (!raster || !raster.image || !raster.image.complete) return;
    const pathData = await convert(raster, tool, getParams(tool));
    const paths = buildPaths(pathData, raster, penMm);
    const imageData = (selectedLayer.params?.imageData ?? selectedLayer.params?._imageData) as string | undefined;
    const newParams = { ...getParams(tool), _type: tool, _imageData: imageData, _importLayerId: selectedLayer.id };
    const newId = addLayer(selectedLayer.name, tool, paths, newParams);
    if (selectedLayer.visible) toggleVisible(selectedLayer.id);
    setParentId(selectedLayer.id, newId);
    select(newId);
  }, [selectedLayer, convert, getParams, penMm, addLayer, toggleVisible, setParentId, select]);

  const handleRegenerate = useCallback(async () => {
    if (!selectedLayer || !convertTool) return;
    const importLayerId = selectedLayer.params?._importLayerId as string | undefined;
    if (!importLayerId) return;
    const items = getLayerItems(importLayerId);
    const raster = findRaster(items);
    if (!raster || !raster.image || !raster.image.complete) return;
    const pathData = await convert(raster, convertTool, getParams(convertTool));
    const paths = buildPaths(pathData, raster, penMm);
    replaceLayerItems(selectedLayer.id, paths);
    updateLayerMeta(selectedLayer.id, {
      params: { ...getParams(convertTool), _type: convertTool, _imageData: selectedLayer.params?._imageData, _importLayerId: importLayerId },
    });
  }, [selectedLayer, convertTool, convert, getParams, penMm, replaceLayerItems, updateLayerMeta]);

  const handleUnapply = useCallback(() => {
    if (!selectedLayer || !convertParams) return;
    const importLayerId = convertParams._importLayerId;
    if (importLayerId) {
      const importLayer = layers.find(l => l.id === importLayerId);
      if (importLayer) {
        if (!importLayer.visible) toggleVisible(importLayerId);
        setParentId(importLayerId, null);
      }
      select(importLayerId);
    } else {
      select(null);
    }
    removeLayer(selectedLayer.id);
    setSelectedFilter(null);
  }, [selectedLayer, convertParams, layers, toggleVisible, setParentId, removeLayer, select]);

  // ---- Visibility ----

  // Only show when a convert layer OR an import layer is actively selected.
  if (!isConvertLayer && !isImportSelected) return null;

  // ---- Param editors ----
  function paramEditor(tool: ConvertType) {
    if (tool === "wave") return (
      <>
        <NF value={waveParams.lines} onChange={(v) => setWaveParams((x) => ({ ...x, lines: v }))} min={10} max={400} step={10} label="Lines" />
        <NF value={waveParams.xstep} onChange={(v) => setWaveParams((x) => ({ ...x, xstep: v }))} min={1} max={10} step={1} label="X Step" />
        <NF value={waveParams.amplitude} onChange={(v) => setWaveParams((x) => ({ ...x, amplitude: v }))} min={1} max={40} step={1} label="Amplitude" />
        <NF value={waveParams.frequency} onChange={(v) => setWaveParams((x) => ({ ...x, frequency: v }))} min={0.2} max={0.8} step={0.01} label="Frequency" />
        <NF value={waveParams.angle} onChange={(v) => setWaveParams((x) => ({ ...x, angle: v }))} min={0} max={360} step={5} label="Angle" />
        <NF value={waveParams.simplifyMm} onChange={(v) => setWaveParams((x) => ({ ...x, simplifyMm: v }))} min={0} max={5} step={0.1} label="Simplify (mm)" />
      </>
    );
    if (tool === "sketchy") return (
      <>
        <NF value={sketchyParams.maxSegmentLength} onChange={(v) => setSketchyParams((x) => ({ ...x, maxSegmentLength: v }))} min={10} max={400} step={10} label="Max Segment" />
        <NF value={sketchyParams.minSegmentLength} onChange={(v) => setSketchyParams((x) => ({ ...x, minSegmentLength: v }))} min={5} max={100} step={5} label="Min Segment" />
        <NF value={sketchyParams.nibSize} onChange={(v) => setSketchyParams((x) => ({ ...x, nibSize: v }))} min={1} max={7} step={2} label="Nib Size" />
        <NF value={sketchyParams.angleStep} onChange={(v) => setSketchyParams((x) => ({ ...x, angleStep: v }))} min={1} max={15} step={1} label="Angle Step" />
        <NF value={sketchyParams.maxIterations} onChange={(v) => setSketchyParams((x) => ({ ...x, maxIterations: v }))} min={100} max={50000} step={500} label="Iterations" />
      </>
    );
    if (tool === "crossed") return (
      <>
        <NF value={crossedParams.levels[0]} onChange={(v) => setCrossedParams((x) => ({ ...x, levels: [v, x.levels[1], x.levels[2], x.levels[3]] }))} min={0} max={255} step={1} label="Level 1" />
        <NF value={crossedParams.levels[1]} onChange={(v) => setCrossedParams((x) => ({ ...x, levels: [x.levels[0], v, x.levels[2], x.levels[3]] }))} min={0} max={255} step={1} label="Level 2" />
        <NF value={crossedParams.levels[2]} onChange={(v) => setCrossedParams((x) => ({ ...x, levels: [x.levels[0], x.levels[1], v, x.levels[3]] }))} min={0} max={255} step={1} label="Level 3" />
        <NF value={crossedParams.levels[3]} onChange={(v) => setCrossedParams((x) => ({ ...x, levels: [x.levels[0], x.levels[1], x.levels[2], v] }))} min={0} max={255} step={1} label="Level 4" />
        <NF value={crossedParams.spacing} onChange={(v) => setCrossedParams((x) => ({ ...x, spacing: v }))} min={1} max={20} step={1} label="Spacing" />
        <NF value={crossedParams.nibSize} onChange={(v) => setCrossedParams((x) => ({ ...x, nibSize: v }))} min={1} max={7} step={2} label="Nib Size" />
      </>
    );
    if (tool === "spiral") return (
      <>
        <NF value={spiralParams.levels[0]} onChange={(v) => setSpiralParams((x) => ({ ...x, levels: [v, x.levels[1], x.levels[2], x.levels[3]] }))} min={0} max={255} step={1} label="Level 1" />
        <NF value={spiralParams.levels[1]} onChange={(v) => setSpiralParams((x) => ({ ...x, levels: [x.levels[0], v, x.levels[2], x.levels[3]] }))} min={0} max={255} step={1} label="Level 2" />
        <NF value={spiralParams.levels[2]} onChange={(v) => setSpiralParams((x) => ({ ...x, levels: [x.levels[0], x.levels[1], v, x.levels[3]] }))} min={0} max={255} step={1} label="Level 3" />
        <NF value={spiralParams.levels[3]} onChange={(v) => setSpiralParams((x) => ({ ...x, levels: [x.levels[0], x.levels[1], x.levels[2], v] }))} min={0} max={255} step={1} label="Level 4" />
        <NF value={spiralParams.spacing} onChange={(v) => setSpiralParams((x) => ({ ...x, spacing: v }))} min={1} max={20} step={1} label="Spacing" />
        <NF value={spiralParams.nibSize} onChange={(v) => setSpiralParams((x) => ({ ...x, nibSize: v }))} min={1} max={7} step={2} label="Nib Size" />
      </>
    );
    return (
      <>
        <NF value={waveSpiralParams.spacing} onChange={(v) => setWaveSpiralParams((x) => ({ ...x, spacing: v }))} min={1} max={20} step={1} label="Spacing" />
        <NF value={waveSpiralParams.xstep} onChange={(v) => setWaveSpiralParams((x) => ({ ...x, xstep: v }))} min={1} max={10} step={1} label="X Step" />
        <NF value={waveSpiralParams.amplitude} onChange={(v) => setWaveSpiralParams((x) => ({ ...x, amplitude: v }))} min={1} max={40} step={1} label="Amplitude" />
        <NF value={waveSpiralParams.frequency} onChange={(v) => setWaveSpiralParams((x) => ({ ...x, frequency: v }))} min={0.2} max={0.8} step={0.01} label="Frequency" />
        <NF value={waveSpiralParams.simplifyMm} onChange={(v) => setWaveSpiralParams((x) => ({ ...x, simplifyMm: v }))} min={0} max={5} step={0.1} label="Simplify (mm)" />
      </>
    );
  }

  // ---- Render ----

  return (
    <div className="flex flex-col">
      <h3 className="text-[11px] font-semibold text-foreground-500 uppercase tracking-wider px-3 py-3">Filters</h3>

      {isConvertLayer ? (
        /* Convert layer selected — show params for its type, regenerate + unapply */
        <div className="flex flex-col gap-3 px-3 pb-3">
          {paramEditor(convertTool!)}
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onPress={handleRegenerate}>Regenerate</Button>
            <Button size="sm" variant="ghost" onPress={handleUnapply}>Unapply</Button>
          </div>
        </div>
      ) : selectedFilter ? (
        /* A filter is selected from the picker — show its params + generate button */
        <div className="flex flex-col gap-3 px-3 pb-3">
          <Button size="sm" variant="ghost" onPress={() => setSelectedFilter(null)} className="self-start -ml-2">
            ← Back
          </Button>
          {paramEditor(selectedFilter)}
          <Button size="sm" variant="primary" onPress={() => handleGenerate(selectedFilter)}>Generate</Button>
        </div>
      ) : (
        /* Import layer selected, no filter picked yet — show filter menu */
        <div className="flex flex-col px-3 pb-3">
          {CONVERT_TYPES.map((t) => (
            <button
              key={t.key}
              className="flex items-center gap-2.5 w-full px-3 py-2 text-sm text-foreground-500 rounded-md hover:bg-default-100 text-left"
              onClick={() => setSelectedFilter(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
