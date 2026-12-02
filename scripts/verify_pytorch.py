import json, numpy as np, torch
from pathlib import Path
from torch import nn

class Net(nn.Module):
    def __init__(self, n):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(n, 128),
            nn.ReLU(),
            nn.BatchNorm1d(128),
            nn.Dropout(0.25),
            nn.Linear(128, 64),
            nn.ReLU(),
            nn.Dropout(0.20),
            nn.Linear(64, 3)
        )
    def forward(self, x):
        return self.net(x)

def run_test():
    base = Path(__file__).resolve().parent.parent / "V3_Combined_PhysioNet_QoL_Stress" / "v3_combined_output"
    info = json.load(open(base / "model_info.json"))
    F = info["features"]
    pp = np.load(base / "preprocess.npz", allow_pickle=True)
    med = pp['median'].astype(float)
    mean = pp['mean'].astype(float)
    scale = pp['scale'].astype(float)

    model = Net(len(F))
    model.load_state_dict(torch.load(base / "v3_combined_model.pt", map_location='cpu'))
    model.eval()

    # Test Case 1: All median (imputed)
    X1 = np.full((1, len(F)), np.nan)
    X1_imputed = np.where(np.isnan(X1), med, X1)
    X1_norm = (X1_imputed - mean) / np.where(scale == 0, 1, scale)
    with torch.no_grad():
        p1 = torch.softmax(model(torch.tensor(X1_norm, dtype=torch.float32)), 1).numpy()[0]

    # Test Case 2: Specific athlete values
    f2 = {
        'ecg_mean': 15.2, 'ecg_std': 1240.0, 'ecg_range': 15000.0, 'ecg_rms': 1240.5,
        'ppg_mean': 0.05, 'ppg_std': 45.0, 'ppg_range': 650.0, 'ppg_rms': 45.1,
        'heart_rate_mean': 95.0, 'heart_rate_std': 8.5,
        'eda_mean': 2.8, 'eda_std': 0.65, 'eda_range': 3.2, 'eda_slope': 0.015,
        'temp_mean': 36.8, 'temp_std': 0.15, 'temp_slope': 0.0003,
        'acc_x_mean': -20.0, 'acc_y_mean': 15.0, 'acc_z_mean': 45.0, 'acc_mag_mean': 51.5, 'acc_mag_std': 3.2,
        'gyro_x_mean': 0.1, 'gyro_y_mean': -0.2, 'gyro_z_mean': 0.05, 'gyro_mag_mean': 0.25, 'gyro_mag_std': 0.05
    }
    X2 = np.array([[f2.get(k, np.nan) for k in F]], float)
    X2_imputed = np.where(np.isnan(X2), med, X2)
    X2_norm = (X2_imputed - mean) / np.where(scale == 0, 1, scale)
    with torch.no_grad():
        p2 = torch.softmax(model(torch.tensor(X2_norm, dtype=torch.float32)), 1).numpy()[0]

    print("Test 1 (Median default):")
    print(f"  LOW: {p1[0]:.6f}, MODERATE: {p1[1]:.6f}, HIGH: {p1[2]:.6f}")
    print("Test 2 (High HR/Stress simulated):")
    print(f"  LOW: {p2[0]:.6f}, MODERATE: {p2[1]:.6f}, HIGH: {p2[2]:.6f}")

    # Output test cases as JSON
    test_suite = {
        "test1": {
            "inputs": {k: None for k in F},
            "expected_probabilities": [float(p1[0]), float(p1[1]), float(p1[2])],
            "expected_class": ["LOW", "MODERATE", "HIGH"][int(np.argmax(p1))]
        },
        "test2": {
            "inputs": f2,
            "expected_probabilities": [float(p2[0]), float(p2[1]), float(p2[2])],
            "expected_class": ["LOW", "MODERATE", "HIGH"][int(np.argmax(p2))]
        }
    }
    with open(Path(__file__).resolve().parent / "test_model_output.json", "w") as f:
        json.dump(test_suite, f, indent=2)

if __name__ == "__main__":
    run_test()
