# Huấn luyện hồi quy logistic và so sánh với cách xếp hạng mặc định.
"""Compare logistic regression with the fixed ranking on later recommendation lists."""
import json
import math
from pathlib import Path
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parent


def evaluate(groups, weights):
    def dcg(labels):
        return sum(y / math.log2(i + 2) for i, y in enumerate(labels[:5]))

    scores = []
    for group in groups:
        ranked = sorted(group['rows'], key=lambda row: sum(
            w * x for w, x in zip(weights, row['x'], strict=True)), reverse=True)
        labels = [row['y'] for row in ranked]
        hits = sum(labels[:5])
        scores.append((hits / 5, hits / sum(labels), dcg(labels) / dcg(sorted(labels, reverse=True))))
    return dict(zip(['Precision@5', 'Recall@5', 'NDCG@5'],
                    [sum(col) / len(col) for col in zip(*scores)]))


def split(data):
    if data['version'] != 1:
        raise ValueError('Sai phiên bản đặc trưng')
    groups = sorted(data['batches'], key=lambda g: g['time'])
    if len(groups) < 50:
        raise ValueError('Cần ít nhất 50 danh sách có lượt chọn và từ 5 tài liệu.')
    cut = int(len(groups) * .8)
    test = groups[cut:]
    # Training labels must mature before the first test request.
    training = [g for g in groups[:cut] if g['time'] + 3600000 < test[0]['time']]
    rows = [r for g in training for r in g['rows']]
    if len(training) < 30 or len({r['y'] for r in rows}) < 2:
        raise ValueError('Chưa đủ lịch sử theo thời gian hoặc thiếu một loại nhãn.')
    return training, test


def train(data):
    training, test = split(data)
    rows = [r for g in training for r in g['rows']]
    estimator = LogisticRegression(max_iter=500).fit([r['x'] for r in rows], [r['y'] for r in rows])
    weights = estimator.coef_[0].tolist()
    return dict(version=1, coefficients=weights, intercept=float(estimator.intercept_[0]),
                trainLists=len(training), testLists=len(test),
                baseline=evaluate(test, data['baseline']), logistic=evaluate(test, weights))


if __name__ == '__main__':
    try:
        model = train(json.loads((ROOT / 'samples.json').read_text(encoding='utf8')))
    except (FileNotFoundError, ValueError) as error:
        raise SystemExit(str(error))
    report = json.dumps(model, indent=2, allow_nan=False)
    print(report)
    (ROOT / 'candidate.json').write_text(report, encoding='utf8')
