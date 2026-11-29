# Third-party notices

`pnpm package:vsix` generates `THIRD_PARTY_LICENSES.txt` inside the package from the resolved production dependencies. That file is a collection, not a legal review. No Android SDK, scrcpy server, codec or emulator binary is bundled. Existing repository license: MIT.

The independently implemented video framing contract references [scrcpy 5.0.1](https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1), licensed under [Apache-2.0](https://github.com/Genymobile/scrcpy/blob/v5.0.1/LICENSE). No scrcpy code or binary is redistributed in this increment; review notices and distribution obligations before bundling any upstream artifact. Do not redistribute external binaries without review.

The extension bundle includes the PostgreSQL client [`pg`](https://github.com/brianc/node-postgres) 8.16.3 (MIT) and its transitive runtime dependencies (MIT and ISC), resolved in `pnpm-lock.yaml`. Their license texts must be included when the VSIX is packaged.

The bundle also includes [`mysql2`](https://github.com/sidorares/node-mysql2) 3.24.6 (MIT) and its transitive runtime dependencies (MIT, and Apache-2.0 for `long`).

The bundle also includes the official [`mongodb`](https://github.com/mongodb/node-mongodb-native) driver 6.21.0 and `bson` (Apache-2.0) with their transitive runtime dependencies (Apache-2.0, MIT and BSD-2-Clause).

The bundle also includes [`tedious`](https://github.com/tediousjs/tedious) 19.2.2 (MIT) with its transitive runtime dependencies, including Azure SDK client libraries that Vivativo does not use. Their licenses must be collected before packaging.
