# Vẽ biểu đồ so sánh kết quả thực nghiệm gợi ý tài liệu.
"""Generate slide-ready figures and a three-page report for the synthetic experiment."""
import json
import os
import tempfile
from pathlib import Path
os.environ.setdefault('MPLCONFIGDIR', str(Path(tempfile.gettempdir()) / 'edu-mpl'))
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
import numpy as np
from evaluate import RESULTS

INK, GREEN, GREY = '#112F2A', '#087758', '#456259'
COLORS = ['#7991A0', '#5270AE', '#C37A25', GREEN]
plt.rcParams.update({'font.family': 'DejaVu Sans', 'text.color': INK, 'axes.labelcolor': INK,
                     'xtick.color': GREY, 'ytick.color': GREY, 'pdf.fonttype': 42})


def page(number, title, caption):
    fig = plt.figure(figsize=(12, 7))
    fig.text(.06, .92, 'EDUSHARE    /    THỰC NGHIỆM TRÊN DỮ LIỆU MÔ PHỎNG', fontsize=11, color=GREEN, weight='bold')
    fig.text(.94, .92, f'0{number}   /   03', ha='right', color=GREY)
    fig.text(.06, .827, title, fontsize=23, weight='bold')
    fig.text(.06, .77, caption, fontsize=12, color=GREY)
    return fig


def export(report):
    metrics = report['metrics']
    model = report['model']
    with PdfPages(RESULTS / 'EduShare.pdf') as pdf:
        def finish(fig, name):
            fig.savefig(RESULTS / (name + '.png'), dpi=150)
            pdf.savefig(fig)
            plt.close(fig)

        fig = page(1, 'So sánh bốn phương pháp gợi ý tài liệu',
                   '500 sinh viên  •  1.000 tài liệu  •  20.000 lượt chọn  •  4.000 danh sách huấn luyện và 1.000 danh sách kiểm thử')
        ax = fig.add_axes([.10, .235, .84, .405])
        for i, (name, scores) in enumerate(metrics.items()):
            bars = ax.bar(np.arange(3) + (i - 1.5) * .215, list(scores.values()), .20, color=COLORS[i], label=name)
            ax.bar_label(bars, fmt='%.4f', padding=4, fontsize=10)
        ax.set_xticks(range(3), list(next(iter(metrics.values()))), fontsize=13)
        ax.set_ylim(0, .85)
        ax.set_axisbelow(True)
        ax.grid(axis='y', color='#DFE9E5')
        ax.spines[:].set_visible(False)
        ax.legend(loc='lower center', bbox_to_anchor=(.5, 1.03), ncol=4, frameon=False, fontsize=11)
        lo, hi = report['interval']
        fig.text(.06, .107, f"Chênh lệch NDCG@5 của Logistic Regression so với Weighted Scoring là {report['delta']:+.4f} "
                 f'(khoảng bootstrap 95% từ {lo:.4f} đến {hi:.4f}).', fontsize=11, color=GREEN)
        fig.text(.06, .055, 'Mỗi lượt xếp hạng 10 ứng viên. Kết quả chỉ mô tả kịch bản mô phỏng, chưa xác nhận hiệu quả trên người dùng thật.', fontsize=11)
        finish(fig, 'comparison')

        fig = page(2, 'Hệ số của Logistic Regression',
                   'Mô hình học từ 40.000 cặp sinh viên và tài liệu trong tám lượt đầu của mỗi sinh viên.')
        ax = fig.add_axes([.26, .225, .64, .47])
        values = model['coefficients']
        bars = ax.barh(range(5), values, color=[GREEN if v >= 0 else '#B85937' for v in values], height=.6)
        ax.set_yticks(range(5), ['Nội dung (C)', 'Lịch sử theo môn (H)', 'Cùng ngành (M)', 'Cùng trường (U)', 'Phổ biến (P)'], fontsize=12)
        ax.invert_yaxis()
        ax.margins(x=.16)
        ax.axvline(0, color=GREY, linewidth=.8)
        ax.spines[:].set_visible(False)
        ax.bar_label(bars, fmt='%+.3f', padding=6, fontsize=12)
        fig.text(.06, .114, f"Hệ số chặn {model['intercept']:+.3f}. Các hệ số biểu thị thay đổi log-odds khi tăng một đơn vị và giữ nguyên các biến khác.", fontsize=11)
        fig.text(.06, .06, 'Bộ sinh ưu tiên học liệu cùng ngành. Hệ số âm của H không chứng minh rằng sinh viên ít thích môn từng đọc.', fontsize=11, color=GREY)
        finish(fig, 'feature_weights')

        fig = page(3, 'Ma trận nhầm lẫn trên tập kiểm thử',
                   'Hai lượt cuối của mỗi sinh viên  •  10.000 cặp  •  Ngưỡng xác suất chọn tài liệu bằng 0,5')
        ax = fig.add_axes([.12, .17, .37, .52])
        cm = np.array(report['confusion'])
        ax.imshow(cm, cmap='BuGn', vmin=0)
        for (i, j), n in np.ndenumerate(cm):
            ax.text(j, i, str(n), ha='center', va='center', fontsize=21, color='white' if n > .6 * cm.max() else INK)
        for setter in (ax.set_xticks, ax.set_yticks):
            setter([0, 1], ['Không chọn', 'Chọn'])
        ax.set_xlabel('Dự đoán', labelpad=10)
        ax.set_ylabel('Nhãn mô phỏng', labelpad=10)
        ax.spines[:].set_visible(False)
        fig.text(.54, .59, f'{cm.trace()/cm.sum():.2%}', color=GREEN, weight='bold', fontsize=30)
        fig.text(.54, .53, 'Tỷ lệ phân loại đúng ở ngưỡng 0,5', fontsize=13)
        fig.text(.54, .29, 'Ma trận đánh giá từng cặp riêng lẻ.\nKhi so sánh thứ tự năm gợi ý đầu tiên,\nưu tiên NDCG@5, Precision@5 và Recall@5.\n\nTập kiểm thử dùng cùng nhóm sinh viên\nở thời điểm muộn hơn.', linespacing=1.55, fontsize=12)
        finish(fig, 'confusion_matrix')


if __name__ == '__main__':
    export(json.loads((RESULTS / 'summary.json').read_text(encoding='utf8')))
