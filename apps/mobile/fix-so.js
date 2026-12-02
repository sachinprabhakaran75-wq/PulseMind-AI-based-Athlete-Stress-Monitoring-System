const fs = require('fs');
const path = require('path');
const os = require('os');

const root = path.join(os.homedir(), '.gradle', 'pulsemind-build');

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    try {
      const stats = fs.lstatSync(full);
      if (stats.isDirectory()) {
        walk(full);
      } else if (full.endsWith('.so')) {
        const data = fs.readFileSync(full);
        const tmp = full + '.clean';
        fs.writeFileSync(tmp, data);
        fs.unlinkSync(full);
        fs.renameSync(tmp, full);
        console.log('Normalized regular file:', full);
      }
    } catch (e) {
      console.warn('Skipping file:', full, e.message);
    }
  }
}

walk(root);
console.log('All .so files normalized.');
