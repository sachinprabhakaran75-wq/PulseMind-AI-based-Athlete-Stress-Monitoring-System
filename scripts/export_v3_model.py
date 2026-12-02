import json
import numpy as np
import torch
from pathlib import Path

def export_model():
    base_dir = Path(__file__).resolve().parent.parent / "V3_Combined_PhysioNet_QoL_Stress" / "v3_combined_output"
    model_path = base_dir / "v3_combined_model.pt"
    preprocess_path = base_dir / "preprocess.npz"
    info_path = base_dir / "model_info.json"

    # Load info
    with open(info_path, "r") as f:
        model_info = json.load(f)

    # Load preprocess
    pp = np.load(preprocess_path, allow_pickle=True)
    median = pp['median'].astype(float).tolist()
    mean = pp['mean'].astype(float).tolist()
    scale = pp['scale'].astype(float).tolist()

    # Load torch state dict
    state_dict = torch.load(model_path, map_location='cpu')

    print("State dict keys:")
    for k, v in state_dict.items():
        print(f"  {k}: {v.shape}")

    # Convert state_dict to serializable dict
    weights = {}
    for k, v in state_dict.items():
        weights[k] = v.detach().cpu().numpy().tolist()

    export_data = {
        "model_name": "V3_Combined_PhysioNet_QoL_Stress",
        "version": "3.0.0",
        "description": "Multi-modal psychophysiological stress classification model trained on combined PhysioNet Wearable and QoL_Stress datasets",
        "features": model_info["features"],
        "classes": ["LOW", "MODERATE", "HIGH"],
        "class_indices": {
            0: "LOW",
            1: "MODERATE",
            2: "HIGH"
        },
        "preprocessing": {
            "median": median,
            "mean": mean,
            "scale": scale
        },
        "weights": weights
    }

    out_paths = [
        base_dir / "v3_model_weights.json",
        Path(__file__).resolve().parent.parent / "packages" / "firebase" / "src" / "v3_model_weights.json",
        Path(__file__).resolve().parent.parent / "apps" / "mobile" / "v3_model_weights.json",
        Path(__file__).resolve().parent.parent / "apps" / "client" / "src" / "v3_model_weights.json",
        Path(__file__).resolve().parent.parent / "apps" / "admin" / "src" / "v3_model_weights.json"
    ]

    for p in out_paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        with open(p, "w") as f:
            json.dump(export_data, f, indent=2)
        print(f"Exported JSON to {p}")

        js_p = p.with_suffix(".js")
        with open(js_p, "w") as f:
            f.write(f"export const modelWeights = {json.dumps(export_data, indent=2)};\nexport default modelWeights;\n")
        print(f"Exported JS to {js_p}")


if __name__ == "__main__":
    export_model()

