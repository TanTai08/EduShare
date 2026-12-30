# Kiểm thử việc huấn luyện mô hình xếp hạng tài liệu.
import unittest
from train import train, evaluate


class TrainingTest(unittest.TestCase):
    def test_known_order(self):
        rows = [dict(x=[i], y=int(i == 5)) for i in range(6)]
        self.assertEqual(evaluate([dict(rows=rows)], [1]),
                         {'Precision@5': .2, 'Recall@5': 1, 'NDCG@5': 1})
        self.assertEqual(evaluate([dict(rows=rows)], [-1])['NDCG@5'], 0)

    def test_time_split(self):
        data = dict(version=1, baseline=[.4, .25, .15, .1, .1], batches=[])
        with self.assertRaises(ValueError):
            train(data)
        rows = [dict(x=[i / 6, 0, 0, 0, 0], y=int(i == 5)) for i in range(6)]
        data['batches'] = [dict(time=i * 3600000, rows=rows) for i in range(50)]
        result = train(data)
        self.assertEqual((result['trainLists'], result['testLists']), (39, 10))
        self.assertGreater(result['coefficients'][0], 0)
        self.assertEqual(result['logistic']['NDCG@5'], 1)


if __name__ == '__main__':
    unittest.main()
