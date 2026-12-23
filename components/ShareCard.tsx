"use client";
import { useEffect, useRef, useState } from "react";

const W = 1200;
const H = 630;

export interface Card {
  done: number;
  sent: number;
  types: number;
  allTypes: number;
  since: string;
  date: string;
}

/** Drawn in the browser. It carries counts only: no address, and no names of the apps verified. */
function draw(canvas: HTMLCanvasElement, c: Card) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const body = getComputedStyle(document.body).fontFamily;
  const heading = getComputedStyle(document.querySelector("h2") ?? document.body).fontFamily;
  const text = (s: string, x: number, y: number, size: number, weight = 400) => {
    g.font = `${weight} ${size}px ${weight > 400 ? heading : body}`;
    g.fillText(s, x, y);
  };
  g.fillStyle = "#1c1916";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff";
  g.strokeStyle = "#fff";
  g.lineWidth = 5;
  g.lineJoin = g.lineCap = "round";
  g.beginPath();
  [[72, 98], [88, 98], [97, 70], [112, 114], [123, 90], [129, 98], [144, 98]].forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!)));
  g.stroke();
  text("TaskPulse", 162, 106, 40, 650);
  text(`${c.types} of ${c.allTypes}`, 66, 292, 150, 600);
  text("Primus task types finished", 72, 352, 40);
  const step = (W - 144) / c.allTypes;
  for (let i = 0; i < c.allTypes; i++) {
    g.globalAlpha = i < c.types ? 1 : 0.25;
    g.fillRect(72 + i * step, 400, step - 6, 84);
  }
  g.globalAlpha = 1;
  text(c.sent ? `${c.done} of ${c.sent} tasks finished on Base since ${c.since}` : "Read from Primus’s public contract on Base", 72, 546, 32);
  text(`${c.date}. Unofficial community tool.`, 72, 588, 24);
}

export function ShareCard({ card }: { card: Card }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void document.fonts.ready.then(() => ref.current && draw(ref.current, card));
  }, [card]);
  const save = () =>
    ref.current?.toBlob((b) => {
      if (!b) return setFailed(true);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = "my-primus-tasks.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }, "image/png");
  return (
    <section className="card share-card">
      <h2>Share your progress</h2>
      <p>The picture shows counts only. Your address and the apps you verified are left out. It is made in your browser.</p>
      <canvas ref={ref} width={W} height={H} role="img" aria-label={`${card.types} of ${card.allTypes} Primus task types finished`} />
      <button type="button" className="plain" onClick={save}>Save picture</button>
      {failed && <p role="alert">Your browser could not make the picture. Take a screenshot instead.</p>}
    </section>
  );
}
