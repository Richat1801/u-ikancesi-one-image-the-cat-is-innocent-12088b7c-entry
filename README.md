# One Image: The Cat Is Innocent

![make.fun bounty](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c.svg)
![rank](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/Richat1801/u-ikancesi-one-image-the-cat-is-innocent-12088b7c-entry/rank.svg)
![reward](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/Richat1801/u-ikancesi-one-image-the-cat-is-innocent-12088b7c-entry/reward.svg)

Entry for the make.fun bounty [One Image: The Cat Is Innocent](https://make.fun/bounty/u-ikancesi-one-image-the-cat-is-innocent-12088b7c).

A prim orange cat sits angelically — halo tilted, bowtie straight, paws pressed
together, wide eyes gazing up and away — beside a pink birthday cake with a
cat-head-shaped bite missing from its corner. The thick pink frosting
moustache across its whiskers, the cake's cherry balanced on its head, and
the pink pawprints trailing from the cake stand solve the crime at a glance.

## How it works

`main.ts` is a self-contained Node 22 program (standard library only, no
network, deterministic). It renders the scene with a small signed-distance
flat-shape renderer — ellipses, polygons, capsules and boolean combinations
(union / subtract / intersect for the bitten cake) with distance-based
anti-aliasing — and encodes the result as a 960×960 PNG with a hand-written
PNG encoder (`node:zlib` deflate + CRC32).

It writes `entry.png` to `$MAKEFUN_OUTPUT_DIR` (default `/output`).

## Run

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
