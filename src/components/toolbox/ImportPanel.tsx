import { useRef } from "react";
import { Button } from "@heroui/react";
import { useLayersStore, makeRasterItem } from "../../store/layers";
import { useDocumentStore } from "../../store/document";
import { effectiveDimensions } from "../../types/document";
import { PX_PER_MM } from "../../engine/constants";

export default function ImportPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const addLayer = useLayersStore((s) => s.addLayer);
  const config = useDocumentStore((s) => s.config);
  const dims = effectiveDimensions(config);

  const handleFile = async (file: File) => {
    let dataUrl: string;
    try {
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    } catch { return; }

    const img = new Image();
    img.onload = () => {
      const docPxW = dims.width * PX_PER_MM;
      const docPxH = dims.height * PX_PER_MM;
      const scale = Math.min(
        (docPxW * 0.8) / img.width,
        (docPxH * 0.8) / img.height,
      );
      const raster = makeRasterItem("", img, {
        x: docPxW / 2,
        y: docPxH / 2,
        scaleX: scale,
        scaleY: scale,
      });
      addLayer(file.name, "import", [raster], { imageData: dataUrl });
    };
    img.src = dataUrl;
  };

  return (
    <div className="flex flex-col px-3 py-3">
      <input ref={fileRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
      <Button size="sm" variant="ghost" onPress={() => fileRef.current?.click()}>
        Import image
      </Button>
    </div>
  );
}
