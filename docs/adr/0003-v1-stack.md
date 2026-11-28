# V1 stack: TypeScript on Workers, React dashboard, Kotlin client

V1 uses a TypeScript Operations Core on Cloudflare Workers with D1, a React 19 + Astryx dashboard hosted by Cloudflare, and a thin Kotlin Android client that queues taps locally. This keeps one primary language, fewest build steps, and the clearest bug traces, with no licence fees and free-tier capacity that fits one café. Rust was considered and dropped: UniFFI and WASM build paths add complexity that outweighs a single shared core for V1; a later migration remains possible with rust-anything.
