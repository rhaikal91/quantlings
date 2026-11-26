# Quantlings

**Breed a trader. Race it on the live market.**

A Quantling is a creature whose DNA is a trading strategy: 37 of its 48 genes are the weights of a small
neural net stored on Solana. In a race, up to six of them trade a live price four times a second inside
a MagicBlock Ephemeral Rollup, with nobody at the controls. Best equity at the finish takes the pot, and
every creature's record is written on-chain.

| | |
| --- | --- |
| Play | **https://quantlings.vercel.app** (devnet, no wallet needed) |
| Demo video | **https://youtu.be/NrWYQRoqUdQ** (2 minutes) |
| Program | [`Lpv4K8Yb6EqKd5dFqF6dwnbNvGSqiceqPLLe3NYDc45`](https://explorer.solana.com/address/Lpv4K8Yb6EqKd5dFqF6dwnbNvGSqiceqPLLe3NYDc45?cluster=devnet) on Solana devnet |
| Built for | MagicBlock Solana Blitz V10, "Entertainment Finance" |

[![Watch the demo on YouTube](docs/demo-thumb.jpg)](https://youtu.be/NrWYQRoqUdQ)

![A live race](docs/race-live.jpg)

| Home | A creature's page | Official result |
| --- | --- | --- |
| ![Home](docs/home.jpg) | ![Creature](docs/creature.jpg) | ![Result](docs/race-result.jpg) |

## Try it in two minutes

No wallet or faucet needed: the site creates a guest wallet in your browser and funds it with devnet SOL.

1. Open https://quantlings.vercel.app and choose **Hatch your first Quantling**. The genome arrives from
   the randomness oracle in about 3 seconds.
2. Go to **Races**, choose **Open race**, then enter your creature with the **Enter for ...** button.
3. Choose **Invite rivals** to fill the stalls from the house stable, and **Place bet** if you like.
4. Choose **Start the race** and watch. Every tick on the chart is a transaction inside the rollup.
5. At the finish the result is committed to Solana, the pot is paid and the creature's record updates.

A Solana wallet set to devnet (Phantom, Backpack, Solflare) also works through the connect button.

## Why this needs an Ephemeral Rollup

Most trading games put a human at the buy and sell buttons. Here the human is the breeder and the
strategy itself is the collectible, which only works if running a strategy is free and fast:

| What the game needs | What provides it |
| --- | --- |
| 240 on-chain decisions per creature in a 60 second race, with no fee per tick | Ephemeral Rollup: about 10 ms slots, zero-fee transactions |
| A price that moves between ticks, readable by the program | Pricing oracle updating feed accounts inside the rollup |
| A race that runs with no server and no player online | A crank scheduled inside the rollup calls `tick` every 250 ms |
| Genomes nobody can choose, including the owner | VRF: hatching and breeding are randomness callbacks |
| A result that pays out and lasts | One commit and undelegate back to Solana, then settlement on the base layer |

## How MagicBlock is used

| Primitive | Where | What it does here |
| --- | --- | --- |
| Ephemeral Rollup program | [`lib.rs` L127-L129](programs/quantlings/src/lib.rs#L127-L129) | `#[ephemeral]` on the program |
| Delegation | [`delegate_race`, L459-L484](programs/quantlings/src/lib.rs#L459-L484), accounts at [L916-L926](programs/quantlings/src/lib.rs#L916-L926) | Hands the `Race` account to an allowlisted rollup validator |
| Crank (scheduled task) | [`start_race`, L488-L535](programs/quantlings/src/lib.rs#L488-L535) | Records the start price and schedules `tick` on an interval, inside the rollup |
| Real-time execution | [`tick`, L541-L556](programs/quantlings/src/lib.rs#L541-L556) and [`race.rs`](programs/quantlings/src/race.rs) | Reads the price, runs every creature's net, appends to the on-chain history |
| Pricing oracle | [`oracle.rs`](programs/quantlings/src/oracle.rs) | Decodes and checks the feed account the rollup keeps updated |
| Commit and undelegate | [`finish_race`, L560-L573](programs/quantlings/src/lib.rs#L560-L573) | Commits the finished race to Solana and returns the account to the program |
| VRF request | [`hatch`, L153-L187](programs/quantlings/src/lib.rs#L153-L187) and [`breed`, L221-L277](programs/quantlings/src/lib.rs#L221-L277) | Asks the randomness oracle for 32 bytes on the base layer |
| VRF callback | [`hatch_callback`, L190-L198](programs/quantlings/src/lib.rs#L190-L198) and [`breed_callback`, L280-L290](programs/quantlings/src/lib.rs#L280-L290) | Turns the randomness into a genome; only the VRF program's identity may call it |
| Client | [`client.ts`](app/src/lib/chain/client.ts) | Two connections (base layer and rollup), delegation PDAs, waits for delegation and undelegation |

Not used: Private Ephemeral Rollups, private payments, session keys, BOLT.

## Account lifecycle

| Step | Instruction | Runs on | State |
| --- | --- | --- | --- |
| Create | `create_race`, then `join_race` and `place_bet` | Solana | `Race` is owned by the program; entry fees and bets sit in a `Vault` that is never delegated |
| Delegate | `delegate_race` | Solana | `Race` is owned by the delegation program; joining and betting stop |
| Execute | `start_race`, then `tick` up to 240 times | Rollup | The crank advances the race every 250 ms at no fee |
| Commit and undelegate | `finish_race` | Rollup, lands on Solana | `Race` returns to the program with the full history and final ranks |
| Settle | `settle_race`, `claim_bet`, `close_race` | Solana | Pot and bets are paid from the vault; creature records update; rent is returned |

Example transactions from a run on 26 Nov 2026:
[delegation](https://explorer.solana.com/tx/2CLUCFkdT9aHmP4oo5mahfDvfhfv9LawZgvh51ZpGAzsfnfYYYmXVjU5SKZeBWSCdtmq3Qyv2mwmHMaFba8X9FZH?cluster=devnet),
[commit and undelegate](https://explorer.solana.com/tx/hTh7NhaiqHRvEpipBRZLpiZhBSxTWVxBgzXkSoVrper2Qh6iuFxsMCnmYCEuUPQgcXkmGjUKqDaxK8WVAJxdD2o?cluster=devnet),
[VRF request](https://explorer.solana.com/tx/tpju1et4QCcBVmdW2KUQkM1XitLcFuU3yHTmoij1j4UuBKGpPszqH2jhfjdXDeVYu3VU4JMaUabytyPjoKauwx7?cluster=devnet),
[VRF callback](https://explorer.solana.com/tx/373Yjf9kYs83odAchVNZ4wLWk8SjmxYq7LNeTwFZPoBnvpsEbPmer7XBMir67NkePSs6ukkDsQXzBAWdzQmevgYg?cluster=devnet).

## Measured on devnet

Every figure comes from [`app/scripts/e2e.ts`](app/scripts/e2e.ts), which plays the whole loop with two
wallets against devnet and the `devnet-as` rollup. Runs were on 21 and 26 Nov 2026.

| What | Result |
| --- | --- |
| Tick rate, 120-tick race with a 250 ms interval | 249 ms per tick on both days, with no manual ticks |
| Tick rate, 40-tick races | 253 and 259 ms per tick, with no manual ticks |
| Rollup slot time | 9.8 and 9.9 ms |
| Fee on rollup transactions (`start_race`, `finish_race`) | 0 lamports |
| Hatch, from request to genome (VRF round trip) | 2.9 and 3.4 s |
| Breed, from request to child genome | 2.6 and 2.7 s |
| Commit and undelegate, from `finish_race` to the account back on Solana | 2.0 to 4.2 s over four runs |
| Rent held while a race exists (6,320-byte `Race` plus its `Vault`) | 0.0336 SOL, returned by `close_race` |

A fresh build of this repository matches the deployed program byte for byte
(sha256 `115122aa9abf1626cab30a645f814cbfc5358969bdda71dd5bdf31fe88528eed`, checked 26 Nov 2026).

## How a race works

1. **Hatch** (base layer). `hatch` creates an incubating creature and requests randomness. The VRF
   callback expands 32 random bytes into 48 genes. `breed` does the same for a child: each hidden neuron
   is inherited whole from one parent, then a few genes mutate.
2. **Enter** (base layer). `create_race` picks a price feed, length, leverage and entry fee. `join_race`
   copies the creature's genome into the race and moves the entry fee into a vault. `place_bet` backs a
   runner. Money never enters the rollup.
3. **Delegate and start**. `delegate_race` hands the race account to the rollup. `start_race` records the
   oracle price and schedules a crank.
4. **Race** (rollup). Every `tick` reads the oracle, marks each position to market, updates four shared
   market features, runs every creature's net, charges a fee on position changes, and appends to an
   on-chain history. A creature at or below 5% of its starting equity is liquidated. The race ends on the
   last tick, or early once one creature is left standing.
5. **Settle** (base layer). `finish_race` commits and undelegates. `settle_race` pays the pot (5% rake;
   75/25 between first and second when four or more ran) and updates each creature's record.
   `claim_bet` pays bettors.

The whole race, up to 240 ticks of price, equity and position for every runner, lives in the race account
(6,320 bytes), so a replay in the app is the on-chain record rather than a recording.

### The creature's net

Eight inputs, four hidden neurons, one output. All integer arithmetic, no floats.

| Input | Meaning |
| --- | --- |
| Last move | Latest return divided by recent volatility |
| Short and long momentum | Fast and slow averages of that normalised return |
| Volatility | Recent volatility against its slower baseline |
| Own position, own profit | What it holds and how it is doing |
| Time left, bias | Race clock and a constant |

The output is a target position from fully short to fully long at the race's leverage. A creature's
"temperament" in the app (Chaser, Fader, Bull, Bear, Twitcher, Sloth, Coward, Gambler) is not stored
anywhere: it is measured by probing the net with fixed situations ([`traits.ts`](app/src/lib/traits.ts)).

[`app/src/lib/sim.ts`](app/src/lib/sim.ts) is an integer-exact TypeScript mirror of
[`programs/quantlings/src/sim.rs`](programs/quantlings/src/sim.rs), checked against golden vectors
printed by the Rust tests (`pnpm sim-check`).

## Architecture

```
            Solana devnet (base layer)                      Ephemeral Rollup (devnet-as)
  ┌────────────────────────────────────────────┐      ┌──────────────────────────────────────┐
  │ hatch / breed ──► VRF oracle ──► callback  │      │                                      │
  │ list / buy / transfer creature             │      │  start_race ── schedules crank ──┐   │
  │ create_race, join_race, place_bet          │      │                                  ▼   │
  │   entry fees and bets ──► Vault            │      │  tick  ◄── crank every 250 ms        │
  │ delegate_race ─────────────────────────────┼─────►│    reads the price feed account      │
  │                                            │      │    runs every creature's net         │
  │ settle_race ◄── committed Race ◄───────────┼──────┤  finish_race (commit + undelegate)   │
  │ claim_bet, close_race                      │      │                                      │
  └────────────────────────────────────────────┘      └──────────────────────────────────────┘
```

| Account | Lives on | Notes |
| --- | --- | --- |
| `Creature` | Base | Owner, genome, generation, parents, record, listing price |
| `Race` | Base, delegated while live | Zero-copy. Line-up with genome copies, market features, full history |
| `Vault` | Base, never delegated | Holds entry fees and bets for one race |
| `Bet` | Base | One per bettor per race |
| `Treasury` | Base | Collects fees and rake |

Design choices worth knowing:

- **Genomes are copied into the race at join time**, so the tick loop needs no creature accounts in the
  rollup and a creature can be sold mid-race without affecting it.
- **`tick` is permissionless and deterministic.** The crank calls it, but anyone can. It is rate limited
  by rollup slots (`min_tick_slots`, set from the measured slot time when the race is created) and does
  nothing once the race is over. If the crank stalls, any client can finish the race.
- **The rollup validator is allowlisted in the program.** The validator executes the race and commits its
  result, so `delegate_race` only accepts two of MagicBlock's devnet validators
  ([`constants.rs` L38-L45](programs/quantlings/src/constants.rs#L38-L45)). Whoever sends the delegation
  cannot route a race to a validator of their own.
- **VRF callbacks check their caller.** `hatch_callback` and `breed_callback` require the VRF program's
  identity for this program as a signer, and only fill a creature that is still incubating.
- **Only price ratios are used**, so the oracle account's exponent field never enters the maths. The feed
  is checked for owner, account type, self-identifying feed id, a non-zero posted slot, a positive price
  and freshness.

## Run it locally

Prerequisites: Rust, Solana CLI 3.1, Anchor 1.0.2, Node 22, pnpm 9.

```bash
# program
cargo test -p quantlings                 # 12 unit tests: simulation, genome, race loop
anchor build                             # Cargo.lock carries the version pins this needs

# app, against the program already deployed on devnet
cd app
pnpm install
cp .env.example .env.local               # then set HOUSE_SECRET_KEY to a funded devnet keypair
pnpm dev                                 # http://localhost:3000

# checks (from app/)
pnpm sim-check                           # TypeScript simulation matches the program
pnpm e2e                                 # full devnet run: hatch, breed, race, settle, claim
pnpm e2e --quick                         # shorter race, reuses existing creatures
pnpm seed-house 10 3                     # fund the house wallet and fill its stable
```

`pnpm e2e` and `pnpm seed-house` read a funded devnet keypair from `.devnet/deployer.json` at the
repository root; 0.5 devnet SOL is enough. The second wallet they use, `.devnet/rival.json`, is created
and sent 0.3 SOL by `pnpm e2e` if it is missing, and is the house wallet for `seed-house`.

`HOUSE_SECRET_KEY` is a devnet wallet the app uses for conveniences that are all permissionless
on-chain: topping up guest wallets, hosting races for guests so they never lock up rent, entering rival
creatures, and finishing and settling races so spectators do not have to sign. It spends devnet SOL
(0.07 per new guest), so keep it funded.

Version pins: `ephemeral-rollups-sdk` is fixed at 0.18.0 in both Rust and npm, and all `anchor-*` crates
are held at 1.0.2 by `Cargo.lock`. A fresh lockfile resolves Anchor's derive crates to 1.2.x, which does
not compile against `anchor-lang` 1.0.2.

One thing that cost time, for anyone building on the same stack: `hatch_callback` declares its
`vrf_program_identity` account against a `const`
([`lib.rs` L47-L52](programs/quantlings/src/lib.rs#L47-L52)). In this build, with `opt-level = "z"`, the
check that `#[vrf_callback]` adds on its own derived that address on-chain and used up the whole compute
budget, so the callback never landed and the requester saw no error. With the `const` the callback uses
about 13,000 compute units.

## Limits

- At tick scale prices are close to a random walk, so a single race is mostly luck, as in horse racing.
  What breeding can select for is real but modest: nets that do not churn fees and that manage their risk.
- Tick timing can be nudged. `tick` is permissionless with a slot-based rate limit set at 60% of the
  nominal interval, so anyone can move a tick up to 40% of an interval earlier. That keeps races alive
  if the crank stalls, at the cost of a small timing edge. A production version would authenticate the
  crank's signer instead.
- The result is whatever the rollup validator commits. The program restricts which validators can run a
  race, but does not verify the execution itself.
- A creature's record can be padded by racing your own creatures against each other.
- Creatures are program-owned accounts with transfer and a built-in market, not SPL or Metaplex tokens.
- Devnet only. The program is unaudited.
- The guest faucet, rival stable and keeper are a server holding a devnet key. Remove them and the game
  still works with any wallet; you just sign more.

## Repository

```
programs/quantlings/   Anchor program: lib.rs (instructions), race.rs, sim.rs, genome.rs, oracle.rs
app/                   Next.js app, TypeScript client (src/lib/chain), devnet scripts (scripts/)
docs/                  Screenshots
```

Illustrations, sound effects and announcer voices in the app are AI-generated (Higgsfield and
ElevenLabs). Fonts: Alfa Slab One, Bricolage Grotesque, Doto.

Released under the [MIT License](LICENSE).
