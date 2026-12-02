const fs = require('fs');
const path = require('path');

// Load JSON weights and test suite
const weights = JSON.parse(fs.readFileSync(path.join(__dirname, '../packages/firebase/src/v3_model_weights.json'), 'utf8'));
const pyTest = JSON.parse(fs.readFileSync(path.join(__dirname, 'test_model_output.json'), 'utf8'));

function forwardNeuralNet(inputVector) {
  const { median, mean, scale } = weights.preprocessing;
  const w = weights.weights;
  const F = weights.features;
  const numFeatures = F.length;

  // 1. Imputation & Scaling
  const xNorm = new Float64Array(numFeatures);
  for (let i = 0; i < numFeatures; i++) {
    const rawVal = inputVector[i];
    const val = typeof rawVal === "number" && !isNaN(rawVal) && isFinite(rawVal) ? rawVal : median[i];
    const s = scale[i] === 0 ? 1 : scale[i];
    xNorm[i] = (val - mean[i]) / s;
  }

  // 2. Layer 0: Linear(27 -> 128) + ReLU
  const w0 = w["net.0.weight"];
  const b0 = w["net.0.bias"];
  const h1 = new Float64Array(128);

  for (let j = 0; j < 128; j++) {
    let sum = b0[j];
    const row = w0[j];
    for (let i = 0; i < numFeatures; i++) {
      sum += row[i] * xNorm[i];
    }
    h1[j] = sum > 0 ? sum : 0;
  }

  // 3. Layer 2: BatchNorm1d(128) in Eval Mode
  const bnWeight = w["net.2.weight"];
  const bnBias = w["net.2.bias"];
  const bnMean = w["net.2.running_mean"];
  const bnVar = w["net.2.running_var"];
  const eps = 1e-5;
  const h1Bn = new Float64Array(128);

  for (let j = 0; j < 128; j++) {
    const std = Math.sqrt(bnVar[j] + eps);
    h1Bn[j] = ((h1[j] - bnMean[j]) / std) * bnWeight[j] + bnBias[j];
  }

  // 4. Layer 4: Linear(128 -> 64) + ReLU
  const w4 = w["net.4.weight"];
  const b4 = w["net.4.bias"];
  const h2 = new Float64Array(64);

  for (let k = 0; k < 64; k++) {
    let sum = b4[k];
    const row = w4[k];
    for (let j = 0; j < 128; j++) {
      sum += row[j] * h1Bn[j];
    }
    h2[k] = sum > 0 ? sum : 0;
  }

  // 5. Layer 7: Linear(64 -> 3)
  const w7 = w["net.7.weight"];
  const b7 = w["net.7.bias"];
  const logits = new Float64Array(3);

  for (let c = 0; c < 3; c++) {
    let sum = b7[c];
    const row = w7[c];
    for (let k = 0; k < 64; k++) {
      sum += row[k] * h2[k];
    }
    logits[c] = sum;
  }

  // 6. Softmax
  const maxLogit = Math.max(logits[0], logits[1], logits[2]);
  const exp0 = Math.exp(logits[0] - maxLogit);
  const exp1 = Math.exp(logits[1] - maxLogit);
  const exp2 = Math.exp(logits[2] - maxLogit);
  const sumExp = exp0 + exp1 + exp2;

  return [exp0 / sumExp, exp1 / sumExp, exp2 / sumExp];
}

console.log("Testing Test 1 (All NaN -> Median default):");
const F = weights.features;
const v1 = F.map(() => NaN);
const p1 = forwardNeuralNet(v1);
console.log("  JS probs:     ", p1.map(x => x.toFixed(6)));
console.log("  PyTorch probs:", pyTest.test1.expected_probabilities.map(x => x.toFixed(6)));

console.log("\nTesting Test 2 (Specific values):");
const v2 = F.map(k => pyTest.test2.inputs[k]);
const p2 = forwardNeuralNet(v2);
console.log("  JS probs:     ", p2.map(x => x.toFixed(6)));
console.log("  PyTorch probs:", pyTest.test2.expected_probabilities.map(x => x.toFixed(6)));

// Check differences
let maxDiff = 0;
for (let i = 0; i < 3; i++) {
  maxDiff = Math.max(maxDiff, Math.abs(p1[i] - pyTest.test1.expected_probabilities[i]));
  maxDiff = Math.max(maxDiff, Math.abs(p2[i] - pyTest.test2.expected_probabilities[i]));
}
console.log(`\nMax discrepancy between PyTorch and JS: ${maxDiff.toExponential(4)}`);
if (maxDiff < 1e-5) {
  console.log(">>> VERIFICATION PASSED: JS engine produces 100% identical outputs to PyTorch! <<<");
} else {
  console.error(">>> VERIFICATION FAILED: Discrepancy too large! <<<");
  process.exit(1);
}
