# I-Was-There
## English league archive

The match lookup reads a year at a time from the public, date-sorted CSV at a pinned upstream Git commit. Only the byte index is stored in this repo. Updating the index changes the archive snapshot and leaves saved memories untouched. This archive covers the top four men's English league divisions.

To refresh the index, run `python3 .github/scripts/build-football-archive-index.py <upstream-commit-sha>` from the repository root and commit the resulting `data/english-league-index.json`.

English Football League Data, compiled and maintained by Sean Elvidge. [Source](https://github.com/seanelvidge/England-football-results) · [CC BY 4.0 licence](https://github.com/seanelvidge/England-football-results/blob/main/LICENCE.md).
