import { Target, Image, AudioLines } from "lucide-react";
import { useLayersStore } from "../../store/layers";
import { useSelectionStore } from "../../store/selection";

const ICON_CLS = "w-3.5 h-3.5 shrink-0";

export default function LayersPanel() {
  const layers = useLayersStore((s) => s.layers);
  const removeLayer = useLayersStore((s) => s.removeLayer);
  const toggleVisible = useLayersStore((s) => s.toggleVisible);
  const setParentId = useLayersStore((s) => s.setParentId);
  const reorder = useLayersStore((s) => s.reorder);
  const selectedId = useSelectionStore((s) => s.selectedLayerId);
  const select = useSelectionStore((s) => s.select);

  // Only show root layers (no parentId)
  const rootLayers = layers.filter((l) => !l.parentId);
  // Map: parent layer id -> array of child layers
  const childrenByParent = new Map<string, typeof layers>();
  for (const l of layers) {
    if (l.parentId) {
      const arr = childrenByParent.get(l.parentId);
      if (arr) arr.push(l);
      else childrenByParent.set(l.parentId, [l]);
    }
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between px-3 py-3">
        <h3 className="text-[11px] font-semibold text-foreground-500 uppercase tracking-wider">
          Layers
        </h3>
        {rootLayers.length > 0 && (
          <span className="text-[10px] text-foreground-500 tabular-nums bg-default px-1.5 py-0.5 rounded-md">
            {rootLayers.length}
          </span>
        )}
      </div>

      {rootLayers.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-3 pb-6 pt-2 text-center">
          <svg
            width="32"
            height="32"
            viewBox="0 0 16 16"
            fill="none"
            className="text-foreground-300"
          >
            <rect
              x="2"
              y="1"
              width="12"
              height="14"
              rx="1"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <rect
              x="3.5"
              y="2.5"
              width="9"
              height="11"
              rx="0.5"
              stroke="currentColor"
              strokeWidth="1"
            />
            <path
              d="M10 5H5.5M8 7H5.5"
              stroke="currentColor"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </svg>
          <p className="text-[10px] text-foreground-500 leading-relaxed max-w-[180px]">
            Generate or import content to see layers here
          </p>
        </div>
      ) : (
        <div className="flex flex-col px-2 pb-2">
          {rootLayers.map((layer, i) => {
            const isSelected = selectedId === layer.id;
            const children = childrenByParent.get(layer.id);
            return (
              <div
                key={layer.id}
                draggable
                onClick={() =>
                  select(selectedId === layer.id ? null : layer.id)
                }
                onDragStart={(e) => {
                  const actualIdx = layers.findIndex(l => l.id === layer.id);
                  e.dataTransfer.setData("text/plain", String(actualIdx));
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = parseInt(
                    e.dataTransfer.getData("text/plain"),
                  );
                  const to = layers.findIndex(l => l.id === layer.id);
                  if (!isNaN(from) && !isNaN(to) && from !== to) reorder(from, to);
                }}
                className={`group flex items-center gap-2 px-2 py-2 rounded-lg text-xs transition-all cursor-pointer border ${
                  isSelected
                    ? "border-primary/50 bg-primary/10"
                    : "border-transparent hover:border-divider hover:bg-default/30"
                }`}
              >
                {/* Drag handle */}
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="shrink-0 text-foreground-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab"
                >
                  <circle cx="6" cy="4" r="1" fill="currentColor" />
                  <circle cx="10" cy="4" r="1" fill="currentColor" />
                  <circle cx="6" cy="8" r="1" fill="currentColor" />
                  <circle cx="10" cy="8" r="1" fill="currentColor" />
                  <circle cx="6" cy="12" r="1" fill="currentColor" />
                  <circle cx="10" cy="12" r="1" fill="currentColor" />
                </svg>
                {/* Type icon */}
                <span className="text-foreground-400">
                  {children ? (
                    <AudioLines className={ICON_CLS} />
                  ) : layer.tool === "spirograph" ? (
                    <Target className={ICON_CLS} />
                  ) : layer.tool === "import" ? (
                    <Image className={ICON_CLS} />
                  ) : layer.tool === "wave" ? (
                    <AudioLines className={ICON_CLS} />
                  ) : layer.tool === "sketchy" ? (
                    <AudioLines className={ICON_CLS} />
                  ) : layer.tool === "crossed" ? (
                    <AudioLines className={ICON_CLS} />
                  ) : layer.tool === "spiral" ? (
                    <AudioLines className={ICON_CLS} />
                  ) : layer.tool === "topography" ? (
                    <AudioLines className={ICON_CLS} />
                  ) : null}
                </span>

                {/* Name */}
                <span
                  className={`flex-1 truncate ${layer.visible ? "text-foreground" : "text-foreground-500"}`}
                >
                  {children ? children[0].name : layer.name}
                </span>

                {/* Visibility */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleVisible(layer.id);
                  }}
                  className="shrink-0 w-6 h-6 flex items-center justify-center rounded-md text-foreground-500 hover:text-foreground hover:bg-default opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  {layer.visible ? (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                    >
                      <path
                        d="M8 4C4.5 4 1.5 8 1.5 8s3 4 6.5 4 6.5-4 6.5-4-3-4-6.5-4z"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx="8"
                        cy="8"
                        r="2"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      />
                    </svg>
                  ) : (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                    >
                      <path
                        d="M2 2l12 12M6.5 3.5C7 3.3 7.5 3.2 8 3.2c3.5 0 6.5 4.8 6.5 4.8-.3.5-.8 1.2-1.5 1.9M4.5 5C3 6.4 1.5 8 1.5 8s3 4 6.5 4c.5 0 1-.1 1.5-.2"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                </button>

                {/* Delete */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (children) {
                      for (const child of children) {
                        setParentId(child.id, null);
                        if (!child.visible) toggleVisible(child.id);
                      }
                    }
                    removeLayer(layer.id);
                  }}
                  className="shrink-0 w-6 h-6 flex items-center justify-center rounded-md text-red-400 hover:text-red-300 hover:bg-red-400/10 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                  >
                    <path
                      d="M3 5h10M6 5V3h4v2M5 5l.5 8h5l.5-8"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
