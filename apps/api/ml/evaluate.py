# So sánh bốn cách xếp hạng gợi ý trên cùng tập ứng viên theo thời gian.
"""Four-way temporal comparison on the same candidate sets."""
import csv
import json
import numpy as np
from sklearn.metrics import confusion_matrix
from train import train, evaluate, split
from generate_dataset import SEED, ROOT, DATA

RESULTS = ROOT / 'results' / 'synthetic'


def compare(data):
    model = train(data)
    _, test = split(data)
    methods = {'Popularity': [0, 0, 0, 0, 1], 'TF-IDF + Cosine': [1, 0, 0, 0, 0],
               'Weighted Scoring': data['baseline'], 'Logistic Regression': model['coefficients']}
    metrics = {name: evaluate(test, w) for name, w in methods.items()}
    labels, predicted = [], []
    by_student = {}
    for group in test:
        for row in group['rows']:
            logit = np.dot(row['x'], model['coefficients']) + model['intercept']
            labels.append(row['y'])
            predicted.append(int(logit >= 0))
        by_student.setdefault(group['student'], []).append(group)
    # Two test lists per student. Resample students, not individual rows.
    deltas = np.array([evaluate(groups, model['coefficients'])['NDCG@5']
                       - evaluate(groups, data['baseline'])['NDCG@5'] for groups in by_student.values()])
    samples = np.random.default_rng(SEED).choice(deltas, size=(2000, len(deltas))).mean(axis=1)
    return dict(source='synthetic', seed=SEED, model=model, metrics=metrics,
                delta=float(deltas.mean()), interval=np.quantile(samples, [.025, .975]).tolist(),
                confusion=confusion_matrix(labels, predicted, labels=[0, 1]).tolist())


def save(report):
    RESULTS.mkdir(parents=True, exist_ok=True)
    models = ROOT / 'models'
    models.mkdir(exist_ok=True)
    (models / 'synthetic.json').write_text(json.dumps(dict(report['model'], source='synthetic'), indent=2), encoding='utf8')
    (RESULTS / 'summary.json').write_text(json.dumps(report, indent=2), encoding='utf8')
    with (RESULTS / 'metrics.csv').open('w', encoding='utf-8-sig', newline='') as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(['Method', 'Precision@5', 'Recall@5', 'NDCG@5'])
        for name, values in report['metrics'].items():
            writer.writerow([name, *values.values()])


if __name__ == '__main__':
    result = compare(json.loads((DATA / 'samples.json').read_text(encoding='utf8')))
    save(result)
    print(json.dumps(result, indent=2))
