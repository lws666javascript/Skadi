# Spine Runtime 3.8 (Canvas)

`spine-canvas.js` is the official Canvas build from the
[spine-runtimes](https://github.com/EsotericSoftware/spine-runtimes) `3.8` branch.
Only an ESM export bridge was appended so Vite can import the runtime directly.

- Source: <https://github.com/EsotericSoftware/spine-runtimes/blob/8b4844bd4b193ba9e54487ed397a777993cbad56/spine-ts/build/spine-canvas.js>
- Commit: `8b4844bd4b193ba9e54487ed397a777993cbad56`
- License: see [LICENSE](./LICENSE)

The project's models (including the homepage mascot in
`Model/Skadi/263_skadi/`) were exported with Spine `3.8.99`. The official npm
packages start at Spine `4.0.1`, so the matching official `3.8` web runtime is
kept in the repository and imported as an ES module.
