import { useCallback } from "react";
import { Button } from "@heroui/react";
import { Plus, Target, Mountain, Hexagon, Grid3X3, Wind, GitBranch } from "lucide-react";
import { defaultSpirographParams } from "../../engine/synthesis/spirograph";
import { generateTopography, defaultTopographyParams } from "../../engine/synthesis/topography";
import { useLayersStore, makePathItem } from "../../store/layers";
import { useSelectionStore } from "../../store/selection";
import { useDocumentStore } from "../../store/document";
import { effectiveDimensions } from "../../types/document";
import { useSpirographWorker } from "../../hooks/useSpirographWorker";

const PX_PER_MM = 3.78;

export default function SynthesisPanel() {
  const addLayer = useLayersStore((s) => s.addLayer);
  const select = useSelectionStore((s) => s.select);
  const config = useDocumentStore((s) => s.config);
  const { generate: workerGenerate } = useSpirographWorker();

  const handleAdd = useCallback(async (tool: string) => {
    const penMm = config.penTipWidth;
    const sw = PX_PER_MM * penMm;
    const dims = effectiveDimensions(config);

    if (tool === "spirograph") {
      const params = defaultSpirographParams();
      const raw = await workerGenerate(params);
      const len = raw.length;
      const closed = len >= 4 &&
        Math.hypot(raw[0] - raw[len - 2], raw[1] - raw[len - 1]) < 0.5;
      const path = makePathItem("", raw, closed, "#000000", sw, {
        x: (dims.width / 2) * PX_PER_MM,
        y: (dims.height / 2) * PX_PER_MM,
      });
      addLayer(
        `Spirograph ${params.outerRadius}/${params.wheels.map(w => w.radius).join("/")}`,
        "spirograph",
        [path],
        { ...params, _px: path.x, _py: path.y, _sx: 1, _sy: 1, _rot: 0 },
      );
      select(useLayersStore.getState().layers[0].id);
    } else if (tool === "topography") {
      const params = defaultTopographyParams();
      const paths = generateTopography(params, dims.width, dims.height);
      const items = paths.map((data) =>
        makePathItem("", data.segments, data.closed, "#000000", sw),
      );
      addLayer(`Topography ${params.noiseScale}mm/${params.levels}lv`, "topography", items, {
        ...params,
        _clipW: dims.width * PX_PER_MM,
        _clipH: dims.height * PX_PER_MM,
      });
      select(useLayersStore.getState().layers[0].id);
    }
  }, [addLayer, select, config, workerGenerate]);

  return (
    <div className="flex flex-col">
      <h3 className="text-[11px] font-semibold text-foreground-500 uppercase tracking-wider px-3 py-3">
        Generate
      </h3>
      <div className="flex flex-col px-2 pb-1 gap-0.5">
        <Button
          variant="ghost" size="sm"
          onPress={() => handleAdd("spirograph")}
          className="justify-start gap-3 px-2.5 h-9 text-[13px] font-normal text-foreground-600"
        >
          <Plus className="w-3.5 h-3.5 text-foreground-400" />
          <Target className="w-4 h-4 text-foreground-400" />
          Spirograph
        </Button>
        <Button
          variant="ghost" size="sm"
          onPress={() => handleAdd("topography")}
          className="justify-start gap-3 px-2.5 h-9 text-[13px] font-normal text-foreground-600"
        >
          <Plus className="w-3.5 h-3.5 text-foreground-400" />
          <Mountain className="w-4 h-4 text-foreground-400" />
          Topography
        </Button>
      </div>
      <div className="flex flex-col px-2 pb-1 gap-0.5 opacity-30 pointer-events-none">
        {[
          { name: "Voronoi", icon: <Hexagon className="w-4 h-4" /> },
          { name: "Maze", icon: <Grid3X3 className="w-4 h-4" /> },
          { name: "Flow Field", icon: <Wind className="w-4 h-4" /> },
          { name: "L-System", icon: <GitBranch className="w-4 h-4" /> },
        ].map((t) => (
          <Button key={t.name} variant="ghost" size="sm" isDisabled
            className="justify-start gap-3 px-2.5 h-9 text-[13px] font-normal text-foreground-600">
            <Plus className="w-3.5 h-3.5 text-foreground-400" />
            {t.icon}
            {t.name}
          </Button>
        ))}
      </div>
    </div>
  );
}
