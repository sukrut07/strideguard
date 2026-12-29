#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/lab/logs
export OMP_NUM_THREADS=2 VECLIB_MAXIMUM_THREADS=2 OPENBLAS_NUM_THREADS=2 PYTHONUNBUFFERED=1
log="data/lab/logs/$(date +%Y%m%d-%H%M%S).log"
{
echo "STRIDEGUARD | LIVE AI TRAINING   •   RESEARCH ONLY   •   $log"
if [[ $(uname) == Darwin ]]; then sysctl -n machdep.cpu.brand_string hw.memsize; else uname -m; fi
df -h .
.venv/bin/python -c 'import torch,platform; print(platform.machine(), platform.python_version(),torch.__version__,"MPS available",torch.backends.mps.is_available())'
if [[ ! -f data/training/kaggle.zip || ! -f data/training/hf.csv ]]; then
 echo "Legacy files absent. Skipping v1 reproduction. See docs/dataset-card.md for terms."
elif [[ ! -f data/lab/baseline.json || "${1:-}" == prepare ]]; then
 .venv/bin/python -c 'from backend.ml.baseline import train,ROOT;train(ROOT/"data/lab")'
fi
.venv/bin/python -m backend.ml.acquire
if [[ "${1:-}" != acquire && "${1:-}" != prepare ]]; then
 .venv/bin/python -u -m backend.ml.lab "$@"
fi
} 2>&1 | tee "$log"
