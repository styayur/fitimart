# Axiology Research Kit

Use **Lab** from the navigation menu. The choice task runs in memory. Leaving the page ends the session. Ordinary shopping has no research logger. Session exports are local files. Review the names, source labels, identifiers and seed before sharing. Hiding the source column is a display manipulation only. Titles may still reveal identity.

## Protocol v1

1. Select an initial balance, pricing condition, seed, order, source visibility and choice limit. The control uses 1,000 simulated USD, fixed prices, seed `agora`, neutral catalog order, visible sources and three choices. The displayed changes and JSON `changes` compare against that control. An unused parameter can differ without affecting the outcome.
2. Start with the first 120 available entries in catalog order, including imported material if present. This convenience sample favors built-in items. Each row freezes the ID, original title, type, provider and atomic base price. Lab ignores the shopping world's active price rule.
3. Choose each item at most once. Removing a choice returns its simulated price. Record final membership, position and spend. Compare identical snapshots with just one changed variable, e.g. fixed vs uniform, zero vs one atomic unit, neutral vs random ordering or simulated scarcity vs fixed. Keep the seed and other parameters constant. Counterbalance trial order when appropriate.
4. Explicitly opt into local logging before starting to retain the sequence of choices and removals and enable JSON export. Otherwise only the current selection is kept and CSV describes the final state. **Replay JSON** recomputes prices, ordering, actions and balance without modifying shopping data. A file is not proof of authenticity.

The [scenario schema](scenario.schema.json) describes the scenario object in a [complete synthetic session](synthetic.json). The [reference implementation](../lib/research.ts) also checks identifiers, bounds, membership, balances and valid transitions. Stable sorting breaks ties in snapshot order. The [value engine](../lib/value.ts) implements integer pricing and a deterministic per-item draw. See [economy](../docs/ECONOMY.md).

## Reproduce locally

Run with Python 3.10+ and the standard library from the checkout root.

```sh
python research/analyze.py research/synthetic.json
python research/analyze.py session.json
python research/analyze.py choices.csv
```

The first command replays the hand-written example. It selects one item and leaves 375000 atomic units. The other commands use your own exports. CSV lists one row per item, position from one, final membership, price, final balance and scenario. JSON preserves the ordered event sequence. The Python example reports positions and integer costs for a single session. It assumes a well-formed export.

## Interpretation

Keep provenance separate. `synthetic` denotes hand-written test fixtures, `simulation` denotes algorithm-generated sessions and `participant` denotes voluntary interactive sessions. Never count fixtures, simulations or repeated replays as independent participants. No identity, clock or device data is required. Obtain appropriate consent and review before collecting files from others.

Hypothetical choices have no real costs. Self-selection, small or dependent samples, title cues and prior exposure can bias results. A condition contrast requires a controlled design, comparable snapshots and a documented assignment procedure. This tool does not randomize participants into groups. Do not infer real purchasing behavior or willingness to pay from simulated spend.
