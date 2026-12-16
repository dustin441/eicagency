#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --import tsx --test src/lib/duroline-executive-summary*.test.mts \
  src/lib/duroline-buyer-fit.test.mts \
  src/lib/duroline-pipeline-core.test.mts \
  src/lib/duroline-sales-presentation.test.mts \
  src/lib/duroline-sales-pipeline-presentation.test.mts
