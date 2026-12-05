#!/usr/bin/env bash
# Vercel cannot clone SHA-256 repositories, so deployments upload only this file:
# it downloads the latest code of the (public) repo and runs the full build.
set -euo pipefail
curl -fsSL https://codeload.github.com/paulquyenn/graveyard-keeper-wiki/tar.gz/main | tar xz --strip-components=1
cd site && npm ci && cd ..
bash build.sh
