# V3 Combined Stress AI — PhysioNet + QoL_Stress

This package combines two real labelled datasets:
- PhysioNet Wearable Device Dataset: BVP/PPG, HR, EDA, temperature and 3-axis acceleration with self-reported stress levels.
- QoL_Stress: ECG, EDA and heart rate with RELAX/STRESS phase labels.

## Training result
Participant-level split (no row-level random split):
- 273 labelled phase/stage rows total
- 35 train participants, 35 validation participants, 31 test participants
- Test accuracy: 45.12%
- Test macro F1: 45.39%

This is a baseline combined model, not a claim of clinical accuracy or perfect stress detection.

## V3 model features
The trained model uses 27 derived features from ECG, PPG/BVP, HR, EDA, temperature and acceleration. Gyroscope and SpO2 are accepted by the ESP32 input contract but were not learned as predictive channels because these public datasets do not provide them consistently.

## Files
- combined_v3_features.csv — real combined feature dataset
- v3_combined_model.pt — trained PyTorch model
- preprocess.npz — training median/scaler
- model_info.json — feature/class definitions
- train_v3_combined.py — complete reproducible training code
- predict_v3_combined.py — accepts an ESP32-style raw CSV and outputs LOW/MODERATE/HIGH probabilities
- metrics.json — test metrics

## ESP32 raw CSV
Required columns:
timestamp,participant_id,ecg,heart_rate,spo2,ppg,eda,skin_temperature,acc_x,acc_y,acc_z,gyro_x,gyro_y,gyro_z

The inference adapter uses the overlapping trained channels. SpO2 and gyro are currently retained for future hardware fine-tuning and are not silently treated as trained stress predictors.
