# Trade War Board

**[Start a trade war](https://amogh-code.github.io/trade-war-board/)**

Every economy is an island. Put a tariff between two of them and watch who really pays.

![The board](shots/pays.jpg)

Built by Amogh Sai Krishnan. More at [All my cool projects](https://amogh-code.github.io/).

## What it does

1. **Who pays.** Each tariff dollar is followed from buyer to buyer until it sits on a final bill. No dollar is lost.
2. **Whose work.** Buyers move away from the taxed supplier. The moved orders are followed upstream. Gains equal losses.
3. **Who's richer.** A full world model (Caliendo and Parro, 2015) in which prices, wages and trade settle again, solved for three published views of how easily buyers switch.

## Run it

It is plain files. Serve the folder and open it:

    npx http-server -p 8123

## Files

| | |
|---|---|
| `js/engine.js` | the economics: `ripple`, `orders`, `settle`, `walks` |
| `js/switching.js` | how easily buyers switch, from three studies |
| `js/wars.js` | names, goods and the ready-made wars |
| `js/chart.js`, `js/water.js`, `js/routes.js` | islands, sea and sea lanes |
| `js/app.js` | drawing a tariff, the three acts, challenges, demo |
| `js/history.js` | the test on 2018-19 |
| `pipeline/` | how the data files were made |

## Tests

    npm test                                     # arithmetic, and four published or real results
    PLAYWRIGHT_FROM=/path/to/node_modules/ node test/page.mjs http://localhost:8123/   # plays the whole board

| Check | Here | There |
|---|---|---|
| America taxes all at 40%, loss in Canada / Mexico | 1.4% / 1.5% | 1.2% / 1.1% (Costinot & Rodríguez-Clare 2014, on 2008 trade) |
| Everyone taxes everyone at 40%, average loss | 3.2% | 3.5% (same) |
| Today's American tariffs, rise in US prices before switching | 0.79% | 0.77% (Budget Lab at Yale, Nov 2026) |
| 2018 war, fall in China's share of US imports by 2019 | 3.3 points | 2.1 points (what happened) |

## Rebuild the data

    pip install numpy shapely pyshp pillow
    python3 pipeline/build_table.py 2022_SML.csv data/world-2022.bin.gz      # and 2017, 2019 for the test
    python3 pipeline/build_tariffs.py tariff-rate-tracker budget-lab-interactives data/tariffs.json
    python3 pipeline/build_chart.py ne_10m_admin_0_countries_ind.shp data/world-2022.bin.gz data/chart.json
    node pipeline/build_history.mjs

- `*_SML.csv`: OECD (2025), OECD Inter-Country Input-Output Tables, https://oe.cd/icio. This is an adaptation of an original work by the OECD. The opinions expressed and arguments employed in this adaptation should not be reported as representing the official views of the OECD or of its Member countries.
- Tariffs: The Budget Lab at Yale (2026), Tariff Rate Tracker and State of U.S. Tariffs (MIT licence)
- Outlines: Natural Earth 1:10m, Government of India edition (public domain)
- Fonts: Archivo and STIX Two Text (SIL Open Font License, in `fonts/`)

## Limits

It shows pressures, not a prophecy. There is no exchange-rate panic, no lost investment, no unemployment and no politics. Industries are broad, trade is from 2022, and price rises are at the factory gate. When nobody hits back, this kind of model can show a big country slightly ahead; models that count lost investment disagree. "Right now" is estimated from separate country and product rates, and leaves out other countries' answers.
