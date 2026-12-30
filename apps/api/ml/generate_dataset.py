# Tạo dữ liệu mô phỏng sinh viên, tài liệu và lịch sử tương tác.
"""Reproducible fictional students and choices. No access to MongoDB or the ranker."""
import csv
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'datasets' / 'synthetic'
SEED = 20261212
MAJORS = {
    'Công nghệ thông tin': ['Python', 'Học máy', 'Cơ sở dữ liệu', 'Mạng máy tính', 'Thuật toán'],
    'Marketing': ['Thương hiệu', 'Quảng cáo số', 'Hành vi người tiêu dùng', 'Truyền thông', 'Nghiên cứu thị trường'],
    'Kế toán': ['Kiểm toán', 'Thuế', 'Kế toán quản trị', 'Báo cáo tài chính', 'Kế toán chi phí'],
    'Tài chính': ['Đầu tư', 'Ngân hàng', 'Rủi ro tín dụng', 'Chứng khoán', 'Định giá'],
    'Du lịch': ['Hướng dẫn du lịch', 'Quản trị khách sạn', 'Lữ hành', 'Văn hóa', 'Địa lý du lịch'],
    'Ngôn ngữ Anh': ['Biên dịch', 'Phiên dịch', 'Ngữ pháp', 'Ngữ âm', 'Viết học thuật'],
    'Điện tử': ['Vi mạch', 'Mạch số', 'Cảm biến', 'Hệ nhúng', 'Xử lý tín hiệu'],
    'Luật': ['Luật dân sự', 'Luật thương mại', 'Hiến pháp', 'Luật lao động', 'Luật quốc tế'],
    'Thiết kế': ['Đồ họa', 'Bố cục', 'Minh họa', 'Kiểu chữ', 'Màu sắc'],
    'Xây dựng': ['Cơ học', 'Nền móng', 'Sức bền vật liệu', 'Kết cấu thép', 'Trắc địa'],
}
FORMATS = ['Bài giảng', 'Giáo trình', 'Đề cương', 'Bài tập', 'Đề thi']


def generate(seed=SEED):
    rng = random.Random(seed)
    schools = [f'Trường {i+1:02}' for i in range(20)]
    students, docs, sessions = [], [], []
    for major, subjects in MAJORS.items():
        for subject in subjects:
            for n in range(20):
                docs.append(dict(id=f'D{len(docs):04}', major=major, subject=subject,
                                 school=rng.choice(schools), downloads=int(rng.expovariate(.025)),
                                 title=f'{FORMATS[n % 5]} {subject} • Học phần {n // 5 + 1}'))
    for i in range(500):
        major = list(MAJORS)[i % len(MAJORS)]
        students.append(dict(id=f'S{i:03}', school=rng.choice(schools), major=major,
                             favorite=rng.choice(MAJORS[major]), format=rng.choice(FORMATS)))
    # Preference for some documents is unobserved by the learning algorithm.
    quality = {d['id']: rng.gauss(0, .65) for d in docs}
    seen = {s['id']: set() for s in students}
    for day in range(10):
        counts = [2, 3, 4, 5, 6] * 100
        rng.shuffle(counts)
        for s, count in zip(students, counts):
            available = [d for d in docs if d['id'] not in seen[s['id']]]
            pool = rng.sample([d for d in available if d['major'] == s['major']], 4)
            pool += rng.sample([d for d in available if d['major'] != s['major']], 6)
            rng.shuffle(pool)
            seen[s['id']].update(d['id'] for d in pool)

            def utility(d):
                return (quality[d['id']] + 1.35 * (d['major'] == s['major'])
                        + 1.6 * (d['subject'] == s['favorite']) + .7 * d['title'].startswith(s['format'])
                        + .55 * (s['school'] == d['school']) + .35 * (d['downloads'] > 50)
                        + rng.gauss(0, 1.4))

            selected = sorted(pool, key=utility, reverse=True)[:count]
            actions = {d['id']: rng.choice(['search', 'view', 'read', 'save', 'download']) for d in selected}
            sessions.append(dict(student=s['id'], time=1767225600000 + day * 2 * 86400000,
                                 candidates=[d['id'] for d in pool], actions=actions))
    return dict(seed=seed, students=students, documents=docs, sessions=sessions)


def write(data):
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / 'dataset.json').write_text(json.dumps(data, ensure_ascii=False), encoding='utf8')
    interactions = [dict(student=s['student'], time=s['time'], document=doc, action=action)
                    for s in data['sessions'] for doc, action in s['actions'].items()]
    for name, rows in [('students', data['students']), ('documents', data['documents']), ('interactions', interactions)]:
        with (DATA / (name + '.csv')).open('w', newline='', encoding='utf-8-sig') as file:
            writer = csv.DictWriter(file, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)


if __name__ == '__main__':
    write(generate())
