# Chạy toàn bộ thí nghiệm gợi ý ngoại tuyến trên dữ liệu mô phỏng.
"""Run the complete offline simulation without accessing app data."""
import json
import subprocess
from generate_dataset import ROOT, DATA, generate, write
from evaluate import compare, save
from visualize import export

if __name__ == '__main__':
    write(generate())
    subprocess.run(['node', '--import', 'tsx', 'features.ts'], cwd=ROOT, check=True)
    report = compare(json.loads((DATA / 'samples.json').read_text(encoding='utf8')))
    save(report)
    export(report)
    print(json.dumps(report['metrics'], indent=2))
