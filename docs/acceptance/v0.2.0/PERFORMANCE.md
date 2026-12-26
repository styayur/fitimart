# Performance

[Cold-load script](../../../scripts/check_perf.py) serves the downloaded exports at /fitimart/ via loopback. Chromium uses a fresh context for each of five samples per page and blocks other hosts. Timings are medians in ms, shown as load / first contentful paint. Bytes refer to uncompressed export files or the script and stylesheet references in the home document. This does not measure public CDN latency. Missing LCP samples stay null.

| Public package | Total bytes | Home JS | Home CSS | Home | Market | Feeds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [beta.2](evidence/beta-performance.json) | 8535109 | 886166 | 82501 | 231 / 232 | 145 / 160 | 110 / 136 |
| [rc](evidence/rc-performance.json) | 8536583 | 895212 | 83072 | 134 / 152 | 131 / 144 | 103 / 124 |

[Storage exercise](../../../scripts/check_storage.cjs) at b9081bf uses real IndexedDB and complete synthetic histories. Each scale is a single observation. Synthetic item arrays can share references. Usage is an origin estimate after a commit and may lag writes. Import times measure validation and reconstruction in memory. Settlement includes the next persisted order. Results across browser engines are not interchangeable.

| Engine | Orders | Write ms | Open ms | Export ms | Import ms | Settle ms | Backup bytes | Usage estimate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| chromium | 100 | 11 | 4.6 | 0.8 | 0.8 | 2.9 | 48999 | 73728 |
| chromium | 1000 | 17.2 | 10.6 | 1 | 2.6 | 6.4 | 483701 | 98304 |
| chromium | 5000 | 25.9 | 51.2 | 8.5 | 23.8 | 21.3 | 2423701 | 180224 |
| chromium | 10000 | 31.5 | 52.4 | 9.9 | 36.5 | 36.6 | 4848703 | 274432 |
| firefox | 100 | 2 | 47 | 0 | 3 | 15 | 48999 | 73728 |
| firefox | 1000 | 24 | 38 | 1 | 8 | 18 | 483701 | 122880 |
| firefox | 5000 | 38 | 61 | 10 | 25 | 42 | 2423701 | 401337 |
| firefox | 10000 | 107 | 149 | 20 | 62 | 166 | 4848703 | 678878 |
| webkit | 100 | 102 | 48 | 0 | 2 | 332 | 48999 | 46704 |
| webkit | 1000 | 318 | 48 | 1 | 2 | 327 | 483701 | 527378 |
| webkit | 5000 | 346 | 51 | 4 | 13 | 352 | 2423701 | 2976052 |
| webkit | 10000 | 388 | 57 | 6 | 25 | 362 | 4848703 | 7884730 |

At 10,000 orders a 4,848,703-byte backup survived a full round trip on each engine. WebKit's next settlement took 362 ms. Longer histories can make writes noticeable. These measurements establish no universal speedup. The [multi-source run](evidence/load-after.json) measured first compact render at 544 ms and query completion at 73 ms with 1,400 unique articles. [Sustained use](SOAK-TEST.md) includes heap measurements and UI checkout latency.
