import { useState, useEffect, useCallback, useRef } from "react";
import { Button, Label, NumberField, Separator, Switch } from "@heroui/react";
import { Plus, Trash2, Waves, ArrowLeft } from "lucide-react";
import {
  generateSpirograph,
  defaultSpirographParams,
  normalizeSpirographParams,
  type SpirographParams,
  type Wheel,
} from "../../engine/synthesis/spirograph";
import { SPIROGRAPH_PRESETS } from "../../engine/synthesis/spirograph_presets";
import {
  generateWave,
  defaultWaveParams,
  type WaveParams,
} from "../../engine/convert/wave";
import {
  generateWaveSpiral,
  defaultWaveSpiralParams,
  type WaveSpiralParams,
} from "../../engine/convert/wave_spiral";
import { ImageRasterSource } from "../../engine/raster/source";
import { useLayersStore, getLayerItems, makePathItem } from "../../store/layers";
import { useSelectionStore } from "../../store/selection";
import { useDocumentStore } from "../../store/document";
import type { CanvasItem, RasterItem, PathItem } from "../../types/canvas";
import { effectiveDimensions } from "../../types/document";

const PX_PER_MM = 3.78;

function docCenter(config: { width: number; height: number }) {
  return { x: (config.width / 2) * PX_PER_MM, y: (config.height / 2) * PX_PER_MM };
}

function findRaster(items: CanvasItem[]): RasterItem | null {
  return items.find((it): it is RasterItem => it.type === "raster" && it.visible) ?? null;
}

// ── Spirograph properties ───────────────────────────────────────────

function PresetPicker({ onSelect }: { onSelect: (params: SpirographParams) => void }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = SPIROGRAPH_PRESETS.filter((p) =>
    p.name.toLowerCase().includes(filter.toLowerCase()),
  );

  const select = (preset: typeof SPIROGRAPH_PRESETS[number]) => {
    onSelect(preset.params);
    setFilter(preset.name);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        placeholder="Search presets..."
        value={filter}
        onChange={(e) => { setFilter(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); }
          if (e.key === "Enter" && filtered.length > 0) select(filtered[0]);
        }}
        className="w-full h-8 px-2.5 text-[12px] rounded-lg border border-divider bg-default-100 text-foreground-600 placeholder:text-foreground-400 focus:outline-none focus:border-primary/50"
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-10 top-full left-0 right-0 mt-1 max-h-40 overflow-y-auto rounded-lg border border-divider bg-background shadow-lg">
          {filtered.map((preset) => (
            <button
              key={preset.name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(preset)}
              className="flex flex-col w-full px-3 py-2 text-left hover:bg-default-100 transition-colors"
            >
              <span className="text-[12px] font-medium text-foreground-600">{preset.name}</span>
              <span className="text-[10px] text-foreground-500">{preset.description}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}


function SpirographProps({ layerId }: { layerId: string }) {
  const replaceLayerItems = useLayersStore((s) => s.replaceLayerItems);
  const updateLayerParams = useLayersStore((s) => s.updateLayerParams);
  const penMm = useDocumentStore((s) => s.config.penTipWidth);
  const layers = useLayersStore((s) => s.layers);
  const config = useDocumentStore((s) => s.config);
  const layer = layers.find((l) => l.id === layerId);
  const mounted = useRef(false);

  const [p, setP] = useState<SpirographParams>(() => {
    const raw = layer?.params as Record<string, unknown> | undefined;
    return raw ? normalizeSpirographParams(raw) : defaultSpirographParams();
  });

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    mounted.current = true;

    // Read fresh values from stores (not closure)
    const cfg = useDocumentStore.getState().config;
    const pm = cfg.penTipWidth;
    const existing = getLayerItems(layerId);
    let pos = docCenter(cfg);
    let sx = 1, sy = 1, rot = 0;
    if (existing.length > 0) {
      const it = existing[0];
      pos = { x: it.x, y: it.y };
      sx = it.scaleX; sy = it.scaleY; rot = it.rotation;
    } else {
      const l = useLayersStore.getState().layers.find((l) => l.id === layerId);
      const pp = l?.params as Record<string, unknown> | undefined;
      if (pp && typeof pp._px === "number") pos = { x: pp._px as number, y: pp._py as number };
      if (pp && typeof pp._sx === "number") sx = pp._sx as number;
      if (pp && typeof pp._sy === "number") sy = pp._sy as number;
      if (pp && typeof pp._rot === "number") rot = pp._rot as number;
    }

    const data = generateSpirograph(p);
    const sw = PX_PER_MM * pm;
    const path = makePathItem(layerId, data.segments, data.closed, "#000000", sw, {
      x: pos.x, y: pos.y, scaleX: sx, scaleY: sy, rotation: rot,
    });

    replaceLayerItems(layerId, [path]);
    updateLayerParams(layerId, { ...p, _px: pos.x, _py: pos.y, _sx: sx, _sy: sy, _rot: rot });
  }, [p, layerId]);

  const updateWheel = (i: number, field: keyof Wheel, value: number) => {
    setP((x) => {
      const wheels = x.wheels.map((w, j) => (j === i ? { ...w, [field]: value } : w));
      return { ...x, wheels };
    });
  };

  const addWheel = () => {
    setP((x) => ({
      ...x,
      wheels: [...x.wheels, { radius: 20, penOffset: 10 }],
    }));
  };

  const removeWheel = (i: number) => {
    setP((x) => ({
      ...x,
      wheels: x.wheels.filter((_, j) => j !== i),
    }));
  };

  return (
    <div className="flex flex-col gap-4 px-3 pb-4 pt-2">
      {/* Preset searchable dropdown */}
      <PresetPicker onSelect={(params) => setP({ ...params })} />

      <Separator />

      <NumberField minValue={10} maxValue={150} step={5} value={p.outerRadius}
        onChange={(v) => setP((x) => ({ ...x, outerRadius: v }))}>
        <Label>Outer radius (mm)</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={1} maxValue={200} step={1} value={p.revolutions}
        isDisabled={p.autoRevolutions}
        onChange={(v) => setP((x) => ({ ...x, revolutions: v }))}>
        <Label>Revolutions{p.autoRevolutions ? " (auto)" : ""}</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={30} maxValue={720} step={30} value={p.resolution}
        onChange={(v) => setP((x) => ({ ...x, resolution: v }))}>
        <Label>Resolution</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <Switch isSelected={p.autoRevolutions}
        onChange={(v) => setP((x) => ({ ...x, autoRevolutions: v }))}>
        <Switch.Content>
          <Switch.Control><Switch.Thumb /></Switch.Control>
          Auto revolutions
        </Switch.Content>
      </Switch>

      <Separator />

      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground-500 uppercase tracking-wider">Wheels</span>
        <Button size="sm" variant="ghost" isIconOnly onPress={addWheel}>
          <Plus className="w-3.5 h-3.5" />
        </Button>
      </div>

      {p.wheels.map((w, i) => {
        const maxR = i === 0 ? p.outerRadius - 1 : p.wheels[i - 1].radius - 1;
        return (
        <div key={i} className="flex items-start gap-1.5">
          <div className="flex-1 flex flex-col gap-2">
            <NumberField minValue={1} maxValue={Math.max(1, maxR)} step={1} value={w.radius}
              onChange={(v) => updateWheel(i, "radius", v)}>
              <Label className="text-[10px]">Radius</Label>
              <NumberField.Group>
                <NumberField.DecrementButton />
                <NumberField.Input />
                <NumberField.IncrementButton />
              </NumberField.Group>
            </NumberField>
            <NumberField minValue={0} maxValue={Math.max(0, w.radius - 1)} step={1} value={w.penOffset}
              onChange={(v) => updateWheel(i, "penOffset", v)}>
              <Label className="text-[10px]">Pen offset</Label>
              <NumberField.Group>
                <NumberField.DecrementButton />
                <NumberField.Input />
                <NumberField.IncrementButton />
              </NumberField.Group>
            </NumberField>
          </div>
          {p.wheels.length > 1 && (
            <Button size="sm" variant="ghost" isIconOnly className="mt-1"
              onPress={() => removeWheel(i)}>
              <Trash2 className="w-3.5 h-3.5 text-red-400" />
            </Button>
          )}
        </div>
        );
      })}

      <Separator />
      <div className="text-[10px] text-foreground-500">
        Pen: {penMm.toFixed(1)}mm · Stroke: {(PX_PER_MM * penMm).toFixed(1)}px
      </div>
    </div>
  );
}

// ── Topography properties ───────────────────────────────────────────

function TopographyProps({ layerId }: { layerId: string }) {
  const replaceLayerItems = useLayersStore((s) => s.replaceLayerItems);
  const updateLayerParams = useLayersStore((s) => s.updateLayerParams);
  const penMm = useDocumentStore((s) => s.config.penTipWidth);
  const layers = useLayersStore((s) => s.layers);
  const config = useDocumentStore((s) => s.config);
  const layer = layers.find((l) => l.id === layerId);
  const mounted = useRef(false);

  const [p, setP] = useState<TopographyParams>(() => {
    const raw = layer?.params as Record<string, unknown> | undefined;
    return raw ? normalizeTopographyParams(raw) : defaultTopographyParams();
  });

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    mounted.current = true;

    const cfg = useDocumentStore.getState().config;
    const pm = cfg.penTipWidth;
    const sw = PX_PER_MM * pm;
    const dims = effectiveDimensions(cfg);


    const lp = useLayersStore.getState().layers.find((l) => l.id === layerId);
    const pp = lp?.params as Record<string, unknown> | undefined;
    const clipW = Math.min((pp?._clipW as number) ?? dims.width * PX_PER_MM, dims.width * PX_PER_MM);
    const clipH = Math.min((pp?._clipH as number) ?? dims.height * PX_PER_MM, dims.height * PX_PER_MM);

    const paths = generateTopography(p, dims.width, dims.height);
    const items = paths.map((data) =>
      makePathItem(layerId, data.segments, data.closed, "#000000", sw),
    );

    replaceLayerItems(layerId, items);
    updateLayerParams(layerId, { ...p, _clipW: clipW, _clipH: clipH });
  }, [p, layerId]);

  return (
    <div className="flex flex-col gap-4 px-3 pb-4 pt-2">
      <NumberField minValue={1} maxValue={200} step={1} value={p.noiseScale}
        onChange={(v) => setP((x) => ({ ...x, noiseScale: v }))}>
        <Label>Noise scale (mm)</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={1} maxValue={8} step={1} value={p.octaves}
        onChange={(v) => setP((x) => ({ ...x, octaves: v }))}>
        <Label>Octaves</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={1} maxValue={20} step={1} value={p.levels}
        onChange={(v) => setP((x) => ({ ...x, levels: v }))}>
        <Label>Contour levels</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={0.5} maxValue={20} step={0.5} value={p.sampleStep}
        onChange={(v) => setP((x) => ({ ...x, sampleStep: v }))}>
        <Label>Sample step (mm)</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={0} maxValue={5} step={0.1} value={p.simplifyMm}
        onChange={(v) => setP((x) => ({ ...x, simplifyMm: v }))}>
        <Label>Simplify (mm)</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <Separator />
      <div className="text-[10px] text-foreground-500">
        Pen: {penMm.toFixed(1)}mm · Stroke: {(PX_PER_MM * penMm).toFixed(1)}px
      </div>
    </div>
  );
}

// ── Wave properties ─────────────────────────────────────────────────

function WaveProps({ layerId }: { layerId: string }) {
  const replaceLayerItems = useLayersStore((s) => s.replaceLayerItems);
  const updateLayerParams = useLayersStore((s) => s.updateLayerParams);
  const penMm = useDocumentStore((s) => s.config.penTipWidth);
  const layers = useLayersStore((s) => s.layers);
  const layer = layers.find((l) => l.id === layerId);
  const mounted = useRef(false);

  const [p, setP] = useState<WaveParams>(() => {
    const stored = layer?.params;
    return stored && typeof stored.lines === "number"
      ? { ...defaultWaveParams(), ...stored }
      : defaultWaveParams();
  });

  useEffect(() => {
    const stored = layer?.params;
    if (stored && typeof stored.lines === "number") {
      setP({ ...defaultWaveParams(), ...stored });
    }
  }, [layer?.params]);

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }

    const allLayers = useLayersStore.getState().layers;
    let raster: RasterItem | null = null;
    for (const l of allLayers) {
      if (l.tool !== "import" || !l.visible) continue;
      const items = getLayerItems(l.id);
      const r = findRaster(items);
      if (r && r.image && r.image.complete) { raster = r; break; }
    }
    if (!raster) return;

    const canvas = document.createElement("canvas");
    canvas.width = raster.image.width;
    canvas.height = raster.image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(raster.image, 0, 0);
    const imageData = ctx.getImageData(0, 0, raster.image.width, raster.image.height);
    const source = ImageRasterSource.fromImageData(imageData);
    const pathData = generateWave(source, p);

    const sw = PX_PER_MM * penMm;
    const items = pathData.map((data) =>
      makePathItem(layerId, data.segments, data.closed, "#000000", sw),
    );
    replaceLayerItems(layerId, items);
    updateLayerParams(layerId, { ...p });
  }, [p]);

  return (
    <div className="flex flex-col gap-3 px-3 pb-3 pt-2">
      <NumberField minValue={10} maxValue={400} step={10} value={p.lines}
        onChange={(v) => setP((x) => ({ ...x, lines: v }))}>
        <Label>Lines</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={1} maxValue={10} step={1} value={p.xstep}
        onChange={(v) => setP((x) => ({ ...x, xstep: v }))}>
        <Label>X Step</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={1} maxValue={40} step={1} value={p.amplitude}
        onChange={(v) => setP((x) => ({ ...x, amplitude: v }))}>
        <Label>Amplitude</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={0.2} maxValue={0.8} step={0.01} value={p.frequency}
        onChange={(v) => setP((x) => ({ ...x, frequency: v }))}>
        <Label>Frequency</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={0} maxValue={100} step={5} value={p.blur}
        onChange={(v) => setP((x) => ({ ...x, blur: v }))}>
        <Label>Blur</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>

      <NumberField minValue={0} maxValue={5} step={0.1} value={p.simplifyMm}
        onChange={(v) => setP((x) => ({ ...x, simplifyMm: v }))}>
        <Label>Simplify (mm)</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
      </NumberField>
    </div>
  );
}

// ── Convert section (on import layers) ──────────────────────────────

function ConvertSection() {
  const addLayer = useLayersStore((s) => s.addLayer);
  const select = useSelectionStore((s) => s.select);
  const toggleVisible = useLayersStore((s) => s.toggleVisible);
  const setParentId = useLayersStore((s) => s.setParentId);
  const layers = useLayersStore((s) => s.layers);
  const penMm = useDocumentStore((s) => s.config.penTipWidth);

  const handleConvert = useCallback((tool: string) => {
    if (tool === "wave") {
      const importLayer = layers.find((l) => l.tool === "import" && l.visible);
      if (!importLayer) return;
      const items = getLayerItems(importLayer.id);
      const raster = findRaster(items);
      if (!raster || !raster.image || !raster.image.complete) return;

      const canvas = document.createElement("canvas");
      canvas.width = raster.image.width;
      canvas.height = raster.image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(raster.image, 0, 0);
      const imageData = ctx.getImageData(0, 0, raster.image.width, raster.image.height);
      const source = ImageRasterSource.fromImageData(imageData);
      const params = defaultWaveParams();
      const pathData = generateWave(source, params);

      const sw = PX_PER_MM * penMm;
      const pathItems = pathData.map((data) =>
        makePathItem("", data.segments, data.closed, "#000000", sw),
      );
      const dataUrl = canvas.toDataURL();
      addLayer(importLayer.name, "wave", pathItems, { ...params, _type: "wave", _imageData: dataUrl, _importLayerId: importLayer.id });
      select(useLayersStore.getState().layers[0].id);
      if (importLayer.visible) toggleVisible(importLayer.id);
      setParentId(importLayer.id, useLayersStore.getState().layers[0].id);
    }

    if (tool === "wave_spiral") {
      const importLayer = layers.find((l) => l.tool === "import" && l.visible);
      if (!importLayer) return;
      const items = getLayerItems(importLayer.id);
      const raster = findRaster(items);
      if (!raster || !raster.image || !raster.image.complete) return;

      const canvas = document.createElement("canvas");
      canvas.width = raster.image.width;
      canvas.height = raster.image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(raster.image, 0, 0);
      const imageData = ctx.getImageData(0, 0, raster.image.width, raster.image.height);
      const source = ImageRasterSource.fromImageData(imageData);
      const params = defaultWaveSpiralParams();
      const pathData = generateWaveSpiral(source, params);

      const sw = PX_PER_MM * penMm;
      const pathItems = pathData.map((data) =>
        makePathItem("", data.segments, data.closed, "#000000", sw),
      );
      const dataUrl = canvas.toDataURL();
      addLayer(importLayer.name, "wave_spiral", pathItems, { ...params, _type: "wave_spiral", _imageData: dataUrl, _importLayerId: importLayer.id });
      select(useLayersStore.getState().layers[0].id);
      if (importLayer.visible) toggleVisible(importLayer.id);
      setParentId(importLayer.id, useLayersStore.getState().layers[0].id);
    }
  }, [addLayer, select, toggleVisible, setParentId, layers]);

  return (
    <div className="flex flex-col gap-2 px-3 pb-4 pt-2">
      <p className="text-[10px] text-foreground-500">Pen: {penMm.toFixed(1)}mm</p>
      <div className="flex flex-wrap gap-1.5">
        {[
          { name: "Wave", tool: "wave", enabled: true, icon: <Waves className="w-3.5 h-3.5" /> },
          { name: "Wave Spiral", tool: "wave_spiral", enabled: true, icon: <Waves className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <Button key={t.tool} size="sm" variant="ghost" isDisabled={!t.enabled}
            onPress={() => handleConvert(t.tool)}>
            {t.icon} {t.name}
          </Button>
        ))}
      </div>
    </div>
  );
}

// ── Main Properties Panel ───────────────────────────────────────────

export default function PropertiesPanel({ layerId }: { layerId: string }) {
  const layers = useLayersStore((s) => s.layers);
  const select = useSelectionStore((s) => s.select);
  const layer = layers.find((l) => l.id === layerId);
  if (!layer) return null;

  const label =
    layer.tool === "spirograph" ? "Spirograph" :
    layer.tool === "topography" ? "Topography" :
    layer.tool === "wave" ? "Wave" :
    layer.tool === "wave_spiral" ? "Wave Spiral" :
    layer.tool === "import" ? "Import" : "Properties";

  return (
    <div className="flex flex-col">
      {layer.tool === "spirograph" && <SpirographProps layerId={layerId} key={layerId} />}
      {layer.tool === "topography" && <TopographyProps layerId={layerId} key={layerId} />}
      {layer.tool === "wave" && null}
      {layer.tool === "import" && null}
    </div>
  );
}
