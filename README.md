# fuzzydocs

fuzzydocs is one HTML file that reads the Office documents and text files in a folder on your computer, finds them by
a search that forgives typos, and draws how they relate as a graph. It installs nothing, needs no server and makes no
network request: a file you open is read on your machine and never leaves it.

```sh
npm ci
npm run build        # writes index.html from src/
open index.html      # or double-click it
```

fuzzydocs is a working name.

## Develop

| command | what it does |
|---|---|
| `npm run build` | writes `index.html` from `src/page` |
| `npm run check:build` | fails when `index.html` is not what `src/page` makes |
| `npm run lint` | Biome, and the comment rules of `tools/build/check-comments.mjs` |
| `npm test` | the unit and architecture tests, on `node:test` |

## License

Apache-2.0. `PROVENANCE.md` lists the files that began in paris-parquet.
