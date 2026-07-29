import { Button, Separator, Tooltip } from "@heroui/react";
import { ArrowLeft } from "lucide-react";
import { useEffect, useCallback, useState } from "react";
import Workspace from "./Workspace";
import DocumentModal from "./DocumentModal";
import ImportPanel from "./toolbox/ImportPanel";
import SynthesisPanel from "./toolbox/SynthesisPanel";
import PropertiesPanel from "./toolbox/PropertiesPanel";
import LayersPanel from "./toolbox/LayersPanel";
import ConvertPanel from "./toolbox/ConvertPanel";
import { useSelectionStore } from "../store/selection";
import { useLayersStore, getLayerItems, restoreSnapshot, getLayerItemMap } from "../store/layers";
import { useDocumentStore } from "../store/document";
import { canUndo, canRedo, undo, redo, subscribe } from "../store/history";
import type { PathItem } from "../types/canvas";

const PX_PER_MM = 3.78;

function exportSVG(): string {
  const state = useLayersStore.getState();
  const config = useDocumentStore.getState().config;
  const w = config.orientation === "landscape" ? config.height : config.width;
  const h = config.orientation === "landscape" ? config.width : config.height;
  const pw = w * PX_PER_MM;
  const ph = h * PX_PER_MM;

  let paths = "";
  for (const layer of state.layers) {
    if (!layer.visible) continue;
    const items = getLayerItems(layer.id);
    for (const item of items) {
      if (!item.visible || item.type !== "path") continue;
      const p = item as PathItem;
      const seg = p.segments;
      if (seg.length < 4) continue;
      let d = `M${seg[0].toFixed(2)} ${seg[1].toFixed(2)}`;
      for (let i = 2; i < seg.length; i += 2) {
        d += `L${seg[i].toFixed(2)} ${seg[i + 1].toFixed(2)}`;
      }
      if (p.closed) d += "Z";
      paths += `<path d="${d}" stroke="${p.strokeColor}" stroke-width="${p.strokeWidth}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${p.opacity}" transform="translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${p.rotation.toFixed(2)}) scale(${p.scaleX.toFixed(4)} ${p.scaleY.toFixed(4)})"/>\n`;
    }
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pw.toFixed(0)}" height="${ph.toFixed(0)}" viewBox="0 0 ${pw.toFixed(0)} ${ph.toFixed(0)}">`,
    `<rect width="${pw.toFixed(0)}" height="${ph.toFixed(0)}" fill="#ffffff"/>`,
    paths,
    `</svg>`,
  ].join("\n");
}

export default function AppShell() {
  const selectedId = useSelectionStore((s) => s.selectedLayerId);
  const select = useSelectionStore((s) => s.select);
  const removeLayer = useLayersStore((s) => s.removeLayer);

  // Force re-render when history changes
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const handleUndo = useCallback(() => {
    const store = useLayersStore.getState();
    const snap = undo(store.layers, getLayerItemMap());
    if (snap) restoreSnapshot(snap.layers, snap.items);
  }, []);

  const handleRedo = useCallback(() => {
    const store = useLayersStore.getState();
    const snap = redo(store.layers, getLayerItemMap());
    if (snap) restoreSnapshot(snap.layers, snap.items);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && e.shiftKey) {
        e.preventDefault();
        handleRedo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "y") {
        e.preventDefault();
        handleRedo();
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        if (selectedId) removeLayer(selectedId);
      }
      if (e.key === "Escape") select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, removeLayer, select, handleUndo, handleRedo]);

  const handleExport = () => {
    const svg = exportSVG();
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "plottwist.svg";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-background">
      <div className="flex items-center justify-between px-4 py-2 border-b border-divider">
        <div className="flex items-center gap-1">
          <span className="text-sm font-semibold text-foreground mr-2">PlotTwist</span>
          <DocumentModal />
          <Separator orientation="vertical" className="h-5" />
          <Tooltip>
            <Tooltip.Trigger>
              <Button size="sm" variant="ghost" isIconOnly isDisabled={!canUndo()} onPress={handleUndo}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
              </Button>
            </Tooltip.Trigger>
            <Tooltip.Content>Undo (Ctrl+Z)</Tooltip.Content>
          </Tooltip>
          <Tooltip>
            <Tooltip.Trigger>
              <Button size="sm" variant="ghost" isIconOnly isDisabled={!canRedo()} onPress={handleRedo}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
              </Button>
            </Tooltip.Trigger>
            <Tooltip.Content>Redo (Ctrl+Shift+Z)</Tooltip.Content>
          </Tooltip>
        </div>
        <Tooltip>
          <Tooltip.Trigger>
            <Button size="sm" variant="ghost" isIconOnly onPress={handleExport}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </Button>
          </Tooltip.Trigger>
          <Tooltip.Content>Export SVG</Tooltip.Content>
        </Tooltip>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-64 border-r border-divider flex flex-col overflow-y-auto bg-default-50">
          <ImportPanel />
          <Separator />
          {selectedId && (
            <>
              <div className="px-3 py-2">
                <Button size="sm" variant="ghost" onPress={() => select(null)} className="justify-start gap-2 w-full text-xs">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </Button>
              </div>
              <Separator />
            </>
          )}
          <ConvertPanel />
          <Separator />
          {selectedId ? (
            <PropertiesPanel layerId={selectedId} />
          ) : (
            <SynthesisPanel />
          )}
          <div className="flex-1" />
          <LayersPanel />
        </aside>

        <main className="flex-1 relative">
          <Workspace />
        </main>
      </div>
    </div>
  );
}
