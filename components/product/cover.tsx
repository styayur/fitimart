"use client";
import Image from "next/image";
import { useState } from "react";
import type { Product } from "@/types/marketplace";
import { draw } from "@/lib/value";

const inks = [
  ["#f2ebd6", "#e8a149", "#abb9a1", "#61887e", "#254d48"],
  ["#183a49", "#f3cc84", "#486078", "#305264", "#0f293b"],
  ["#f3dfcf", "#ce6a4a", "#d8aa91", "#974f44", "#512f39"],
  ["#e4e9de", "#d6a84b", "#b0c7c1", "#497778", "#214453"],
  ["#eae6ee", "#e39572", "#bab4c9", "#787393", "#343b63"],
  ["#efe9ce", "#cd7850", "#babc87", "#717f51", "#304e42"],
];
const motifs = [
  "tidal-atlas",
  "night-train",
  "memory-garden",
  "field-notes",
  "lunar-library",
  "seed-vault",
  "price-study",
  "open-studio",
  "paper-sun",
];

// Original vector prints, generated locally from stable product IDs.
function Print({ id }: { id: string }) {
  const h = draw("print", id);
  const known = motifs.indexOf(id);
  const n = known < 0 ? h % 9 : known;
  const [paper, sun, haze, mid, ink] =
    inks[known < 0 ? (h >>> 8) % inks.length : n % inks.length];
  const series = Array.from({ length: 18 }, (_, i) => i);
  return (
    <svg
      viewBox="0 0 480 300"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="480" height="300" fill={paper} />
      {known < 0 && h % 3 === 0 ? (
        <g>
          <circle cx="240" cy="150" r="112" fill={sun} />
          {series.map((i) => (
            <path
              key={i}
              d={`M0 ${130 + i * 11} Q110 ${50 + i * 10} 240 ${150 + i * 8} T480 ${110 + i * 10} V340H0Z`}
              fill={[mid, ink, haze][i % 3]}
            />
          ))}
        </g>
      ) : n === 0 || n === 1 || n === 4 ? (
        <>
          <circle
            cx={n === 1 ? 169 : 313}
            cy={98}
            r={n === 0 ? 63 : 48}
            fill={sun}
          />
          {n === 1 &&
            series.map((i) => (
              <circle
                key={i}
                cx={draw(id, String(i)) % 480}
                cy={i * 7}
                r={1 + (i % 3) / 3}
                fill={paper === "#183a49" ? "#fdf4dd" : ink}
              />
            ))}
          <path
            fill={haze}
            d="M0 120L45 99 83 119 111 103 149 138 197 119 240 153 284 127 336 146 407 96 480 120V300H0Z"
          />
          <path
            fill={mid}
            d="M0 82Q65 106 133 173T274 183Q382 133 480 152V300H0Z"
          />
          {n === 0 ? (
            <>
              <path fill={paper} d="M0 181H480V300H0Z" />
              {series.map((i) => (
                <path
                  key={i}
                  stroke={i % 2 ? haze : sun}
                  strokeWidth={2}
                  d={`M${210 + (draw(id, String(i)) % 90)} ${184 + i * 6}h${35 + i * 4}`}
                />
              ))}
            </>
          ) : null}
          <path
            fill={ink}
            d="M0 140Q72 155 112 189T245 233Q319 236 189 267L139 300H0ZM480 163Q359 185 326 210T480 220Z"
          />
          {n === 1 && (
            <g fill={ink}>
              <path d="M0 210h480v90H0z" />
              <rect x="143" y="178" width="212" height="37" rx="17" />
              {series.slice(0, 13).map((i) => (
                <rect
                  key={i}
                  x={158 + i * 14}
                  y="186"
                  width="8"
                  height="11"
                  fill={sun}
                />
              ))}
            </g>
          )}
          {n === 4 &&
            series.map((i) => (
              <rect
                key={i}
                x={i * 27}
                y={159 + Math.round(Math.sin(i) * 24)}
                width={24}
                height={175}
                fill={i % 2 ? ink : mid}
              />
            ))}
        </>
      ) : n === 2 || n === 5 ? (
        <g>
          <circle cx="236" cy="153" r="113" fill={haze} />
          {series.map((i) => (
            <ellipse
              key={i}
              cx="240"
              cy="90"
              rx={n === 2 ? 18 : 30}
              ry={n === 2 ? 76 : 53}
              fill={i % 3 ? mid : ink}
              transform={`rotate(${i * 20} 240 150)`}
              opacity=".84"
            />
          ))}
          <circle cx="240" cy="150" r={n === 5 ? 60 : 34} fill={sun} />
          <circle cx="240" cy="150" r="18" fill={paper} />
        </g>
      ) : n === 3 || n === 7 ? (
        <g>
          <circle cx="145" cy="106" r="65" fill={sun} />
          {series.map((i) => (
            <path
              key={i}
              fill={[haze, mid, ink][i % 3]}
              d={`M${i * 29 - 30} 300v-${38 + (draw(id, String(i)) % 170)}l70 -39v245Z`}
            />
          ))}
          <path fill={paper} d="M289 300v-88a42 42 0 0 1 84 0v88Z" />
        </g>
      ) : (
        <g fill="none" strokeWidth="2">
          <circle cx="240" cy="150" r="91" fill={sun} />
          {series.map((i) => (
            <ellipse
              key={i}
              cx="240"
              cy="150"
              rx="174"
              ry={39 + i * 2}
              stroke={i % 3 ? ink : mid}
              transform={`rotate(${i * 10} 240 150)`}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

export function Cover({ product: p }: { product: Product }) {
  return <Artwork key={p.id + String(p.covers?.length)} product={p} />;
}

function Artwork({ product: p }: { product: Product }) {
  const [failed, fail] = useState(0);
  const covers = ["original", "open", "user"].flatMap(
    (kind) =>
      p.covers?.filter(
        (c) =>
          c.kind === kind &&
          c.source.trim() &&
          c.license.trim() &&
          (/^\/covers\/[\w-]+\.(png|webp|jpg)$/.test(c.src) ||
            /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(c.src)),
      ) ?? [],
  );
  const cover = covers[failed];
  return (
    <span className="print" aria-hidden="true">
      {cover ? (
        <Image
          unoptimized
          width={480}
          height={300}
          loading="lazy"
          alt=""
          src={
            cover.src.startsWith("/")
              ? (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + cover.src
              : cover.src
          }
          onError={() => fail((i) => i + 1)}
        />
      ) : p.id ? (
        <Print id={p.id} />
      ) : (
        p.name
      )}
    </span>
  );
}
