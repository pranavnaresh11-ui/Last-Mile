"use client";

import type Konva from "konva";
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Ellipse, Group, Image as KImage, Layer, Line, Path, Rect, RegularPolygon, Stage, Text, Transformer } from "react-konva";
import { PICTOGRAM_GRID, pictogram } from "./icons";
import { WATERMARK_TEXT, footerNotice, type DesignStatus } from "./link";
import { colorHex, type DesignElement, type DesignPage, type ImageElement, type MessageLink, type ShapeElement, type TextElement } from "./model";
import { displayText, konvaFontStyle, resolveFontStacks, safeLetterSpacing, type FontStacks } from "./render/fonts";
import { useImage } from "./render/images";
import type { StoredAsset } from "./storage";
import { useEditorStore } from "./store";
import { footerHeight } from "./templates";

export interface StudioCanvasHandle {
  exportCurrentPage: (mime: "image/png" | "image/jpeg", pixelRatio?: number) => string | null;
}

function ImageNode({
  el,
  asset,
  common,
}: {
  el: ImageElement;
  asset: StoredAsset | undefined;
  common: Record<string, unknown>;
}) {
  const img = useImage(asset?.src);
  if (!img) {
    return (
      <Rect
        {...common}
        width={el.width}
        height={el.height}
        fill="#1C1C21"
        stroke="#27272A"
        strokeWidth={1}
        cornerRadius={el.cornerRadius}
      />
    );
  }
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  const crop = {
    x: el.crop.left * nw,
    y: el.crop.top * nh,
    width: Math.max(1, (1 - el.crop.left - el.crop.right) * nw),
    height: Math.max(1, (1 - el.crop.top - el.crop.bottom) * nh),
  };
  return <KImage {...common} image={img} width={el.width} height={el.height} crop={crop} cornerRadius={el.cornerRadius} />;
}

function ShapeNode({ el, common }: { el: ShapeElement; common: Record<string, unknown> }) {
  const fill = colorHex(el.fill);
  const stroke = colorHex(el.stroke);
  const dash = el.dashed ? [8, 6] : undefined;
  if (el.shape === "ellipse") {
    return (
      <Group {...common} width={el.width} height={el.height}>
        <Ellipse x={el.width / 2} y={el.height / 2} radiusX={el.width / 2} radiusY={el.height / 2} fill={fill} stroke={stroke} strokeWidth={el.strokeWidth} dash={dash} />
      </Group>
    );
  }
  if (el.shape === "triangle") {
    const r = Math.min(el.width, el.height) / 2;
    return (
      <Group {...common} width={el.width} height={el.height}>
        <RegularPolygon x={el.width / 2} y={el.height / 2} sides={3} radius={r} fill={fill} stroke={stroke} strokeWidth={el.strokeWidth} dash={dash} />
      </Group>
    );
  }
  if (el.shape === "line") {
    return (
      <Group {...common} width={el.width} height={Math.max(el.height, 4)}>
        <Line points={[0, el.height / 2, el.width, el.height / 2]} stroke={stroke ?? "#FAFAFA"} strokeWidth={Math.max(1, el.strokeWidth)} dash={dash} lineCap="round" />
      </Group>
    );
  }
  return <Rect {...common} width={el.width} height={el.height} fill={fill} stroke={stroke} strokeWidth={el.strokeWidth} cornerRadius={el.cornerRadius} dash={dash} />;
}

function ElementNode({
  el,
  stacks,
  assets,
  isTopLevel,
  editingId,
  onSelect,
  onEdit,
  onDragEnd,
  onTransformEnd,
}: {
  el: DesignElement;
  stacks: FontStacks;
  assets: Record<string, StoredAsset>;
  isTopLevel: boolean;
  editingId: string | null;
  onSelect: (id: string, shift: boolean) => void;
  onEdit: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
  onTransformEnd: (id: string, node: Konva.Node) => void;
}) {
  if (el.hidden) return null;

  const interactive = isTopLevel && !el.locked;
  const common: Record<string, unknown> = {
    id: isTopLevel ? `el-${el.id}` : undefined,
    x: el.x,
    y: el.y,
    rotation: el.rotation,
    opacity: el.opacity,
    draggable: interactive,
    listening: isTopLevel,
    onClick: isTopLevel
      ? (e: Konva.KonvaEventObject<MouseEvent>) => {
          e.cancelBubble = true;
          onSelect(el.id, Boolean(e.evt.shiftKey));
        }
      : undefined,
    onTap: isTopLevel
      ? (e: Konva.KonvaEventObject<TouchEvent>) => {
          e.cancelBubble = true;
          onSelect(el.id, false);
        }
      : undefined,
    onDragEnd: interactive
      ? (e: Konva.KonvaEventObject<DragEvent>) => {
          onDragEnd(el.id, Math.round(e.target.x()), Math.round(e.target.y()));
        }
      : undefined,
    onTransformEnd: interactive
      ? (e: Konva.KonvaEventObject<Event>) => {
          onTransformEnd(el.id, e.target);
        }
      : undefined,
  };

  if (el.type === "text") {
    const text = displayText(el);
    const bg = colorHex(el.background);
    const fg = colorHex(el.color) ?? "#FAFAFA";
    return (
      <Group
        {...common}
        width={el.width}
        height={el.height}
        onDblClick={
          interactive
            ? (e) => {
                e.cancelBubble = true;
                onEdit(el.id);
              }
            : undefined
        }
      >
        {bg ? <Rect width={el.width} height={el.height} fill={bg} cornerRadius={4} /> : null}
        <Text
          text={editingId === el.id ? "" : text}
          x={el.padding}
          y={el.padding}
          width={Math.max(10, el.width - el.padding * 2)}
          height={Math.max(10, el.height - el.padding * 2)}
          fontFamily={stacks[el.font]}
          fontSize={el.fontSize}
          fontStyle={konvaFontStyle(el)}
          align={el.align}
          lineHeight={el.lineHeight}
          letterSpacing={safeLetterSpacing(text, el.letterSpacing)}
          fill={fg}
          wrap="word"
        />
      </Group>
    );
  }

  if (el.type === "shape") return <ShapeNode el={el} common={common} />;
  if (el.type === "image") return <ImageNode el={el} asset={assets[el.assetId]} common={common} />;

  if (el.type === "icon") {
    const pic = pictogram(el.icon);
    const sx = el.width / PICTOGRAM_GRID;
    const sy = el.height / PICTOGRAM_GRID;
    return (
      <Group {...common} width={el.width} height={el.height}>
        {pic ? (
          <Path
            data={pic.d}
            scaleX={sx}
            scaleY={sy}
            stroke={colorHex(el.color) ?? "#FAFAFA"}
            strokeWidth={el.strokeWidth}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}
      </Group>
    );
  }

  if (el.type === "path") {
    const sx = el.width / Math.max(1, el.viewWidth);
    const sy = el.height / Math.max(1, el.viewHeight);
    return (
      <Group {...common} width={el.width} height={el.height}>
        <Path
          data={el.d}
          scaleX={sx}
          scaleY={sy}
          fill={colorHex(el.fill)}
          opacity={el.fill ? el.fillOpacity : 1}
          stroke={colorHex(el.stroke)}
          strokeWidth={el.strokeWidth / Math.max(sx, sy, 0.01)}
          lineJoin="round"
        />
      </Group>
    );
  }

  if (el.type === "group") {
    return (
      <Group {...common} width={el.width} height={el.height}>
        {el.children.map((child) => (
          <ElementNode
            key={child.id}
            el={child}
            stacks={stacks}
            assets={assets}
            isTopLevel={false}
            editingId={null}
            onSelect={onSelect}
            onEdit={onEdit}
            onDragEnd={onDragEnd}
            onTransformEnd={onTransformEnd}
          />
        ))}
      </Group>
    );
  }
  return null;
}

export default function StudioCanvas({
  ref,
  page,
  status,
  link,
}: {
  ref?: React.Ref<StudioCanvasHandle>;
  page: DesignPage;
  status: DesignStatus;
  link: MessageLink | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const pageGroupRef = useRef<Konva.Group | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [stacks] = useState<FontStacks>(() => resolveFontStacks());

  const selection = useEditorStore((s) => s.selection);
  const editingId = useEditorStore((s) => s.editingId);
  const tool = useEditorStore((s) => s.tool);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const autoFit = useEditorStore((s) => s.autoFit);
  const fitNonce = useEditorStore((s) => s.fitNonce);
  const assets = useEditorStore((s) => s.assets);
  const select = useEditorStore((s) => s.select);
  const toggleSelect = useEditorStore((s) => s.toggleSelect);
  const setEditing = useEditorStore((s) => s.setEditing);
  const patchElement = useEditorStore((s) => s.patchElement);
  const setView = useEditorStore((s) => s.setView);

  // Measure container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ width: Math.max(300, el.clientWidth), height: Math.max(300, el.clientHeight) });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-fit page inside viewport
  useEffect(() => {
    if (!autoFit) return;
    const pad = 48;
    const zx = (size.width - pad * 2) / page.width;
    const zy = (size.height - pad * 2) / page.height;
    const nextZoom = Math.min(1, Math.max(0.15, Math.min(zx, zy)));
    const nextPan = {
      x: Math.round((size.width - page.width * nextZoom) / 2),
      y: Math.round((size.height - page.height * nextZoom) / 2),
    };
    setView({ zoom: nextZoom, pan: nextPan }, false);
  }, [autoFit, fitNonce, size.width, size.height, page.width, page.height, setView]);

  // Sync Konva Transformer with selection
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const nodes = selection
      .map((id) => stage.findOne(`#el-${id}`))
      .filter((n): n is Konva.Node => Boolean(n));
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  }, [selection, page.elements]);

  useImperativeHandle(ref, () => ({
    exportCurrentPage: (mime, pixelRatio = 2) => {
      const grp = pageGroupRef.current;
      const tr = trRef.current;
      if (!grp) return null;
      const prevNodes = tr ? tr.nodes() : [];
      if (tr) tr.nodes([]);
      const url = grp.toDataURL({
        mimeType: mime,
        quality: mime === "image/jpeg" ? 0.92 : undefined,
        pixelRatio,
        x: 0,
        y: 0,
        width: page.width,
        height: page.height,
      });
      if (tr) tr.nodes(prevNodes);
      return url;
    },
  }));

  const editingEl = useMemo(
    () => (editingId ? (page.elements.find((e): e is TextElement => e.id === editingId && e.type === "text") ?? null) : null),
    [editingId, page.elements],
  );

  const footH = footerHeight(page);
  const notice = footerNotice(link);
  const watermark = status.watermark !== "none" ? WATERMARK_TEXT[status.watermark] : null;
  const pageBg = colorHex(page.background) ?? "#09090B";

  const onSelect = (id: string, shift: boolean) => {
    if (shift) toggleSelect(id);
    else select([id]);
  };

  const onDragEnd = (id: string, x: number, y: number) => {
    patchElement(id, (e) => ({ ...e, x, y }));
  };

  const onTransformEnd = (id: string, node: Konva.Node) => {
    const sx = node.scaleX();
    const sy = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    patchElement(id, (e) => ({
      ...e,
      x: Math.round(node.x()),
      y: Math.round(node.y()),
      width: Math.max(16, Math.round(e.width * sx)),
      height: Math.max(16, Math.round(e.height * sy)),
      rotation: Math.round(node.rotation()),
    }));
  };

  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const factor = e.evt.deltaY > 0 ? 0.92 : 1.08;
    setView({ zoom: zoom * factor }, true);
  };

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-canvas select-none">
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        draggable={tool === "hand"}
        x={pan.x}
        y={pan.y}
        scaleX={zoom}
        scaleY={zoom}
        onWheel={onWheel}
        onDragEnd={(e) => {
          if (e.target === stageRef.current) setView({ pan: { x: Math.round(e.target.x()), y: Math.round(e.target.y()) } }, true);
        }}
        onMouseDown={(e) => {
          if (e.target === stageRef.current || e.target.name() === "page-bg") select([]);
        }}
      >
        <Layer>
          <Group ref={pageGroupRef} clipX={0} clipY={0} clipWidth={page.width} clipHeight={page.height}>
            <Rect name="page-bg" x={0} y={0} width={page.width} height={page.height} fill={pageBg} stroke="#27272A" strokeWidth={1} />
            {page.elements.map((el) => (
              <ElementNode
                key={el.id}
                el={el}
                stacks={stacks}
                assets={assets}
                isTopLevel
                editingId={editingId}
                onSelect={onSelect}
                onEdit={setEditing}
                onDragEnd={onDragEnd}
                onTransformEnd={onTransformEnd}
              />
            ))}

            {/* Mandatory UNOFFICIAL DRAFT footer notice on every page and export */}
            <Group listening={false} x={0} y={page.height - footH}>
              <Rect width={page.width} height={footH} fill="#121215" opacity={0.94} />
              <Line points={[0, 0, page.width, 0]} stroke="#F59E0B" strokeWidth={1.5} />
              <Text
                text={notice}
                x={12}
                y={Math.max(4, Math.round((footH - 12) / 2))}
                width={page.width - 24}
                fontSize={10}
                fontFamily={stacks.mono}
                fill="#F59E0B"
                wrap="none"
                ellipsis
              />
            </Group>

            {/* Mandatory diagonal watermark whenever not checked or not human-approved */}
            {watermark ? (
              <Group listening={false} x={page.width / 2} y={page.height / 2} rotation={-28}>
                <Text
                  text={watermark}
                  x={-page.width * 0.6}
                  y={-22}
                  width={page.width * 1.2}
                  align="center"
                  fontSize={Math.max(24, Math.round(page.width * 0.042))}
                  fontFamily={stacks.mono}
                  fontStyle="700"
                  fill="#EF4444"
                  opacity={0.22}
                />
              </Group>
            ) : null}
          </Group>

          <Transformer
            ref={trRef}
            borderStroke="#F97316"
            anchorStroke="#F97316"
            anchorFill="#09090B"
            anchorSize={8}
            rotateEnabled
            boundBoxFunc={(oldBox, newBox) => (newBox.width < 16 || newBox.height < 16 ? oldBox : newBox)}
          />
        </Layer>
      </Stage>

      {/* Inline text editor overlay when double-clicking a text box */}
      {editingEl ? (
        <textarea
          autoFocus
          value={editingEl.text}
          onChange={(e) => patchElement(editingEl.id, (el) => (el.type === "text" ? { ...el, text: e.target.value } : el), { coalesce: `text:${editingEl.id}` })}
          onBlur={() => setEditing(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(null);
          }}
          style={{
            position: "absolute",
            left: pan.x + editingEl.x * zoom,
            top: pan.y + editingEl.y * zoom,
            width: Math.max(120, editingEl.width * zoom),
            height: Math.max(48, editingEl.height * zoom),
            fontSize: Math.max(12, editingEl.fontSize * zoom),
            lineHeight: editingEl.lineHeight,
          }}
          className="z-20 resize-none rounded border-2 border-signal bg-canvas/95 p-1 text-ink outline-none"
        />
      ) : null}
    </div>
  );
}
