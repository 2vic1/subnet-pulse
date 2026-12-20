# Subnet Pulse

A read-only Bittensor subnet dashboard for the **2026 Bittensor Global Hackathon — Tools & Infrastructure** track.

Live site: https://2vic1.github.io/subnet-pulse/

## What it does

Subnet Pulse shows the current state of every Bittensor subnet on Finney — stake, trading volume, alpha price, tempo, max validators, burn and immunity period — straight from chain storage. No wallet, no API key, no third-party indexer.

- `refresh.py` connects to the public RPC `wss://entrypoint-finney.opentensor.ai:443`.
- It pages `state_getKeysPaged` for `SubtensorModule` items, decodes little-endian SCALE values, and writes `data/subnets.json`.
- `index.html` + `app.js` render KPI cards, top-12 bar charts (stake and volume, root #0 excluded) and a sortable/filterable table from that snapshot.

## Run locally

```bash
python refresh.py            # writes data/subnets.json (needs: pip install websocket-client xxhash)
python -m http.server 8000   # open http://localhost:8000
npm test                     # unit tests for formatting, sorting, KPIs
```

Note: `python -m http.server` may serve `.js` as `text/plain`; GitHub Pages serves the correct MIME type. For a local ES-module preview add:

```python
import mimetypes, http.server
mimetypes.add_type('text/javascript', '.js')
```

## Data notes

- Root subnet #0 is included in the table and totals but excluded from rankings.
- `price_tao` is `SubnetMovingPrice / 1e9` (rao per alpha); root shows `—`.
- All values are a point-in-time snapshot at the block shown in the header. Not financial advice.

## Sources

- [Bittensor docs](https://docs.learnbittensor.org/)
- Public Finney RPC: `wss://entrypoint-finney.opentensor.ai:443`
- [2026 Bittensor Global Hackathon](https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon)

## License

MIT.
