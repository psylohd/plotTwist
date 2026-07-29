import { useEffect, useRef, useState } from "react";
import { generateWave, defaultWaveParams } from "../engine/convert/wave";
import { ImageRasterSource } from "../engine/raster/source";
import testImageUrl from "../../testImageBWFace.jpg";
import type { PathData } from "../engine/types";

const PANEL_W = 560;
const PANEL_H = 700;
const GAP = 20;

export default function RasterDemo() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState("loading...");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const img = new Image();
    img.onload = () => {
      const dpr = window.devicePixelRatio || 1;
      const ROWS = 3;
      const CW = (PANEL_W + GAP) * 2 + GAP;
      const CH = ROWS * PANEL_H + (ROWS + 1) * GAP;

      canvas.width = CW * dpr;
      canvas.height = CH * dpr;
      canvas.style.width = CW + "px";
      canvas.style.height = CH + "px";

      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // BG
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, CW, CH);

      const tmp = document.createElement("canvas");
      tmp.width = img.naturalWidth;
      tmp.height = img.naturalHeight;
      tmp.getContext("2d")!.drawImage(img, 0, 0);
      const imageData = tmp.getContext("2d")!.getImageData(0, 0, tmp.width, tmp.height);
      const source = ImageRasterSource.fromImageData(imageData);

      const panels = [
        { x: GAP, y: GAP, label: "Squiggle — Default" },
        { x: GAP, y: GAP + PANEL_H + GAP, label: "Squiggle — High Amplitude" },
        { x: GAP, y: GAP + 2 * (PANEL_H + GAP), label: "Squiggle — Fine Detail" },
      ];

      for (const p of panels) {
        ctx.fillStyle = "#fafafa";
        ctx.strokeStyle = "#dddddd";
        ctx.lineWidth = 1;
        ctx.fillRect(p.x, p.y, PANEL_W, PANEL_H);
        ctx.strokeRect(p.x, p.y, PANEL_W, PANEL_H);

        ctx.fillStyle = "#666666";
        ctx.font = "11px sans-serif";
        ctx.fillText(p.label, p.x + 20, p.y - 4);
      }

      function drawPanel(pi: number, paths: PathData[], params: unknown) {
        const p = panels[pi];
        const availW = PANEL_W - 40;
        const availH = PANEL_H - 40;
        const s = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);

        // Faded source
        ctx.save();
        ctx.globalAlpha = 0.2;
        const iw = img.naturalWidth * s;
        const ih = img.naturalHeight * s;
        const ox = p.x + (PANEL_W - iw) / 2;
        const oy = p.y + (PANEL_H - ih) / 2;
        ctx.drawImage(img, ox, oy, iw, ih);
        ctx.restore();

        // Paths
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(s, s);
        ctx.strokeStyle = "#222222";
        ctx.lineWidth = 3.78 * 0.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (const pp of paths) {
          const seg = pp.segments;
          if (seg.length < 4) continue;
          ctx.beginPath();
          ctx.moveTo(seg[0], seg[1]);
          for (let i = 2; i < seg.length; i += 2) {
            ctx.lineTo(seg[i], seg[i + 1]);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      drawPanel(0, generateWave(source, defaultWaveParams()), null);

      {
        const wp = defaultWaveParams();
        wp.amplitude = 12;
        drawPanel(1, generateWave(source, wp), null);
      }

      {
        const wp = defaultWaveParams();
        wp.lines = 200;
        wp.xstep = 2;
        wp.amplitude = 4;
        drawPanel(2, generateWave(source, wp), null);
      }

      setStatus("ready");
    };

    img.onerror = () => setStatus("error loading image");
    img.src = testImageUrl.src;
  }, []);

  return (
    <div className="p-4">
      <div className="mb-2 text-sm text-foreground-500">{status}</div>
      <canvas ref={canvasRef} />
    </div>
  );
}
