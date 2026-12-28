#!/bin/sh
set -eu
mkdir -p data
curl -fLsS --retry 3 https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task -o data/pose.task
echo '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1  data/pose.task' | shasum -a 256 -c -
if [ "${1:-}" = research ]; then
 curl -fLsS https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task -o data/lite.task
 curl -fLsS https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf -o data/tug.pdf
 for file in config.json preprocessor_config.json model.safetensors; do curl -fLsS https://huggingface.co/usyd-community/vitpose-base/resolve/main/$file -o data/$file; done
 echo "cd9a4e6cefc33c51ddcc32dd509fc4114b5845256463a69a10ea2dfde402b2f8  data/model.safetensors" | shasum -a 256 -c -
 for file in pose_1 pose_squats; do curl -fLsS https://raw.githubusercontent.com/tensorflow/tfjs-models/master/pose-detection/test_data/$file.mp4 -o data/$file.mp4; done
 curl -fLsS https://raw.githubusercontent.com/hellboywyh/SAIL-TUG/main/examples/026_color.gif -o data/tug.gif
 uvx gdown 141xlBr11TVYQ38Dl8mvGjEpIakRNIQ2d -O data/keyPoints.json
 uvx gdown 1Xzrgkezc5NdCrjYNWprW3hpoPZXeXBTo -O data/label_parameters_abnormal.xlsx
fi
