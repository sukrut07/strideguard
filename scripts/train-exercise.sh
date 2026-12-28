#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p data/training
curl -fLsS --retry 2 https://www.kaggle.com/api/v1/datasets/download/mrigaankjaswal/exercise-detection-dataset -o data/training/kaggle.zip
curl -fLsS --retry 2 https://huggingface.co/datasets/shanover/exercise-mediapipe-4exercise/resolve/04180a84b8ef7cbb62fe66167c805dfd91c09437/data.csv -o data/training/hf.csv
.venv/bin/python -m backend.ml.exercise
