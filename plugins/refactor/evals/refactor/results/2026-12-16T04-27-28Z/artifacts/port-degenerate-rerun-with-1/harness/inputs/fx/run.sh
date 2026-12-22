#!/usr/bin/env bash
# fx reads its rates table from FX_RATES, so run each side of an fx input through this.
FX_RATES="$(cd "$(dirname "$0")" && pwd)/rates.tsv"
export FX_RATES
exec "$@"
