import { INPUT_NAMES, N_HID, N_IN, OUT_BIAS, OUT_W } from "@/lib/sim";

/**
 * The creature's net, drawn from its genome: eight inputs, four hidden
 * neurons, one output. Line weight is the strength of a connection; green
 * pushes toward long, red toward short.
 */
export function Brain({ genome }: { genome: ArrayLike<number> }) {
  const inX = 172;
  const hidX = 318;
  const outX = 430;
  const inY = (i: number) => 24 + i * 36;
  const hidY = (j: number) => 60 + j * 72;
  const outY = 168;
  const stroke = (w: number) => ({
    stroke: w >= 0 ? "#7CE08A" : "#E8452F",
    strokeWidth: 0.5 + (Math.abs(w) / 127) * 4,
    opacity: 0.15 + (Math.abs(w) / 127) * 0.8,
  });
  return (
    <svg viewBox="0 0 560 320" className="h-auto w-full" role="img" aria-label="Diagram of this creature's neural network">
      {Array.from({ length: N_HID }, (_, j) =>
        Array.from({ length: N_IN }, (_, i) => (
          <line key={`${i}-${j}`} x1={inX} y1={inY(i)} x2={hidX} y2={hidY(j)} {...stroke(genome[j * N_IN + i])} />
        )),
      )}
      {Array.from({ length: N_HID }, (_, j) => (
        <line key={j} x1={hidX} y1={hidY(j)} x2={outX} y2={outY} {...stroke(genome[OUT_W + j])} />
      ))}
      {INPUT_NAMES.map((name, i) => (
        <g key={name}>
          <text x={inX - 14} y={inY(i) + 6} textAnchor="end" fontSize="18" fill="#F2EAD3">
            {name}
          </text>
          <circle cx={inX} cy={inY(i)} r="7" fill="#F2EAD3" stroke="#10201A" strokeWidth="2" />
        </g>
      ))}
      {Array.from({ length: N_HID }, (_, j) => (
        <circle key={j} cx={hidX} cy={hidY(j)} r="12" fill="#F2B01E" stroke="#10201A" strokeWidth="2" />
      ))}
      <circle cx={outX} cy={outY} r="16" fill={genome[OUT_BIAS] >= 0 ? "#7CE08A" : "#E8452F"} stroke="#10201A" strokeWidth="2" />
      <text x={outX + 26} y={outY - 2} fontSize="18" fill="#F2EAD3">Position</text>
      <text x={outX + 26} y={outY + 18} fontSize="15" fill="#A9C2B0">long or short</text>
    </svg>
  );
}
