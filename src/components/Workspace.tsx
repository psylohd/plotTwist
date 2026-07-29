import { useCallback, useEffect, useRef, useState } from "react";
import { Viewport } from "../viewport";
import { render, computeLayerBounds, type LayerRenderData, type SelectionRenderData } from "../renderer";
import type { CanvasItem, BBox, PathItem, GroupItem, RasterItem } from "../types/canvas";
import { useDocumentStore } from "../store/document";
import { useSelectionStore } from "../store/selection";
import { useLayersStore, getLayerItems, getLayerItemMap, restoreSynthesisLayers, restoreImportLayers, restoreConvertLayers } from "../store/layers";
import { pushHistory } from "../store/history";
import { effectiveDimensions } from "../types/document";

const PX_PER_MM = 3.78;
const HANDLE_RADIUS = 6;

type HandleKind = "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w" | "rotate";

// ---------------------------------------------------------------------------
// Workspace — main canvas component
// ---------------------------------------------------------------------------

export default function Workspace() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const vpRef = useRef(new Viewport());
  const rafRef = useRef(0);
  const config = useDocumentStore((s) => s.config);
  const selectedLayerId = useSelectionStore((s) => s.selectedLayerId);
  const layers = useLayersStore((s) => s.layers);

  // Interaction state
  const isPanning = useRef(false);
  const isDragging = useRef(false);
  const isResizing = useRef(false);
  const isRotating = useRef(false);
  const isSpace = useRef(false);
  const lastScreen = useRef({ x: 0, y: 0 });
  const handleKind = useRef<HandleKind | null>(null);
  const dragStartItems = useRef<Array<{ item: CanvasItem; startX: number; startY: number; startScaleX: number; startScaleY: number; startRotation: number }>>([]);
  const dragStartBounds = useRef<BBox | null>(null);
  const dragStartWorld = useRef({ x: 0, y: 0 });
  const dragLayerId = useRef<string | null>(null);
  /** Tracks clip dimensions for topography layers during live resize. */
  const topoClipRef = useRef<{ w: number; h: number } | null>(null);

  const docDims = effectiveDimensions(config);
  const docPxW = docDims.width * PX_PER_MM;
  const docPxH = docDims.height * PX_PER_MM;

  // Build render data from zustand layers
  const buildLayerData = useCallback((): LayerRenderData[] => {
    return layers.map((l) => {
      const data: LayerRenderData = {
        id: l.id,
        visible: l.visible,
        items: (getLayerItems(l.id) as CanvasItem[]) || [],
      };
      if (l.tool === "topography" && l.params) {
        const pp = l.params as Record<string, unknown>;
        const clipW = topoClipRef.current?.w ?? (pp._clipW as number) ?? docPxW;
        const clipH = topoClipRef.current?.h ?? (pp._clipH as number) ?? docPxH;
        data.clip = {
          x: (docPxW - clipW) / 2,
          y: (docPxH - clipH) / 2,
          w: clipW,
          h: clipH,
        };
      }
      return data;
    });
  }, [layers, docPxW, docPxH]);

  const getSelectionData = useCallback((): SelectionRenderData | null => {
    if (!selectedLayerId) return null;
    const items = getLayerItems(selectedLayerId) as CanvasItem[];
    if (items.length === 0) return null;
    const layer = layers.find((l) => l.id === selectedLayerId);
    let bounds: BBox | null;
    if (layer?.tool === "topography" && layer.params) {
      const pp = layer.params as Record<string, unknown>;
      const clipW = topoClipRef.current?.w ?? (pp._clipW as number) ?? docPxW;
      const clipH = topoClipRef.current?.h ?? (pp._clipH as number) ?? docPxH;
      bounds = {
        x: (docPxW - clipW) / 2,
        y: (docPxH - clipH) / 2,
        width: clipW,
        height: clipH,
      };
    } else {
      bounds = computeLayerBounds(items);
    }
    if (!bounds) return null;
    // Expand for handle clearance
    bounds.x -= 4;
    bounds.y -= 4;
    bounds.width += 8;
    bounds.height += 8;
    return { bounds, items };
  }, [selectedLayerId, layers, docPxW, docPxH]);

  // ---- Render loop ----
  const doRender = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const vp = vpRef.current;
    vp.width = canvas.width / (window.devicePixelRatio || 1);
    vp.height = canvas.height / (window.devicePixelRatio || 1);
    render(ctx, vp, buildLayerData(), getSelectionData(), {
      width: docPxW,
      height: docPxH,
    });
  }, [buildLayerData, getSelectionData, docPxW, docPxH]);

  // Keep latest doRender in a ref so rAF callbacks never use stale closures.
  const doRenderRef = useRef(doRender);
  doRenderRef.current = doRender;
  const scheduleRender = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      doRenderRef.current();
    });
  }, []);

  // Initial render and resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Center viewport on document
      vpRef.current.centerX = docPxW / 2;
      vpRef.current.centerY = docPxH / 2;
      doRender();
    };

    resize();
    window.addEventListener("resize", resize);

    // Restore persisted layers
    restoreImportLayers();
    restoreSynthesisLayers();
    restoreConvertLayers();
    const unsubHydrate = useLayersStore.persist.onFinishHydration(() => {
      restoreImportLayers();
      restoreSynthesisLayers();
      restoreConvertLayers();
    });

    return () => {
      window.removeEventListener("resize", resize);
      unsubHydrate();
      cancelAnimationFrame(rafRef.current);
    };
  }, [doRender]);

  // Re-render when layers or selection change
  useEffect(() => {
    scheduleRender();
  }, [layers, selectedLayerId, config, scheduleRender]);

  // ---- Hit testing ----
  const hitHandle = useCallback((sx: number, sy: number, sel: SelectionRenderData): HandleKind | null => {
    const vp = vpRef.current;
    const b = sel.bounds;
    const hr = (HANDLE_RADIUS + 6) / vp.zoom;

    // Rotate handle
    const cx = b.x + b.width / 2;
    const ry = b.y - 20 / vp.zoom;
    if (Math.hypot(sx - cx, sy - ry) <= (HANDLE_RADIUS * 1.5 + 8) / vp.zoom) return "rotate";

    // 8 resize handles
    const positions: [HandleKind, number, number][] = [
      ["nw", b.x, b.y],
      ["n",  cx, b.y],
      ["ne", b.x + b.width, b.y],
      ["e",  b.x + b.width, b.y + b.height / 2],
      ["se", b.x + b.width, b.y + b.height],
      ["s",  cx, b.y + b.height],
      ["sw", b.x, b.y + b.height],
      ["w",  b.x, b.y + b.height / 2],
    ];
    for (const [kind, hx, hy] of positions) {
      if (Math.hypot(sx - hx, sy - hy) <= hr) return kind;
    }
    return null;
  }, []);

  const hitTestItems = useCallback((wx: number, wy: number): CanvasItem | null => {
    // Check top-to-bottom (layers[0] is topmost)
    for (const layer of layers) {
      if (!layer.visible) continue;
      const items = getLayerItems(layer.id) as CanvasItem[];
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (!item.visible) continue;
        // Simple bounds check
        const ib = computeLayerBounds([item]);
        if (!ib) continue;
        const margin = 4;
        if (
          wx >= ib.x - margin && wx <= ib.x + ib.width + margin &&
          wy >= ib.y - margin && wy <= ib.y + ib.height + margin
        ) {
          return item;
        }
      }
    }
    return null;
  }, [layers]);

  // ---- Mouse handlers ----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width > 0) {
      vpRef.current.width = canvas.width / dpr;
      vpRef.current.height = canvas.height / dpr;
    }

    const vp = () => vpRef.current;

    const getScreen = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 1 || (e.button === 0 && isSpace.current)) {
        isPanning.current = true;
        lastScreen.current = getScreen(e);
        canvas.style.cursor = "grabbing";
        return;
      }
      if (e.button !== 0) return;

      const pos = getScreen(e);
      const world = vp().screenToWorld(pos.x, pos.y);
      const sel = getSelectionData();

      if (sel) {
        const h = hitHandle(world.x, world.y, sel);
        if (h === "rotate") {
          pushHistory(useLayersStore.getState().layers, getLayerItemMap());
          isRotating.current = true;
          dragLayerId.current = selectedLayerId!;
          lastScreen.current = pos;
          dragStartWorld.current = world;
          const items = getLayerItems(selectedLayerId!) as CanvasItem[];
          dragStartItems.current = items.map((it) => ({
            item: it, startX: it.x, startY: it.y,
            startScaleX: it.scaleX, startScaleY: it.scaleY, startRotation: it.rotation,
          }));
          canvas.style.cursor = "grabbing";
          return;
        }
        if (h) {
          pushHistory(useLayersStore.getState().layers, getLayerItemMap());
          isResizing.current = true;
          dragLayerId.current = selectedLayerId!;
          handleKind.current = h;
          lastScreen.current = pos;
          dragStartWorld.current = world;
          const items = getLayerItems(selectedLayerId!) as CanvasItem[];
          dragStartItems.current = items.map((it) => ({
            item: it, startX: it.x, startY: it.y,
            startScaleX: it.scaleX, startScaleY: it.scaleY, startRotation: it.rotation,
          }));
          dragStartBounds.current = { ...sel.bounds };
          setResizeCursor(h);
          return;
        }
      }

      const hit = hitTestItems(world.x, world.y);
      if (hit) {
        useSelectionStore.getState().select(hit.layerId);
        pushHistory(useLayersStore.getState().layers, getLayerItemMap());
        isDragging.current = true;
        dragLayerId.current = hit.layerId;
        lastScreen.current = pos;
        dragStartWorld.current = world;
        const items = getLayerItems(hit.layerId) as CanvasItem[];
        dragStartItems.current = items.map((it) => ({
          item: it, startX: it.x, startY: it.y,
          startScaleX: it.scaleX, startScaleY: it.scaleY, startRotation: it.rotation,
        }));
        canvas.style.cursor = "grabbing";
        return;
      }

      if (sel) {
        const sb = sel.bounds;
        if (world.x >= sb.x && world.x <= sb.x + sb.width &&
            world.y >= sb.y && world.y <= sb.y + sb.height) {
          pushHistory(useLayersStore.getState().layers, getLayerItemMap());
          isDragging.current = true;
          dragLayerId.current = selectedLayerId!;
          lastScreen.current = pos;
          dragStartWorld.current = world;
          const items = getLayerItems(selectedLayerId!) as CanvasItem[];
          dragStartItems.current = items.map((it) => ({
            item: it, startX: it.x, startY: it.y,
            startScaleX: it.scaleX, startScaleY: it.scaleY, startRotation: it.rotation,
          }));
          canvas.style.cursor = "grabbing";
          return;
        }
      }

      useSelectionStore.getState().select(null);
    };

    const setResizeCursor = (kind: HandleKind) => {
      canvas.style.cursor = `${kind}-resize`;
    };

    const onMouseMove = (e: MouseEvent) => {
      const pos = getScreen(e);
      const world = vp().screenToWorld(pos.x, pos.y);
      const lid = dragLayerId.current;

      // Cursor updates (idle)
      if (!isPanning.current && !isDragging.current && !isResizing.current && !isRotating.current) {
        if (isSpace.current) {
          canvas.style.cursor = "grab";
        } else {
          const sel = getSelectionData();
          if (sel) {
            const h = hitHandle(world.x, world.y, sel);
            if (h === "rotate") canvas.style.cursor = "grabbing";
            else if (h) setResizeCursor(h);
            else if (hitTestItems(world.x, world.y)) canvas.style.cursor = "pointer";
            else canvas.style.cursor = "default";
          } else {
            canvas.style.cursor = hitTestItems(world.x, world.y) ? "pointer" : "default";
          }
        }
      }

      // Pan
      if (isPanning.current) {
        vp().pan(pos.x - lastScreen.current.x, pos.y - lastScreen.current.y);
        lastScreen.current = pos;
        doRenderRef.current();
        return;
      }

      // Rotate
      if (isRotating.current && lid) {
        const sel = getSelectionData();
        if (!sel) { isRotating.current = false; return; }
        const cx = sel.bounds.x + sel.bounds.width / 2;
        const cy = sel.bounds.y + sel.bounds.height / 2;
        const sa = Math.atan2(dragStartWorld.current.y - cy, dragStartWorld.current.x - cx);
        const ca = Math.atan2(world.y - cy, world.x - cx);
        const dd = (ca - sa) * (180 / Math.PI);
        const items = getLayerItems(lid) as CanvasItem[];
        for (const { item, startRotation } of dragStartItems.current) {
          const it = items.find((i) => i.id === item.id);
          if (it) it.rotation = startRotation + dd;
        }
        lastScreen.current = pos;
        doRenderRef.current();
        return;
      }

      // Resize
      if (isResizing.current && handleKind.current && dragStartBounds.current && lid) {
        const k = handleKind.current;
        const sb = dragStartBounds.current;
        const layer = layers.find((l) => l.id === lid);

        if (layer?.tool === "topography") {
          // Clip-mask resize: compute new clip dimensions from handle position.
          const pad = 4;
          const origClipX = sb.x + pad;
          const origClipY = sb.y + pad;
          const origClipW = sb.width - pad * 2;
          const origClipH = sb.height - pad * 2;
          let newW = origClipW;
          let newH = origClipH;
          if (k.includes("e")) newW = world.x - origClipX;
          if (k.includes("w")) newW = (origClipX + origClipW) - world.x;
          if (k.includes("s")) newH = world.y - origClipY;
          if (k.includes("n")) newH = (origClipY + origClipH) - world.y;
          const minPx = 20;
          newW = Math.max(minPx, Math.min(docPxW, newW));
          newH = Math.max(minPx, Math.min(docPxH, newH));
          if (k.length === 2 && !e.ctrlKey && !e.metaKey) {
            const ratio = origClipW / (origClipH || 1);
            if (k.includes("e") || k.includes("w")) newH = newW / ratio;
            else newW = newH * ratio;
            newH = Math.max(minPx, Math.min(docPxH, newH));
            newW = Math.max(minPx, Math.min(docPxW, newW));
          }
          topoClipRef.current = { w: newW, h: newH };
          lastScreen.current = pos;
          doRenderRef.current();
          return;
        }

        let sx = 1, sy = 1;
        if (k.includes("e")) sx = (world.x - sb.x) / sb.width;
        if (k.includes("w")) sx = (sb.x + sb.width - world.x) / sb.width;
        if (k.includes("s")) sy = (world.y - sb.y) / sb.height;
        if (k.includes("n")) sy = (sb.y + sb.height - world.y) / sb.height;
        const ms = 5 / Math.min(sb.width || 1, sb.height || 1);
        sx = Math.max(ms, sx); sy = Math.max(ms, sy);
        if (k.length === 2 && !e.ctrlKey && !e.metaKey) {
          const u = Math.abs(sx) > Math.abs(sy) ? sx : sy;
          sx = u; sy = u;
        }
        const items = getLayerItems(lid) as CanvasItem[];
        for (const { item, startScaleX, startScaleY } of dragStartItems.current) {
          const it = items.find((i) => i.id === item.id);
          if (it) {
            it.scaleX = startScaleX * (isNaN(sx) ? 1 : sx);
            it.scaleY = startScaleY * (isNaN(sy) ? 1 : sy);
          }
        }
        lastScreen.current = pos;
        doRenderRef.current();
        return;
      }

      // Drag
      if (isDragging.current && lid) {
        const dx = world.x - dragStartWorld.current.x;
        const dy = world.y - dragStartWorld.current.y;
        const items = getLayerItems(lid) as CanvasItem[];
        for (const { item, startX, startY } of dragStartItems.current) {
          const it = items.find((i) => i.id === item.id);
          if (it) { it.x = startX + dx; it.y = startY + dy; }
        }
        lastScreen.current = pos;
        doRenderRef.current();
        return;
      }
    };


    const onMouseUp = () => {
      // Persist current transform to layer params
      if (dragLayerId.current) {
        const store = useLayersStore.getState();
        const layer = store.layers.find((l) => l.id === dragLayerId.current);
        if (layer?.tool === "topography" && topoClipRef.current) {
          store.updateLayerParams(dragLayerId.current, {
            ...layer.params,
            _clipW: topoClipRef.current.w,
            _clipH: topoClipRef.current.h,
          });
          topoClipRef.current = null;
        } else {
          const items = getLayerItems(dragLayerId.current) as CanvasItem[];
          if (items.length > 0 && layer) {
            const it = items[0];
            store.updateLayerParams(dragLayerId.current, {
              ...layer.params,
              _px: it.x, _py: it.y,
              _sx: it.scaleX, _sy: it.scaleY,
              _rot: it.rotation,
            });
          }
        }
      }

      isPanning.current = false;
      isDragging.current = false;
      isResizing.current = false;
      isRotating.current = false;
      dragLayerId.current = null;
      handleKind.current = null;
      dragStartItems.current = [];
      dragStartBounds.current = null;
      if (canvas) {
        canvas.style.cursor = isSpace.current ? "grab" : "default";
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      vp().zoomAt(e.offsetX, e.offsetY, delta);
      scheduleRender();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        isSpace.current = true;
        canvas.style.cursor = "grab";
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        isSpace.current = false;
        if (!isPanning.current) canvas.style.cursor = "default";
      }
    };

    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("mouseup", onMouseUp);
    canvas.addEventListener("mouseleave", onMouseUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    return () => {
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("mouseleave", onMouseUp);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [hitHandle, hitTestItems, getSelectionData, scheduleRender, selectedLayerId]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#f0f0f0]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
      />
    </div>
  );
}
