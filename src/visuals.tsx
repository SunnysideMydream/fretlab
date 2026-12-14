import { memo, useEffect, useRef } from "react";
import { voicing } from "./music";
export const Cover = memo(function Cover({ id = 0 }: { id?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!,
      size = 320;
    const palette = [
      ["#57455e", "#fb9363", "#ffda89", "#361936"],
      ["#15153c", "#735de5", "#efadf5", "#101127"],
      ["#09445e", "#62c9c5", "#ffecbf", "#082937"],
      ["#943837", "#e56c51", "#ffbf6e", "#271833"],
    ][id % 4];
    let seed = id + 123;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const g = c.createLinearGradient(0, 0, 0, 230);
    g.addColorStop(0, palette[0]);
    g.addColorStop(0.58, palette[1]);
    g.addColorStop(1, palette[2]);
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    c.fillStyle = "#fff1ba";
    c.beginPath();
    c.arc(183, 129, 50, 0, 2 * Math.PI);
    c.fill();
    for (let i = 0; i < 70; i++) {
      c.fillStyle = "rgba(255,231,180,.09)";
      c.fillRect(rand() * 340 - 60, rand() * 180, rand() * 100, rand() * 3);
    }
    for (let k = 0; k < 6; k++) {
      c.fillStyle = palette[3];
      c.globalAlpha = 0.24 + k * 0.14;
      c.beginPath();
      c.moveTo(0, 320);
      let jitter = 0;
      for (let x = 0; x < 321; x++) {
        jitter = jitter * 0.93 + rand() * 5 - 2.5;
        const y =
          146 +
          k * 23 +
          Math.sin(x * 0.017 + id + k * 1.8) * 24 +
          Math.sin(x * 0.041 + k) * 8 +
          jitter;
        c.lineTo(x, y);
        if (k >= 4 && rand() < 0.66) {
          const h = rand() ** 3 * (k === 5 ? 63 : 28);
          for (let j = 0; j < 4; j++) {
            c.lineTo(x - h * 0.12, y - (j * h) / 5);
            c.lineTo(x, y - ((j + 2) * h) / 5);
            c.lineTo(x + h * 0.12, y - (j * h) / 5);
          }
          c.lineTo(x, y);
        }
      }
      c.lineTo(320, 320);
      c.fill();
    }
    const im = c.getImageData(0, 0, 320, 320);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = rand() * 29 - 14;
      for (let j = 0; j < 3; j++) im.data[i + j] += v;
    }
    c.putImageData(im, 0, 0);
  }, [id]);
  return <canvas className="cover" width="320" height="320" ref={ref} />;
});
export const Wave = memo(function Wave({
  levels,
  color,
  left,
  zoom,
}: {
  levels: Float32Array[];
  color: string;
  left: number;
  zoom: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    function draw() {
      if (!levels.length) return;
      const w = (canvas.width = Math.round(canvas.clientWidth * 2)),
        h = (canvas.height = canvas.clientHeight * 2),
        c = canvas.getContext("2d")!;
      const p = levels.findLast((l) => l.length / zoom > w) || levels[0],
        peak = Math.max(0.0001, ...levels.at(-1)!);
      c.fillStyle = color;
      for (let x = 0; x < w; x += 4) {
        let v = 0;
        const from = Math.floor((left + x / w / zoom) * p.length),
          to = Math.ceil((left + (x + 4) / w / zoom) * p.length);
        for (let i = from; i < to; i++) v = Math.max(v, p[i] || 0);
        const a = Math.max(1, h * 0.47 * (v / peak) ** 0.76);
        c.fillRect(x, h / 2 - a, 3.1, 2 * a);
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => observer.disconnect();
  }, [levels, color, left, zoom]);
  return <canvas ref={ref} className="wave" />;
});
export function Diagram({
  label,
  alt = false,
}: {
  label: string;
  alt?: boolean;
}) {
  const v = voicing(label, alt),
    base = Math.max(1, Math.max(...v) - 3);
  const shapes: Record<string, string> = {
    C: "032010",
    D: "000132",
    E: "023100",
    G: "320004",
    A: "001230",
    Am: "002310",
    Em: "023000",
    Dm: "000231",
  };
  return (
    <svg
      className="diagram"
      viewBox="0 0 132 135"
      role="img"
      aria-label={label + " frets " + v.join(" ")}
    >
      {v.length > 0 &&
        Array.from({ length: 5 }, (_, i) => (
          <path
            key={i}
            d={"M16 " + (24 + i * 24) + "h100"}
            stroke="#858997"
            strokeWidth={i === 0 && base === 1 ? 4 : 1}
          />
        ))}
      {base > 1 && (
        <text x="1" y="39" fill="white" fontSize="10">
          {base}
        </text>
      )}
      {v.map((n, i) => (
        <g key={i} transform={"translate(" + (16 + 20 * i) + " 0)"}>
          <path d="M0 24v96" stroke="#858997" />
          {n < 1 ? (
            <text textAnchor="middle" y="15" fill="#d1d5dc" fontSize="15">
              {n ? "×" : "○"}
            </text>
          ) : (
            <g transform={"translate(0 " + (36 + (n - base) * 24) + ")"}>
              <circle r="9" fill="var(--mint)" />
              <text textAnchor="middle" y="4" fill="#101710" fontSize="11">
                {(!alt && shapes[label]?.[i]) ||
                  (n === Math.min(...v.filter((v) => v > 0))
                    ? 1
                    : n === Math.max(...v)
                      ? i === 3
                        ? 4
                        : 3
                      : 2)}
              </text>
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}
