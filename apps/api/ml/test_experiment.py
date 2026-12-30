# Kiểm thử quy trình thực nghiệm và đánh giá gợi ý.
import unittest
from generate_dataset import generate
from train import split


class SimulationTests(unittest.TestCase):
    def test_sizes_and_exposure(self):
        data = generate()
        self.assertEqual(len(data['students']), 500)
        self.assertEqual(len(data['documents']), 1000)
        self.assertEqual(len(data['sessions']), 5000)
        self.assertEqual(sum(len(s['actions']) for s in data['sessions']), 20000)
        seen = {}
        for session in data['sessions']:
            ids = set(session['candidates'])
            self.assertEqual(len(ids), 10)
            self.assertTrue(set(session['actions']) <= ids)
            previous = seen.setdefault(session['student'], set())
            self.assertFalse(ids & previous)
            previous.update(ids)
        self.assertEqual({len(ids) for ids in seen.values()}, {100})

    def test_label_window(self):
        groups = [dict(time=(i // 10) * 7200000, rows=[{'y': 0}, {'y': 1}]) for i in range(100)]
        training, test = split(dict(version=1, batches=groups))
        self.assertEqual((len(training), len(test)), (80, 20))
        self.assertLess(training[-1]['time'] + 3600000, test[0]['time'])


if __name__ == '__main__':
    unittest.main()
