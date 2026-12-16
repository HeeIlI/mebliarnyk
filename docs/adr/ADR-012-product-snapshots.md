# ADR-012: Keep a product snapshot on placed furniture

- Status: Accepted (pending team review)
- Owner: D, Catalog and budget
- Date: 2026-12-16

## Context

A product can change price, disappear or lack a dimension. A saved estimate must remain
readable even when the catalog cannot load.

## Decision

Load the test catalog from `catalog/catalog.json` relative to the application base.
Validate each record independently and report rejected entries together. Ask for any
missing dimensions before placement. Copy physical dimensions to furniture and the
selected product's identity, name, retailer, HTTP(S) link, observed price, currency,
observation time and quantity to its [snapshot](../../src/domain/schema.ts) when available.

Compute line totals in integer minor units. A known unit price requires a currency,
including when the price is zero. Bound each line so summing the maximum supported
number of items stays within JavaScript's safe integer range. Group totals by currency
and list items without prices separately. Keep manual test prices labelled as test data.

## Consequences

A later fetch cannot change existing furniture or its price. Editing furniture dimensions
does not query the retailer or recalculate a quote. Adding live prices would require an
explicit user action and a policy for replacing observations.

## Alternatives considered

- A catalog ID alone requires lookup at display time and breaks historical estimates.
- Treating missing prices as zero would obscure the number of items still needing a quote.
