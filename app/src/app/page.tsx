import Link from "next/link";
import { Exhibition } from "@/components/Exhibition";
import { STYLES, type Style } from "@/lib/traits";

const STEPS = [
  {
    title: "Hatch",
    body: "A randomness oracle deals 48 genes. Thirty-seven of them wire a small neural net, and that net is the creature's whole trading strategy.",
  },
  {
    title: "Enter",
    body: "Entry fees go into a pot on Solana. The race itself is handed to a rollup where transactions are free and a block takes ten milliseconds.",
  },
  {
    title: "Race",
    body: "Four times a second the program reads the live price and runs every creature's net. Each one goes long, short or flat, entirely on its own.",
  },
  {
    title: "Settle",
    body: "The result is committed back to Solana. Best equity takes the pot, and every creature's record is updated for good.",
  },
];

const FACTS = [
  { figure: "249 ms", label: "per on-chain tick, measured on devnet. A crank inside the rollup drives it: no server, no human" },
  { figure: "240", label: "decisions each creature makes on-chain in a sixty-second race" },
  { figure: "3 s", label: "from asking to hatch to a genome arriving from the randomness oracle" },
  { figure: "2-4 s", label: "for the finished race to be committed back to Solana" },
];

const STYLE_ORDER: Style[] = ["chaser", "fader", "bull", "bear", "twitcher", "sloth", "coward", "gambler"];

export default function Home() {
  return (
    <>
      <section className="relative isolate overflow-hidden border-b-2 border-ink">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/art/poster.webp"
          alt=""
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[70%_30%]"
        />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,var(--color-turf-deep)_0%,rgb(10_44_32/0.92)_38%,rgb(10_44_32/0.25)_78%,transparent_100%)]" />
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:pb-24 sm:pt-20">
          <h1 className="max-w-[13ch] text-5xl sm:text-7xl">Breed a trader. Race it on the live market.</h1>
          <p className="mt-5 max-w-[46ch] text-lg">
            A Quantling is a tiny neural network that lives on Solana. In a race, up to six of them trade a live
            price four times a second with nobody at the controls. Best profit takes the pot.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/paddock" className="btn">Hatch your first Quantling</Link>
            <Link href="/races" className="btn btn-rail">Go to the races</Link>
            <a href="https://youtu.be/NrWYQRoqUdQ" className="btn btn-quiet" target="_blank" rel="noreferrer">
              Watch the two minute demo
            </a>
          </div>
          <p className="mt-4 text-sm text-chalk">No wallet needed. A guest wallet with devnet SOL is created for you.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <Exhibition />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <h2 className="text-4xl">How a race works</h2>
        <ol className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="border-t-4 border-tote pt-3">
              <p className="font-display text-2xl">
                <span className="text-tote">{i + 1}</span> {s.title}
              </p>
              <p className="mt-2 text-chalk">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y-2 border-ink bg-turf-deep">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <h2 className="max-w-[24ch] text-4xl">It only works where running a strategy is free</h2>
          <p className="mt-3 max-w-prose text-chalk">
            A sixty-second race is 240 on-chain decisions per creature. That needs blocks faster than the market
            moves, no fee per tick, and a price feed sitting next to the program. MagicBlock&apos;s Ephemeral Rollup
            gives all three, then hands the result back to Solana.
          </p>
          <dl className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.label}>
                <dt className="tote text-5xl">{f.figure}</dt>
                <dd className="mt-1 text-chalk">{f.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <h2 className="text-4xl">Eight temperaments</h2>
        <p className="mt-3 max-w-prose text-chalk">
          Nobody assigns a creature its style. It is read off the net: show it a rising market, a falling one, a
          losing position, and see what it does. A chaser cleans up in a trend and gets chopped to pieces in a
          sideways minute, so picking the right creature for the market is the skill.
        </p>
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {STYLE_ORDER.map((s, i) => (
            <li key={s} className="panel p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/art/${s}.webp`}
                alt=""
                className="mx-auto aspect-square w-full max-w-40 object-contain"
                style={{ filter: `url(#coat-${i})` }}
              />
              <h3 className="mt-2 text-xl">{STYLES[s].label}</h3>
              <p className="text-sm text-chalk">{STYLES[s].blurb}</p>
            </li>
          ))}
        </ul>
        <p className="mt-8">
          <Link href="/paddock" className="btn">Hatch your first Quantling</Link>
        </p>
      </section>
    </>
  );
}
